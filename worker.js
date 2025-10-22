/**
 * Cloudflare Worker for TikTok Video Scraper
 *
 * Usage:
 * GET /?username=USERNAME - Get latest video from TikTok user
 * GET /?url=VIDEO_URL - Get specific TikTok video
 */

export default {
  async fetch(request, env, ctx) {
    const url = new URL(request.url);
    const username = url.searchParams.get('username');
    const videoUrl = url.searchParams.get('url');

    // CORS headers
    const corsHeaders = {
      'Access-Control-Allow-Origin': '*',
      'Access-Control-Allow-Methods': 'GET, OPTIONS',
      'Access-Control-Allow-Headers': 'Content-Type',
    };

    // Handle CORS preflight
    if (request.method === 'OPTIONS') {
      return new Response(null, { headers: corsHeaders });
    }

    // Show usage if no params
    if (!username && !videoUrl) {
      return new Response(getUsageHTML(), {
        headers: { ...corsHeaders, 'Content-Type': 'text/html' },
      });
    }

    try {
      let videoData;

      if (videoUrl) {
        // Get specific video
        videoData = await getVideoByUrl(videoUrl);
      } else if (username) {
        // Get latest video from user
        videoData = await getLatestVideoFromUser(username);
      }

      if (!videoData) {
        return new Response(JSON.stringify({ error: 'Video not found' }), {
          status: 404,
          headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        });
      }

      // Return JSON response with video data
      return new Response(JSON.stringify(videoData, null, 2), {
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });

    } catch (error) {
      return new Response(JSON.stringify({ error: error.message }), {
        status: 500,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }
  }
};

/**
 * Get latest video from a TikTok user
 */
async function getLatestVideoFromUser(username) {
  // Clean username
  username = username.replace('@', '');

  // Fetch user's TikTok page
  const userPageUrl = `https://www.tiktok.com/@${username}`;
  const response = await fetch(userPageUrl, {
    headers: {
      'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
    },
  });

  if (!response.ok) {
    throw new Error('Failed to fetch TikTok user page');
  }

  const html = await response.text();

  // Extract video URL from the page
  // TikTok embeds data in <script id="__UNIVERSAL_DATA_FOR_REHYDRATION__">
  const match = html.match(/<script id="__UNIVERSAL_DATA_FOR_REHYDRATION__" type="application\/json">(.*?)<\/script>/s);

  if (!match) {
    throw new Error('Could not find video data in page');
  }

  const data = JSON.parse(match[1]);

  // Navigate the data structure to find the latest video
  const userDetail = data?.__DEFAULT_SCOPE__?.['webapp.user-detail'];

  if (!userDetail?.userInfo?.user?.id) {
    throw new Error('Could not find user data');
  }

  const videos = userDetail?.itemList || [];

  if (videos.length === 0) {
    throw new Error('No videos found for this user');
  }

  // Get the first (latest) video
  const latestVideo = videos[0];
  const videoId = latestVideo.id;
  const videoUrl = `https://www.tiktok.com/@${username}/video/${videoId}`;

  return await getVideoByUrl(videoUrl);
}

/**
 * Get video data from a specific TikTok URL
 */
async function getVideoByUrl(videoUrl) {
  // Use TikTok's oembed API
  const oembedUrl = `https://www.tiktok.com/oembed?url=${encodeURIComponent(videoUrl)}`;

  const response = await fetch(oembedUrl);

  if (!response.ok) {
    throw new Error('Failed to fetch video data from TikTok oembed API');
  }

  const oembedData = await response.json();

  // Now fetch the actual video page to get download URL
  const videoResponse = await fetch(videoUrl, {
    headers: {
      'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
    },
  });

  const videoHtml = await videoResponse.text();

  // Extract video download URL
  let downloadUrl = null;

  // Try to find the video URL in the page data
  const scriptMatch = videoHtml.match(/<script id="__UNIVERSAL_DATA_FOR_REHYDRATION__" type="application\/json">(.*?)<\/script>/s);

  if (scriptMatch) {
    try {
      const pageData = JSON.parse(scriptMatch[1]);
      const videoDetail = pageData?.__DEFAULT_SCOPE__?.['webapp.video-detail'];
      const videoData = videoDetail?.itemInfo?.itemStruct;

      if (videoData) {
        // Try to get the download URL
        downloadUrl = videoData.video?.downloadAddr ||
                      videoData.video?.playAddr ||
                      videoData.video?.bitrateInfo?.[0]?.PlayAddr?.UrlList?.[0];
      }
    } catch (e) {
      console.error('Error parsing video data:', e);
    }
  }

  return {
    title: oembedData.title,
    author: oembedData.author_name,
    author_url: oembedData.author_url,
    thumbnail: oembedData.thumbnail_url,
    embed_html: oembedData.html,
    video_url: videoUrl,
    download_url: downloadUrl,

    // HTML snippets for easy copy-paste
    html_display: `<div style="max-width: 605px; min-width: 325px;">
  ${oembedData.html}
</div>`,

    html_download_button: downloadUrl ? `<a href="${downloadUrl}" download class="tiktok-download-btn">Download Video</a>` : null,

    // Direct iframe embed (alternative to TikTok's script)
    html_iframe: `<iframe
  src="${videoUrl.replace('www.tiktok.com', 'www.tiktok.com/embed')}"
  width="340"
  height="700"
  frameborder="0"
  allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
  allowfullscreen>
</iframe>`,
  };
}

/**
 * Usage HTML page
 */
function getUsageHTML() {
  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>TikTok Video Scraper</title>
  <style>
    body {
      font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Oxygen, Ubuntu, Cantarell, sans-serif;
      max-width: 800px;
      margin: 50px auto;
      padding: 20px;
      background: #f5f5f5;
    }
    .container {
      background: white;
      padding: 30px;
      border-radius: 10px;
      box-shadow: 0 2px 10px rgba(0,0,0,0.1);
    }
    h1 {
      color: #333;
      margin-top: 0;
    }
    .endpoint {
      background: #f8f9fa;
      padding: 15px;
      border-radius: 5px;
      margin: 20px 0;
      border-left: 4px solid #007bff;
    }
    code {
      background: #e9ecef;
      padding: 2px 6px;
      border-radius: 3px;
      font-family: 'Courier New', monospace;
    }
    .example {
      margin: 10px 0;
    }
    a {
      color: #007bff;
      text-decoration: none;
    }
    a:hover {
      text-decoration: underline;
    }
  </style>
</head>
<body>
  <div class="container">
    <h1>TikTok Video Scraper API</h1>
    <p>Use this Cloudflare Worker to fetch TikTok video data and download links.</p>

    <div class="endpoint">
      <h3>Get Latest Video from User</h3>
      <div class="example">
        <code>GET /?username=USERNAME</code>
      </div>
      <p>Example: <a href="/?username=tiktok">/?username=tiktok</a></p>
    </div>

    <div class="endpoint">
      <h3>Get Specific Video</h3>
      <div class="example">
        <code>GET /?url=VIDEO_URL</code>
      </div>
      <p>Example: <a href="/?url=https://www.tiktok.com/@tiktok/video/7106594312292453675">/?url=https://www.tiktok.com/@tiktok/video/7106594312292453675</a></p>
    </div>

    <h3>Response Format</h3>
    <pre><code>{
  "title": "Video title",
  "author": "Author name",
  "author_url": "Author profile URL",
  "thumbnail": "Thumbnail URL",
  "embed_html": "TikTok embed code",
  "video_url": "Original TikTok URL",
  "download_url": "Direct download URL",
  "html_display": "Ready-to-use HTML for display",
  "html_download_button": "HTML download button",
  "html_iframe": "Iframe embed code"
}</code></pre>
  </div>
</body>
</html>`;
}
