// Google Drive folder checker module
import fetch from 'node-fetch';
import * as cheerio from 'cheerio';
import fs from 'fs';
import path from 'path';
import config from './config.js';

// Extract folder ID from Google Drive URL
function extractFolderId(url) {
  const match = url.match(/folders\/([a-zA-Z0-9_-]+)/);
  return match ? match[1] : null;
}

// Load processed videos list
function loadProcessedVideos() {
  try {
    if (fs.existsSync(config.processedVideosFile)) {
      const data = fs.readFileSync(config.processedVideosFile, 'utf8');
      return JSON.parse(data);
    }
  } catch (error) {
    console.error('Error loading processed videos:', error.message);
  }
  return { processedIds: [], lastCheck: null };
}

// Save processed videos list
function saveProcessedVideos(data) {
  fs.writeFileSync(config.processedVideosFile, JSON.stringify(data, null, 2));
}

// Mark a video as processed
export function markVideoAsProcessed(videoId) {
  const data = loadProcessedVideos();
  if (!data.processedIds.includes(videoId)) {
    data.processedIds.push(videoId);
    data.lastCheck = new Date().toISOString();
    saveProcessedVideos(data);
  }
}

// Check if a video has been processed
export function isVideoProcessed(videoId) {
  const data = loadProcessedVideos();
  return data.processedIds.includes(videoId);
}

// Fetch Google Drive folder contents
export async function checkGoogleDriveFolder() {
  const folderId = extractFolderId(config.googleDriveFolderUrl);

  if (!folderId) {
    throw new Error('Invalid Google Drive folder URL');
  }

  console.log(`Checking Google Drive folder: ${folderId}`);

  // Use the embed view to get folder contents
  const embedUrl = `https://drive.google.com/embeddedfolderview?id=${folderId}`;

  try {
    const response = await fetch(embedUrl, {
      headers: {
        'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
        'Accept': 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
      }
    });

    if (!response.ok) {
      throw new Error(`Failed to fetch folder: ${response.status}`);
    }

    const html = await response.text();

    // Parse the HTML to extract file information
    const videos = parseGoogleDriveFiles(html, folderId);

    // Filter out already processed videos
    const newVideos = videos.filter(video => !isVideoProcessed(video.id));

    console.log(`Found ${videos.length} total videos, ${newVideos.length} new`);

    return newVideos;

  } catch (error) {
    console.error('Error checking Google Drive folder:', error.message);

    // Alternative: Try scraping the regular folder view
    return await checkGoogleDriveFolderAlternative(folderId);
  }
}

// Parse files from Google Drive HTML response
function parseGoogleDriveFiles(html, folderId) {
  const videos = [];

  // Look for file entries in the HTML
  // Google Drive uses various formats, so we try multiple patterns

  // Pattern 1: Look for data-id attributes
  const dataIdPattern = /data-id="([a-zA-Z0-9_-]+)"/g;
  let match;
  const fileIds = new Set();

  while ((match = dataIdPattern.exec(html)) !== null) {
    fileIds.add(match[1]);
  }

  // Pattern 2: Look for file IDs in URLs
  const urlPattern = /\/file\/d\/([a-zA-Z0-9_-]+)/g;
  while ((match = urlPattern.exec(html)) !== null) {
    fileIds.add(match[1]);
  }

  // Pattern 3: Look for video file references
  const videoPattern = /"([a-zA-Z0-9_-]+)"[^}]*"video/g;
  while ((match = videoPattern.exec(html)) !== null) {
    fileIds.add(match[1]);
  }

  // Try to extract file names from the HTML
  const $ = cheerio.load(html);

  // Look for flip-entry elements (used in embedded view)
  $('.flip-entry').each((i, elem) => {
    const $elem = $(elem);
    const id = $elem.attr('data-id');
    const name = $elem.find('.flip-entry-title').text().trim() ||
                 $elem.attr('data-tooltip') ||
                 `video_${i}`;

    if (id && isVideoFile(name)) {
      videos.push({
        id,
        name: cleanFileName(name),
        downloadUrl: `https://drive.google.com/uc?export=download&id=${id}`,
        viewUrl: `https://drive.google.com/file/d/${id}/view`
      });
    }
  });

  // If no flip-entries found, use the file IDs we collected
  if (videos.length === 0) {
    for (const id of fileIds) {
      if (id !== folderId && id.length > 20) { // Filter out non-file IDs
        videos.push({
          id,
          name: `video_${id.substring(0, 8)}`,
          downloadUrl: `https://drive.google.com/uc?export=download&id=${id}`,
          viewUrl: `https://drive.google.com/file/d/${id}/view`
        });
      }
    }
  }

  return videos;
}

