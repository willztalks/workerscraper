# Google Drive to Xiaohongshu Video Uploader

Automatically monitors a Google Drive folder for new videos and uploads them to Xiaohongshu (小红书) every 4 hours.

## Features

- Monitors Google Drive folder for new video files
- Automatically downloads new videos
- Uploads to Xiaohongshu using your logged-in Chrome profile
- Uses video filename as description
- Supports auto-generate title feature
- Tracks processed videos to avoid duplicates
- Runs on a schedule (every 4 hours by default)

## Prerequisites

1. **Node.js** (v18 or higher)
2. **Google Chrome** installed on your system
3. **Logged into Xiaohongshu** in your Chrome browser

## Installation

```bash
cd gdrive-xhs-uploader
npm install
```

## Configuration

Edit `config.js` to customize settings:

```javascript
export default {
  // Google Drive folder URL to monitor
  googleDriveFolderUrl: 'https://drive.google.com/drive/folders/YOUR_FOLDER_ID',

  // Check interval in hours
  checkIntervalHours: 4,

  // Chrome settings (auto-detected for your platform)
  chromePath: '/path/to/chrome',
  chromeUserDataDir: '/path/to/user/data',
  chromeProfile: 'Default',

  // Set to false to see the browser during uploads
  headless: false,
};
```

### Finding Your Chrome Profile Path

**Windows:**
```
Chrome Path: C:\Program Files\Google\Chrome\Application\chrome.exe
User Data: C:\Users\YOUR_USERNAME\AppData\Local\Google\Chrome\User Data
```

**macOS:**
```
Chrome Path: /Applications/Google Chrome.app/Contents/MacOS/Google Chrome
User Data: /Users/YOUR_USERNAME/Library/Application Support/Google/Chrome
```

**Linux:**
```
Chrome Path: /usr/bin/google-chrome
User Data: /home/YOUR_USERNAME/.config/google-chrome
```

## Usage

### First Time Setup

1. **Test Chrome profile access:**
   ```bash
   npm run setup-chrome
   # or
   node index.js --test
   ```

2. **Log into Xiaohongshu** in the browser window that opens

3. Close the browser after logging in

### Running the Uploader

**Run with scheduler (checks every 4 hours):**
```bash
npm start
# or
node index.js
```

**Run once and exit:**
```bash
npm run check-once
# or
node index.js --once
```

### Command Line Options

```
node index.js [options]

Options:
  --once      Run once and exit (don't schedule)
  --test      Test Chrome profile and login
  --help, -h  Show help message
```

## How It Works

1. **Check Google Drive** - Scrapes the public folder page for new video files
2. **Download Videos** - Downloads new videos to local `downloads/` directory
3. **Upload to Xiaohongshu** - Uses Puppeteer with your Chrome profile to:
   - Navigate to the creator publish page
   - Upload the video file
   - Set the description (from video filename)
   - Click auto-generate for title (or use custom title)
   - Click publish
4. **Track Progress** - Marks videos as processed in `processed-videos.json`
5. **Cleanup** - Deletes downloaded video after successful upload
6. **Repeat** - Waits for next scheduled check

## Troubleshooting

### "Chrome not found"
Update `chromePath` in `config.js` to your Chrome installation path.

### "Not logged in"
Run `node index.js --test` and log into Xiaohongshu manually in the browser window.

### "Could not find upload input"
Xiaohongshu's UI may have changed. Check the debug screenshots in the project folder.

### Browser closes immediately
Set `headless: false` in `config.js` to see what's happening.

## Files

- `index.js` - Main scheduler and orchestration
- `gdrive-checker.js` - Google Drive folder monitoring and downloading
- `xhs-uploader.js` - Xiaohongshu upload automation
- `config.js` - Configuration settings
- `processed-videos.json` - Tracks which videos have been uploaded
- `downloads/` - Temporary download directory

## Notes

- Keep Chrome closed while running this script (or use a different profile)
- The script uses your existing Chrome profile to maintain login sessions
- Google Drive folder must be publicly accessible (Anyone with link can view)
- Large videos may take time to upload
- Rate limiting: 30-second wait between multiple uploads

## Security

- No credentials are stored in the code
- Uses your existing Chrome login session
- Video files are deleted after upload
- Processed video IDs are stored locally
