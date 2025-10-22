# TikTok Video Scraper - Cloudflare Worker

A simple Cloudflare Worker that fetches TikTok videos and provides download links and embeddable HTML code.

## Features

- Get the latest video from any TikTok user
- Get specific TikTok videos by URL
- Returns download links and ready-to-use HTML embed codes
- CORS enabled for use from any website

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

### Get Latest Video from User

```
GET /?username=USERNAME
```

Example:
```
https://your-worker.workers.dev/?username=tiktok
```

### Get Specific Video

```
GET /?url=VIDEO_URL
```

Example:
```
https://your-worker.workers.dev/?url=https://www.tiktok.com/@tiktok/video/7106594312292453675
```

## Response Format

```json
{
  "title": "Video title",
  "author": "Author name",
  "author_url": "https://www.tiktok.com/@username",
  "thumbnail": "https://...",
  "embed_html": "TikTok's official embed code",
  "video_url": "https://www.tiktok.com/@user/video/123456789",
  "download_url": "Direct video download URL",
  "html_display": "Ready-to-use HTML for displaying the video",
  "html_download_button": "HTML download button code",
  "html_iframe": "Iframe embed alternative"
}
```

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
// Fetch latest video from user
const response = await fetch('https://your-worker.workers.dev/?username=tiktok');
const data = await response.json();

// Insert into your HTML
document.getElementById('video-container').innerHTML = data.html_display;

// Or create a download button
document.getElementById('download-btn').href = data.download_url;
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

- TikTok may rate-limit requests. Consider adding caching (KV store) for production use.
- Download URLs may expire after some time.
- Some videos may have download restrictions based on user privacy settings.
- Always respect TikTok's Terms of Service and content creators' rights.

## Troubleshooting

**Video not found**: Make sure the username exists and has public videos.

**Download URL is null**: Some videos may not allow direct downloads due to privacy settings.

**CORS errors**: The worker includes CORS headers, but make sure you're not blocking cross-origin requests in your browser.

## License

MIT