// Alternative method to check Google Drive folder using Puppeteer
async function checkGoogleDriveFolderAlternative(folderId) {
  console.log('Using alternative method to check folder...');

  // This method uses the Google Drive API-like endpoint
  const apiUrl = `https://drive.google.com/drive/folders/${folderId}`;

  try {
    const response = await fetch(apiUrl, {
      headers: {
        'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
      }
    });

    const html = await response.text();

    // Try to extract file data from the page's JavaScript
    const dataMatch = html.match(/window\['_DRIVE_ivd'\]\s*=\s*'([^']+)'/);

    if (dataMatch) {
      // Decode and parse the data
      const encodedData = dataMatch[1];
      // The data is often encoded, try to extract file IDs
      const fileIds = [...encodedData.matchAll(/([a-zA-Z0-9_-]{20,})/g)]
        .map(m => m[1])
        .filter((id, index, self) => self.indexOf(id) === index);

      return fileIds.map(id => ({
        id,
        name: `video_${id.substring(0, 8)}`,
        downloadUrl: `https://drive.google.com/uc?export=download&id=${id}`,
        viewUrl: `https://drive.google.com/file/d/${id}/view`
      })).filter(video => !isVideoProcessed(video.id));
    }

    return parseGoogleDriveFiles(html, folderId);

  } catch (error) {
    console.error('Alternative method failed:', error.message);
    return [];
  }
}

// Check if a filename indicates a video file
function isVideoFile(filename) {
  const videoExtensions = ['.mp4', '.mov', '.avi', '.mkv', '.webm', '.flv', '.wmv', '.m4v'];
  const lowerName = filename.toLowerCase();
  return videoExtensions.some(ext => lowerName.endsWith(ext)) ||
         lowerName.includes('video') ||
         !lowerName.includes('.'); // Files without extension might be videos
}

// Clean up filename for use as description
function cleanFileName(filename) {
  // Remove file extension
  let name = filename.replace(/\.[^/.]+$/, '');
  // Replace underscores and dashes with spaces
  name = name.replace(/[_-]/g, ' ');
  // Remove extra whitespace
  name = name.replace(/\s+/g, ' ').trim();
  return name;
}

// Download a video from Google Drive
export async function downloadVideo(video) {
  console.log(`Downloading video: ${video.name}`);

  // Ensure download directory exists
  if (!fs.existsSync(config.downloadDir)) {
    fs.mkdirSync(config.downloadDir, { recursive: true });
  }

  const downloadPath = path.join(config.downloadDir, `${video.id}.mp4`);

  // Check if already downloaded
  if (fs.existsSync(downloadPath)) {
    console.log('Video already downloaded');
    return downloadPath;
  }

  try {
    // First, get the actual download URL (Google Drive may redirect)
    let downloadUrl = video.downloadUrl;

    // Handle large file warning
    const response = await fetch(downloadUrl, {
      headers: {
        'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
      },
      redirect: 'follow'
    });

    // Check for Google's virus scan warning page
    const contentType = response.headers.get('content-type');

    if (contentType && contentType.includes('text/html')) {
      const html = await response.text();

      // Look for confirm download link
      const confirmMatch = html.match(/confirm=([^&"']+)/);
      if (confirmMatch) {
        downloadUrl = `https://drive.google.com/uc?export=download&id=${video.id}&confirm=${confirmMatch[1]}`;

        const confirmedResponse = await fetch(downloadUrl, {
          headers: {
            'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
          }
        });

        const buffer = await confirmedResponse.arrayBuffer();
        fs.writeFileSync(downloadPath, Buffer.from(buffer));
      } else {
        throw new Error('Could not find download confirmation link');
      }
    } else {
      // Direct download
      const buffer = await response.arrayBuffer();
      fs.writeFileSync(downloadPath, Buffer.from(buffer));
    }

    console.log(`Downloaded to: ${downloadPath}`);
    return downloadPath;

  } catch (error) {
    console.error('Error downloading video:', error.message);
    throw error;
  }
}

// Get video name from a video object (for description)
export function getVideoDescription(video) {
  return video.name || `Video ${video.id.substring(0, 8)}`;
}

// Generate a title from the description
export function generateTitle(description) {
  // Take first few words or characters for title
  const words = description.split(' ').slice(0, 5);
  let title = words.join(' ');

  // Limit to 20 characters if needed
  if (title.length > 20) {
    title = title.substring(0, 20).trim();
  }

  return title || 'New Video';
}
