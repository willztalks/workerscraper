// Configuration for Google Drive to Xiaohongshu uploader

export default {
  // Google Drive folder URL to monitor
  googleDriveFolderUrl: 'https://drive.google.com/drive/folders/1bt47driLtrTGxAeUzKLnTRiW-fk2qsTA',

  // Xiaohongshu publish URL
  xiaohongshuPublishUrl: 'https://creator.xiaohongshu.com/publish/publish?source=official&published=true',

  // Check interval in hours (default: 4 hours)
  checkIntervalHours: 4,

  // Path to Chrome executable
  // Windows: 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe'
  // macOS: '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'
  // Linux: '/usr/bin/google-chrome' or '/usr/bin/chromium-browser'
  chromePath: process.platform === 'win32'
    ? 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe'
    : process.platform === 'darwin'
    ? '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'
    : '/usr/bin/google-chrome',

  // Chrome user data directory (to use your existing login session)
  // Windows: 'C:\\Users\\YOUR_USERNAME\\AppData\\Local\\Google\\Chrome\\User Data'
  // macOS: '/Users/YOUR_USERNAME/Library/Application Support/Google/Chrome'
  // Linux: '/home/YOUR_USERNAME/.config/google-chrome'
  chromeUserDataDir: process.platform === 'win32'
    ? `${process.env.LOCALAPPDATA}\\Google\\Chrome\\User Data`
    : process.platform === 'darwin'
    ? `${process.env.HOME}/Library/Application Support/Google/Chrome`
    : `${process.env.HOME}/.config/google-chrome`,

  // Chrome profile to use (usually 'Default' or 'Profile 1', etc.)
  chromeProfile: 'Default',

  // Directory to store downloaded videos temporarily
  downloadDir: './downloads',

  // File to track which videos have been processed
  processedVideosFile: './processed-videos.json',

  // Timeout settings (in milliseconds)
  pageLoadTimeout: 60000,
  uploadTimeout: 300000, // 5 minutes for video upload

  // Whether to run in headless mode (set to false to see the browser)
  headless: false,

  // Debug mode (more verbose logging)
  debug: true
};
