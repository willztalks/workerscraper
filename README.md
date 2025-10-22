# Multi-Platform Content Scraper - Cloudflare Worker

A Cloudflare Worker that scrapes content from Instagram, TikTok, and Substack Notes. Perfect for aggregating your social media presence across multiple platforms.

## Supported Platforms

- **Instagram** - Latest posts (images/videos)
- **TikTok** - Latest videos and specific video URLs
- **Substack Notes** - Latest notes

## Features

- Get latest content from all platforms in one request
- Individual endpoints for each platform
- Returns download links and ready-to-use HTML embed codes
- CORS enabled for use from any website
- Robust error handling with fallback mechanisms

## Quick Start

### 1. Install Wrangler CLI

```bash
npm install -g wrangler
```

### 2. Deploy to Cloudflare

```bash
wrangler deploy
```

That's it! Your worker will be live at `https://tiktok-scraper.YOUR_SUBDOMAIN.workers.dev`

## Usage

### Get Latest Content from All Platforms

```
GET /latest?username=USERNAME
```

Example:
```
https://your-worker.workers.dev/latest?username=willztalks
```

This endpoint checks Instagram → TikTok → Substack in order and returns all available content.

### Get Latest Instagram Post

```
GET /instagram?username=USERNAME
```

Example:
```
https://your-worker.workers.dev/instagram?username=willztalks
```

### Get Latest TikTok Video

```
GET /tiktok?username=USERNAME
```

Example:
```
https://your-worker.workers.dev/tiktok?username=willztalks
```

### Get Specific TikTok Video

```
GET /tiktok?url=VIDEO_URL
```

Example:
```
https://your-worker.workers.dev/tiktok?url=https://www.tiktok.com/@willztalks/video/7106594312292453675
```

### Get Latest Substack Note

```
GET /substack?username=USERNAME
```

Example:
```
https://your-worker.workers.dev/substack?username=willztalks
```

## Response Format

### `/latest` Endpoint

Returns content from all platforms:

```json
{
  "instagram": {
    "platform": "instagram",
    "type": "video",
    "username": "willztalks",
    "post_url": "https://www.instagram.com/p/ABC123/",
    "caption": "Post caption...",
    "video_url": "https://...",
    "thumbnail_url": "https://...",
    "html_embed": "<blockquote class=\"instagram-media\"..."
  },
  "tiktok": {
    "platform": "tiktok",
    "title": "Video title",
    "author": "Author name",
    "video_url": "https://www.tiktok.com/@user/video/123",
    "download_url": "Direct download URL",
    "html_display": "Ready-to-use HTML"
  },
  "substack": {
    "platform": "substack",
    "username": "willztalks",
    "note_url": "https://substack.com/@willztalks/note/...",
    "content": "Note content...",
    "published_date": "2025-10-22"
  },
  "errors": {
    "instagram": "Error message if Instagram failed",
    "tiktok": null,
    "substack": null
  }
}
```

### Platform-Specific Endpoints

Each platform returns its own structured data with URLs, metadata, and embed codes.

## Copy-Paste HTML Examples

### Display Video on Your Page

```html
<!-- Just copy the html_display value from the response -->
<div style="max-width: 605px; min-width: 325px;">
  <!-- TikTok embed code here -->
</div>
```

### Add Download Button

```html
<!-- Copy the html_download_button value -->
<a href="DOWNLOAD_URL" download class="tiktok-download-btn">Download Video</a>
```

### Iframe Embed (Alternative)

```html
<!-- Copy the html_iframe value -->
<iframe
  src="https://www.tiktok.com/embed/..."
  width="340"
  height="700"
  frameborder="0"
  allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
  allowfullscreen>
</iframe>
```

## JavaScript Example

```javascript
// Fetch latest content from all platforms
const response = await fetch('https://your-worker.workers.dev/latest?username=willztalks');
const data = await response.json();

// Check what's available
if (data.instagram) {
  console.log('Latest Instagram post:', data.instagram);
  document.getElementById('instagram-container').innerHTML = data.instagram.html_embed;
}

if (data.tiktok) {
  console.log('Latest TikTok video:', data.tiktok);
  document.getElementById('tiktok-container').innerHTML = data.tiktok.html_display;
}

if (data.substack) {
  console.log('Latest Substack note:', data.substack);
  // Display Substack content
}

// Or fetch from a specific platform only
const instagramResponse = await fetch('https://your-worker.workers.dev/instagram?username=willztalks');
const instagramData = await instagramResponse.json();
```

## Complete HTML Example

```html
<!DOCTYPE html>
<html>
<head>
  <title>TikTok Video Display</title>
  <style>
    .video-wrapper {
      max-width: 605px;
      margin: 20px auto;
    }
    .download-btn {
      display: inline-block;
      padding: 10px 20px;
      background: #fe2c55;
      color: white;
      text-decoration: none;
      border-radius: 5px;
      margin: 10px 0;
    }
  </style>
</head>
<body>
  <div class="video-wrapper">
    <div id="video-container">Loading...</div>
    <a id="download-btn" class="download-btn">Download Video</a>
  </div>

  <script>
    async function loadVideo() {
      const response = await fetch('https://your-worker.workers.dev/?username=tiktok');
      const data = await response.json();

      document.getElementById('video-container').innerHTML = data.html_display;
      document.getElementById('download-btn').href = data.download_url;
    }

    loadVideo();
  </script>
</body>
</html>
```

## Development

Run locally with:

```bash
wrangler dev
```

Then visit `http://localhost:8787`

## Notes

- **Platform changes**: Instagram, TikTok, and Substack may change their page structures without notice, which can break scraping functionality.
- **Rate limiting**: All platforms may rate-limit requests. Consider adding caching (KV store) for production use.
- **Download URLs**: Download URLs may expire after some time.
- **Privacy settings**: Some content may have restrictions based on user privacy settings.
- **Terms of Service**: Always respect each platform's Terms of Service and content creators' rights.
- **Authentication**: This worker uses public endpoints only. Some features may require authentication which is not included.

## Troubleshooting

### Instagram

**Error: "Could not find video data"**: Instagram frequently changes their page structure. The worker includes multiple fallback methods, but some may break when Instagram updates their site.

**Private accounts**: Only public Instagram accounts can be scraped.

### TikTok

**Video not found**: Make sure the username exists and has public videos.

**Download URL is null**: Some videos may not allow direct downloads due to privacy settings.

### Substack

**No notes found**: Make sure the user has published notes (not just regular posts).

**Limited data**: Substack's public API is limited. Some note details may require authentication.

### General

**CORS errors**: The worker includes CORS headers, but make sure you're not blocking cross-origin requests in your browser.

**Rate limiting**: Platforms may rate-limit requests. Consider adding caching (KV store) for production use.

## License

MIT
