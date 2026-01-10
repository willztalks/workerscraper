#!/usr/bin/env node

// Chrome Profile Setup and Testing Script
import { testChromeProfile } from './xhs-uploader.js';

console.log(`
╔═══════════════════════════════════════════════════════════╗
║   Chrome Profile Setup for Xiaohongshu Uploader           ║
╚═══════════════════════════════════════════════════════════╝

This script will:
1. Launch Chrome with your profile
2. Navigate to Xiaohongshu creator page
3. Let you log in if needed

IMPORTANT: Close Chrome before running this script!

`);

testChromeProfile()
  .then(success => {
    if (success) {
      console.log(`
╔═══════════════════════════════════════════════════════════╗
║   Setup Complete!                                         ║
╠═══════════════════════════════════════════════════════════╣
║   You can now run:                                        ║
║     npm start        - Start the scheduler                ║
║     npm run check-once - Run a single check               ║
╚═══════════════════════════════════════════════════════════╝
      `);
    }
    process.exit(success ? 0 : 1);
  })
  .catch(error => {
    console.error('\nSetup failed:', error.message);
    console.log(`
If Chrome won't launch:
1. Make sure Chrome is closed
2. Check the chromePath in config.js
3. Check the chromeUserDataDir in config.js

Your current config paths:
  chromePath: Check config.js
  chromeUserDataDir: Check config.js
    `);
    process.exit(1);
  });
