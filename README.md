# Instagram Video Scraper for @willz.talks

A Cloudflare Worker that scrapes Instagram videos from the @willz.talks account.

## Features

- Fetches the latest video from @willz.talks Instagram account
- Extracts video download URLs
- Returns both the Instagram URL and direct download link
- Works immediately when deployed to Cloudflare Workers
- CORS enabled for easy integration

## Quick Start

### 1. Install Wrangler CLI (if not already installed)

```bash
npm install -g wrangler
```

### 2. Deploy to Cloudflare

```bash
wrangler deploy
```

That's it! Your worker will be live and ready to scrape @willz.talks videos.

## Usage

### Get Latest Video from @willz.talks

Simply visit the worker URL without any parameters:

```
GET /
```

This will automatically return the latest video from @willz.talks.

Example:
```
https://your-worker.workers.dev/
```

### Get Specific Post

To get a specific Instagram post or reel:

```
GET /?url=INSTAGRAM_POST_URL
```

Examples:
```
https://your-worker.workers.dev/?url=https://www.instagram.com/p/ABC123/
https://your-worker.workers.dev/?url=https://www.instagram.com/reel/XYZ789/
```

## Response Format

The worker returns a JSON response with the following structure:

```json
{
  "success": true,
  "instagram_url": "https://www.instagram.com/p/ABC123/",
  "download_url": "https://scontent.cdninstagram.com/...",
  "thumbnail_url": "https://scontent.cdninstagram.com/...",
  "shortcode": "ABC123",
  "message": "Video from @willz.talks"
}
```

### Response Fields

- `success`: Boolean indicating if video URL was successfully extracted
- `instagram_url`: The original Instagram post URL (link to Instagram video)
- `download_url`: Direct link to download the video
- `thumbnail_url`: Thumbnail/preview image URL
- `shortcode`: Instagram post shortcode
- `message`: Status message

## JavaScript Example

```javascript
// Fetch latest video from @willz.talks
const response = await fetch('https://your-worker.workers.dev/');
const data = await response.json();

console.log('Instagram URL:', data.instagram_url);
console.log('Download URL:', data.download_url);

// Use the download URL in your app
const videoElement = document.createElement('video');
videoElement.src = data.download_url;
videoElement.controls = true;
document.body.appendChild(videoElement);
```

## cURL Example

```bash
# Get latest video
curl https://your-worker.workers.dev/

# Get specific post
curl "https://your-worker.workers.dev/?url=https://www.instagram.com/p/ABC123/"
```

## Complete HTML Example

```html
<!DOCTYPE html>
<html>
<head>
  <title>@willz.talks Video Player</title>
  <style>
    .video-wrapper {
      max-width: 800px;
      margin: 20px auto;
      padding: 20px;
    }
    video {
      width: 100%;
      border-radius: 10px;
    }
    .links {
      margin-top: 20px;
    }
    .btn {
      display: inline-block;
      padding: 10px 20px;
      background: #405DE6;
      color: white;
      text-decoration: none;
      border-radius: 5px;
      margin-right: 10px;
    }
  </style>
</head>
<body>
  <div class="video-wrapper">
    <h1>Latest from @willz.talks</h1>
    <video id="video-player" controls>Loading...</video>
    <div class="links">
      <a id="download-link" class="btn" download>Download Video</a>
      <a id="instagram-link" class="btn" target="_blank">View on Instagram</a>
    </div>
  </div>

  <script>
    async function loadVideo() {
      const response = await fetch('https://your-worker.workers.dev/');
      const data = await response.json();

      if (data.success) {
        document.getElementById('video-player').src = data.download_url;
        document.getElementById('download-link').href = data.download_url;
        document.getElementById('instagram-link').href = data.instagram_url;
      } else {
        console.error('Failed to load video:', data.error);
      }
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

## How It Works

The worker uses multiple fallback methods to extract video URLs:

1. Fetches the Instagram profile page for @willz.talks
2. Extracts the latest video post
3. Fetches the post's embed page
4. Parses the HTML to extract video URLs
5. Falls back to direct page scraping if embed fails
6. Returns both Instagram URL and download link

## Notes

- This scraper is specifically designed for the @willz.talks Instagram account
- Works with public Instagram posts
- No authentication or API keys required
- Instagram may change their page structure, which could break the scraper
- Download URLs may expire after some time
- Always respect Instagram's Terms of Service and content creators' rights

## Troubleshooting

**Video not found**: Ensure @willz.talks has public video posts.

**Download URL is null**: Instagram may require login for some content, or has changed their structure.

**CORS errors**: The worker includes CORS headers, but ensure you're not blocking cross-origin requests.

## License

MIT
