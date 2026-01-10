// Xiaohongshu video uploader using Puppeteer with Chrome profile
import puppeteer from 'puppeteer-core';
import path from 'path';
import fs from 'fs';
import config from './config.js';

// Launch browser with user's Chrome profile
async function launchBrowser() {
  console.log('Launching Chrome with your profile...');
  console.log(`Chrome path: ${config.chromePath}`);
  console.log(`User data dir: ${config.chromeUserDataDir}`);
  console.log(`Profile: ${config.chromeProfile}`);

  // Check if Chrome exists
  if (!fs.existsSync(config.chromePath)) {
    throw new Error(`Chrome not found at: ${config.chromePath}\nPlease update chromePath in config.js`);
  }

  const browser = await puppeteer.launch({
    executablePath: config.chromePath,
    headless: config.headless,
    userDataDir: config.chromeUserDataDir,
    args: [
      `--profile-directory=${config.chromeProfile}`,
      '--no-sandbox',
      '--disable-setuid-sandbox',
      '--disable-blink-features=AutomationControlled',
      '--disable-infobars',
      '--window-size=1920,1080',
    ],
    defaultViewport: {
      width: 1920,
      height: 1080
    },
    ignoreDefaultArgs: ['--enable-automation'],
  });

  return browser;
}

// Wait for element with retry
async function waitForSelector(page, selector, options = {}) {
  const timeout = options.timeout || config.pageLoadTimeout;
  const retries = options.retries || 3;

  for (let i = 0; i < retries; i++) {
    try {
      await page.waitForSelector(selector, { timeout: timeout / retries });
      return true;
    } catch (error) {
      if (i === retries - 1) throw error;
      console.log(`Retrying selector ${selector}... (${i + 1}/${retries})`);
      await new Promise(r => setTimeout(r, 1000));
    }
  }
  return false;
}

