#!/usr/bin/env node

// Google Drive to Xiaohongshu Video Uploader
// Automatically checks Google Drive folder every 4 hours and uploads new videos

import cron from 'node-cron';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import config from './config.js';
import {
  checkGoogleDriveFolder,
  downloadVideo,
  markVideoAsProcessed,
  getVideoDescription,
  generateTitle
} from './gdrive-checker.js';
import { uploadToXiaohongshu, testChromeProfile } from './xhs-uploader.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// Change to script directory
process.chdir(__dirname);

// Process a single video
async function processVideo(video) {
  console.log(`\n--- Processing video: ${video.name} ---`);

  try {
    // Download the video
    const videoPath = await downloadVideo(video);

    // Get description from video name
    const description = getVideoDescription(video);

    // Generate title or use auto-generate
    const title = null; // Set to null to use auto-generate feature

    // Upload to Xiaohongshu
    await uploadToXiaohongshu(videoPath, description, title);

    // Mark as processed
    markVideoAsProcessed(video.id);

    // Clean up downloaded file
    try {
      fs.unlinkSync(videoPath);
      console.log(`Cleaned up: ${videoPath}`);
    } catch (e) {
      console.log(`Note: Could not delete ${videoPath}`);
    }

    console.log(`--- Completed: ${video.name} ---\n`);
    return true;

  } catch (error) {
    console.error(`Failed to process video ${video.name}:`, error.message);
    return false;
  }
}

// Main check and upload function
async function checkAndUpload() {
  console.log('\n========================================');
  console.log(`Check started at: ${new Date().toLocaleString()}`);
  console.log('========================================\n');

  try {
    // Check for new videos in Google Drive
    const newVideos = await checkGoogleDriveFolder();

    if (newVideos.length === 0) {
      console.log('No new videos found.');
      return;
    }

    console.log(`Found ${newVideos.length} new video(s) to process.`);

    // Process each video
    let successCount = 0;
    let failCount = 0;

    for (const video of newVideos) {
      const success = await processVideo(video);
      if (success) {
        successCount++;
      } else {
        failCount++;
      }

      // Wait between uploads to avoid rate limiting
      if (newVideos.indexOf(video) < newVideos.length - 1) {
        console.log('Waiting 30 seconds before next upload...');
        await new Promise(r => setTimeout(r, 30000));
      }
    }

    console.log(`\nCompleted: ${successCount} successful, ${failCount} failed`);

  } catch (error) {
    console.error('Error during check:', error.message);
  }

  console.log('\n========================================');
  console.log(`Check completed at: ${new Date().toLocaleString()}`);
  console.log(`Next check in ${config.checkIntervalHours} hours`);
  console.log('========================================\n');
}

// Parse command line arguments
const args = process.argv.slice(2);

if (args.includes('--help') || args.includes('-h')) {
  console.log(`
Google Drive to Xiaohongshu Video Uploader
===========================================

Usage:
  node index.js [options]

Options:
  --once      Run once and exit (don't schedule)
  --test      Test Chrome profile and login
  --help, -h  Show this help message

Scheduled Mode (default):
  Runs every ${config.checkIntervalHours} hours to check for new videos

Configuration:
  Edit config.js to customize settings
  `);
  process.exit(0);
}

if (args.includes('--test')) {
  console.log('Testing Chrome profile...\n');
  testChromeProfile()
    .then(success => {
      if (success) {
        console.log('\nTest completed. You can now run the uploader.');
      }
      process.exit(success ? 0 : 1);
    })
    .catch(error => {
      console.error('Test failed:', error.message);
      process.exit(1);
    });
} else if (args.includes('--once')) {
  // Run once and exit
  console.log('Running single check...\n');
  checkAndUpload()
    .then(() => {
      console.log('Single check completed.');
      process.exit(0);
    })
    .catch(error => {
      console.error('Error:', error.message);
      process.exit(1);
    });
} else {
  // Schedule mode
  console.log(`
╔═══════════════════════════════════════════════════════════╗
║   Google Drive to Xiaohongshu Video Uploader              ║
╠═══════════════════════════════════════════════════════════╣
║   Checking Google Drive folder every ${config.checkIntervalHours} hours             ║
║   Press Ctrl+C to stop                                    ║
╚═══════════════════════════════════════════════════════════╝
  `);

  console.log('Configuration:');
  console.log(`  - Google Drive folder: ${config.googleDriveFolderUrl}`);
  console.log(`  - Check interval: Every ${config.checkIntervalHours} hours`);
  console.log(`  - Chrome profile: ${config.chromeProfile}`);
  console.log(`  - Headless mode: ${config.headless}`);
  console.log('');

  // Run immediately on start
  console.log('Running initial check...');
  checkAndUpload();

  // Schedule for every 4 hours
  // Cron format: '0 */4 * * *' means "at minute 0 of every 4th hour"
  const cronExpression = `0 */${config.checkIntervalHours} * * *`;

  cron.schedule(cronExpression, () => {
    console.log('Scheduled check triggered...');
    checkAndUpload();
  });

  console.log(`\nScheduler started. Cron expression: ${cronExpression}`);
  console.log('The script will keep running. Press Ctrl+C to stop.\n');
}