// Upload video to Xiaohongshu
export async function uploadToXiaohongshu(videoPath, description, title = null) {
  console.log('\n=== Starting Xiaohongshu Upload ===');
  console.log(`Video: ${videoPath}`);
  console.log(`Description: ${description}`);
  console.log(`Title: ${title || '(auto-generate)'}`);

  let browser;

  try {
    browser = await launchBrowser();
    const page = await browser.newPage();

    // Set longer timeouts
    page.setDefaultTimeout(config.pageLoadTimeout);
    page.setDefaultNavigationTimeout(config.pageLoadTimeout);

    // Navigate to Xiaohongshu creator page
    console.log('Navigating to Xiaohongshu creator page...');
    await page.goto(config.xiaohongshuPublishUrl, {
      waitUntil: 'networkidle2',
      timeout: config.pageLoadTimeout
    });

    // Wait a bit for the page to fully load
    await new Promise(r => setTimeout(r, 3000));

    // Check if we need to login
    const currentUrl = page.url();
    if (currentUrl.includes('login') || currentUrl.includes('sign')) {
      console.log('\n⚠️  Login required! Please log in manually in the browser window.');
      console.log('Waiting for login (60 seconds)...');

      // Wait for redirect to publish page after login
      await page.waitForFunction(
        () => window.location.href.includes('creator.xiaohongshu.com/publish'),
        { timeout: 60000 }
      );

      console.log('Login successful! Continuing with upload...');
      await new Promise(r => setTimeout(r, 2000));
    }

    // Take a screenshot for debugging
    if (config.debug) {
      await page.screenshot({ path: 'debug-before-upload.png' });
      console.log('Debug screenshot saved: debug-before-upload.png');
    }

    // Find the file upload input
    console.log('Looking for upload input...');

    // Xiaohongshu typically has a file input for video upload
    // The selectors may vary, so we try multiple options
    const uploadSelectors = [
      'input[type="file"]',
      'input[accept*="video"]',
      '.upload-input',
      '#upload-input',
      '[class*="upload"] input[type="file"]',
      '.dnd-upload input',
      '.upload-wrapper input',
    ];

    let fileInput = null;
    for (const selector of uploadSelectors) {
      try {
        fileInput = await page.$(selector);
        if (fileInput) {
          console.log(`Found upload input with selector: ${selector}`);
          break;
        }
      } catch (e) {
        continue;
      }
    }

    if (!fileInput) {
      // Try to find hidden file inputs
      fileInput = await page.evaluateHandle(() => {
        const inputs = document.querySelectorAll('input[type="file"]');
        return inputs[0] || null;
      });

      if (!fileInput || !(await fileInput.asElement())) {
        throw new Error('Could not find file upload input. The page layout may have changed.');
      }
    }

    // Get absolute path for the video
    const absoluteVideoPath = path.resolve(videoPath);
    console.log(`Uploading file: ${absoluteVideoPath}`);

    // Upload the file
    const inputElement = fileInput.asElement ? await fileInput.asElement() : fileInput;
    await inputElement.uploadFile(absoluteVideoPath);

    console.log('File uploaded, waiting for processing...');

    // Wait for upload to complete (look for progress indicators to disappear)
    await new Promise(r => setTimeout(r, 5000));

    // Wait for video to be processed
    // Look for various indicators that upload is complete
    const uploadCompleteSelectors = [
      '.upload-success',
      '.video-preview',
      '[class*="preview"]',
      '.thumbnail',
      '[class*="cover"]',
    ];

    let uploadComplete = false;
    for (let i = 0; i < 60; i++) { // Wait up to 5 minutes
      for (const selector of uploadCompleteSelectors) {
        try {
          const element = await page.$(selector);
          if (element) {
            uploadComplete = true;
            console.log('Upload appears complete');
            break;
          }
        } catch (e) {
          continue;
        }
      }
      if (uploadComplete) break;

      // Also check for progress percentage
      const progress = await page.evaluate(() => {
        const progressEl = document.querySelector('[class*="progress"]');
        return progressEl ? progressEl.textContent : null;
      });

      if (progress && progress.includes('100')) {
        uploadComplete = true;
        console.log('Upload 100% complete');
        break;
      }

      await new Promise(r => setTimeout(r, 5000));
      console.log(`Waiting for upload... (${(i + 1) * 5}s)`);
    }

    // Find and fill in the description field
    console.log('Looking for description/content field...');

    const descriptionSelectors = [
      'textarea',
      '[contenteditable="true"]',
      '.ql-editor',
      '[class*="editor"]',
      '[class*="content"] textarea',
      '[class*="desc"] textarea',
      '#post-textarea',
      '.note-text',
    ];

    let descriptionField = null;
    for (const selector of descriptionSelectors) {
      try {
        descriptionField = await page.$(selector);
        if (descriptionField) {
          const isVisible = await page.evaluate(el => {
            const rect = el.getBoundingClientRect();
            return rect.width > 0 && rect.height > 0;
          }, descriptionField);

          if (isVisible) {
            console.log(`Found description field with selector: ${selector}`);
            break;
          }
        }
      } catch (e) {
        continue;
      }
    }

    if (descriptionField) {
      // Click on the field first
      await descriptionField.click();
      await new Promise(r => setTimeout(r, 500));

      // Clear existing content and type new content
      await page.evaluate(el => {
        if (el.tagName === 'TEXTAREA' || el.tagName === 'INPUT') {
          el.value = '';
        } else {
          el.innerHTML = '';
        }
      }, descriptionField);

      await descriptionField.type(description, { delay: 50 });
      console.log('Description entered');
    } else {
      console.log('Warning: Could not find description field');
    }

    // Find and fill in the title field (if not auto-generating)
    console.log('Looking for title field...');

    const titleSelectors = [
      'input[placeholder*="标题"]',
      'input[placeholder*="title"]',
      '.title-input',
      '[class*="title"] input',
      '#title-input',
      'input[maxlength]',
    ];

    let titleField = null;
    for (const selector of titleSelectors) {
      try {
        titleField = await page.$(selector);
        if (titleField) {
          console.log(`Found title field with selector: ${selector}`);
          break;
        }
      } catch (e) {
        continue;
      }
    }

    if (title && titleField) {
      await titleField.click();
      await new Promise(r => setTimeout(r, 300));

      // Clear and type title
      await page.evaluate(el => el.value = '', titleField);
      await titleField.type(title, { delay: 50 });
      console.log('Title entered');
    } else if (!title) {
      // Try to click auto-generate button
      console.log('Looking for auto-generate title button...');

      const autoGenSelectors = [
        'button:contains("自动生成")',
        '[class*="auto"]',
        '[class*="generate"]',
        'button:contains("AI")',
        '.ai-title-btn',
      ];

      for (const selector of autoGenSelectors) {
        try {
          const btn = await page.$(selector);
          if (btn) {
            await btn.click();
            console.log('Clicked auto-generate title button');
            await new Promise(r => setTimeout(r, 2000));
            break;
          }
        } catch (e) {
          continue;
        }
      }

      // Alternative: try to find button by text content
      const autoGenBtn = await page.evaluateHandle(() => {
        const buttons = Array.from(document.querySelectorAll('button, [role="button"], .btn'));
        return buttons.find(btn =>
          btn.textContent.includes('自动') ||
          btn.textContent.includes('生成') ||
          btn.textContent.includes('AI')
        );
      });

      if (autoGenBtn && await autoGenBtn.asElement()) {
        await (await autoGenBtn.asElement()).click();
        console.log('Clicked auto-generate button');
        await new Promise(r => setTimeout(r, 2000));
      }
    }

    // Take debug screenshot before publishing
    if (config.debug) {
      await page.screenshot({ path: 'debug-before-publish.png' });
      console.log('Debug screenshot saved: debug-before-publish.png');
    }

    // Find and click the publish button
    console.log('Looking for publish button...');

    const publishSelectors = [
      'button:contains("发布")',
      'button:contains("Publish")',
      '.publish-btn',
      '[class*="publish"] button',
      'button[class*="submit"]',
      '#publish-btn',
      '.post-btn',
    ];

    let publishBtn = null;

    // First try with page.evaluate to find by text
    publishBtn = await page.evaluateHandle(() => {
      const buttons = Array.from(document.querySelectorAll('button, [role="button"]'));
      return buttons.find(btn =>
        btn.textContent.includes('发布') ||
        btn.textContent.toLowerCase().includes('publish') ||
        btn.textContent.includes('发送')
      );
    });

    if (!publishBtn || !(await publishBtn.asElement())) {
      // Try with CSS selectors
      for (const selector of publishSelectors) {
        try {
          publishBtn = await page.$(selector);
          if (publishBtn) {
            console.log(`Found publish button with selector: ${selector}`);
            break;
          }
        } catch (e) {
          continue;
        }
      }
    }

    if (publishBtn && (await publishBtn.asElement ? await publishBtn.asElement() : publishBtn)) {
      const btnElement = await publishBtn.asElement ? await publishBtn.asElement() : publishBtn;

      // Scroll button into view
      await page.evaluate(el => el.scrollIntoView(), btnElement);
      await new Promise(r => setTimeout(r, 500));

      // Click publish
      await btnElement.click();
      console.log('Clicked publish button');

      // Wait for publication to complete
      await new Promise(r => setTimeout(r, 5000));

      // Check for success indicators
      const successSelectors = [
        '.success',
        '[class*="success"]',
        '.published',
        '[class*="complete"]',
      ];

      for (const selector of successSelectors) {
        try {
          const successEl = await page.$(selector);
          if (successEl) {
            console.log('✅ Video published successfully!');
            break;
          }
        } catch (e) {
          continue;
        }
      }

      // Take final screenshot
      if (config.debug) {
        await page.screenshot({ path: 'debug-after-publish.png' });
        console.log('Debug screenshot saved: debug-after-publish.png');
      }

    } else {
      console.log('Warning: Could not find publish button');
      console.log('Please click the publish button manually in the browser.');

      // Wait for manual action
      await new Promise(r => setTimeout(r, 30000));
    }

    console.log('=== Upload process completed ===\n');

    // Keep browser open for a moment to verify
    await new Promise(r => setTimeout(r, 3000));

    return true;

  } catch (error) {
    console.error('Error during upload:', error.message);

    if (config.debug && browser) {
      try {
        const pages = await browser.pages();
        if (pages.length > 0) {
          await pages[0].screenshot({ path: 'debug-error.png' });
          console.log('Error screenshot saved: debug-error.png');
        }
      } catch (e) {
        // Ignore screenshot errors
      }
    }

    throw error;

  } finally {
    if (browser) {
      // Wait a bit before closing
      await new Promise(r => setTimeout(r, 2000));
      await browser.close();
    }
  }
}

// Test Chrome profile access
export async function testChromeProfile() {
  console.log('Testing Chrome profile access...');

  let browser;
  try {
    browser = await launchBrowser();
    const page = await browser.newPage();

    await page.goto('https://creator.xiaohongshu.com', {
      waitUntil: 'networkidle2',
      timeout: 30000
    });

    const url = page.url();
    console.log(`Current URL: ${url}`);

    if (url.includes('login')) {
      console.log('\n⚠️  Not logged in to Xiaohongshu.');
      console.log('Please log in manually in the browser window that opened.');
      console.log('After logging in, close the browser and run this script again.');

      // Keep browser open for manual login
      await new Promise(r => setTimeout(r, 120000)); // 2 minutes to login
    } else {
      console.log('✅ Already logged in to Xiaohongshu!');
    }

    return true;

  } catch (error) {
    console.error('Chrome profile test failed:', error.message);
    return false;

  } finally {
    if (browser) {
      await browser.close();
    }
  }
}
