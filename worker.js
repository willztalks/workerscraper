/**
 * Cloudflare Worker for Multi-Platform Content Scraper
 * Supports: Instagram, TikTok, and Substack Notes
 *
 * Usage:
 * GET /latest?username=USERNAME - Get latest content (checks Instagram -> TikTok -> Substack)
 * GET /instagram?username=USERNAME - Get latest Instagram post
 * GET /tiktok?username=USERNAME - Get latest TikTok video
 * GET /substack?username=USERNAME - Get latest Substack note
 * GET /tiktok?url=VIDEO_URL - Get specific TikTok video
 */

export default {
  async fetch(request, env, ctx) {
    const url = new URL(request.url);
    const path = url.pathname;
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

    try {
      // Route to different endpoints
      if (path === '/latest' && username) {
        return await handleLatest(username, corsHeaders);
      } else if (path === '/instagram' && username) {
        return await handleInstagram(username, corsHeaders);
      } else if (path === '/tiktok' && (username || videoUrl)) {
        return await handleTikTok(username, videoUrl, corsHeaders);
      } else if (path === '/substack' && username) {
        return await handleSubstack(username, corsHeaders);
      } else {
        // Show usage page
        return new Response(getUsageHTML(), {
          headers: { ...corsHeaders, 'Content-Type': 'text/html' },
        });
      }
    } catch (error) {
      return new Response(JSON.stringify({
        error: error.message,
        stack: error.stack
      }), {
        status: 500,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }
  }
};

/**
 * Get latest content from any platform (checks in order: Instagram -> TikTok -> Substack)
 */
async function handleLatest(username, corsHeaders) {
  const results = {
    instagram: null,
    tiktok: null,
    substack: null,
    errors: {}
  };

  // Try Instagram first
  try {
    const instagramData = await getLatestInstagramPost(username);
    if (instagramData) {
      results.instagram = instagramData;
    }
  } catch (error) {
    results.errors.instagram = error.message;
  }

  // Try TikTok second
  try {
    const tiktokData = await getLatestVideoFromUser(username);
    if (tiktokData) {
      results.tiktok = tiktokData;
    }
  } catch (error) {
    results.errors.tiktok = error.message;
  }

  // Try Substack third
  try {
    const substackData = await getLatestSubstackNote(username);
    if (substackData) {
      results.substack = substackData;
    }
  } catch (error) {
    results.errors.substack = error.message;
  }

  // Return all results
  return new Response(JSON.stringify(results, null, 2), {
    headers: { ...corsHeaders, 'Content-Type': 'application/json' },
  });
}

/**
 * Handle Instagram requests
 */
async function handleInstagram(username, corsHeaders) {
  try {
    const data = await getLatestInstagramPost(username);
    return new Response(JSON.stringify(data, null, 2), {
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });
  } catch (error) {
    return new Response(JSON.stringify({ error: error.message, stack: error.stack }), {
      status: 500,
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });
  }
}

/**
 * Handle TikTok requests
 */
async function handleTikTok(username, videoUrl, corsHeaders) {
  try {
    let videoData;
    if (videoUrl) {
      videoData = await getVideoByUrl(videoUrl);
    } else if (username) {
      videoData = await getLatestVideoFromUser(username);
    }

    if (!videoData) {
      return new Response(JSON.stringify({ error: 'Video not found' }), {
        status: 404,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    return new Response(JSON.stringify(videoData, null, 2), {
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });
  } catch (error) {
    return new Response(JSON.stringify({ error: error.message, stack: error.stack }), {
      status: 500,
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });
  }
}

/**
 * Handle Substack requests
 */
async function handleSubstack(username, corsHeaders) {
  try {
    const data = await getLatestSubstackNote(username);
    return new Response(JSON.stringify(data, null, 2), {
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });
  } catch (error) {
    return new Response(JSON.stringify({ error: error.message, stack: error.stack }), {
      status: 500,
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });
  }
}

/**
 * Get latest Instagram post from a user
 */
async function getLatestInstagramPost(username) {
  // Clean username
  username = username.replace('@', '').replace('.', '');

  // Try multiple methods to get Instagram data
  // Method 1: Try the public profile endpoint
  try {
    const profileUrl = `https://www.instagram.com/${username}/?__a=1&__d=dis`;
    const response = await fetch(profileUrl, {
      headers: {
        'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
        'Accept': 'application/json',
        'X-Requested-With': 'XMLHttpRequest',
      },
    });

    if (response.ok) {
      const data = await response.json();
      const user = data?.graphql?.user || data?.data?.user;

      if (user && user.edge_owner_to_timeline_media?.edges?.length > 0) {
        const latestPost = user.edge_owner_to_timeline_media.edges[0].node;
        return formatInstagramPost(latestPost, username);
      }
    }
  } catch (e) {
    console.log('Method 1 failed:', e.message);
  }

  // Method 2: Try scraping the HTML
  try {
    const pageUrl = `https://www.instagram.com/${username}/`;
    const response = await fetch(pageUrl, {
      headers: {
        'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
      },
    });

    if (!response.ok) {
      throw new Error(`Failed to fetch Instagram page: ${response.status}`);
    }

    const html = await response.text();

    // Try to extract JSON data from various script tags
    // Pattern 1: window._sharedData
    let match = html.match(/window\._sharedData\s*=\s*({.+?});<\/script>/);
    if (match) {
      const sharedData = JSON.parse(match[1]);
      const user = sharedData?.entry_data?.ProfilePage?.[0]?.graphql?.user;

      if (user && user.edge_owner_to_timeline_media?.edges?.length > 0) {
        const latestPost = user.edge_owner_to_timeline_media.edges[0].node;
        return formatInstagramPost(latestPost, username);
      }
    }

    // Pattern 2: Look for application/ld+json
    const ldJsonMatches = html.matchAll(/<script type="application\/ld\+json">(.+?)<\/script>/gs);
    for (const ldMatch of ldJsonMatches) {
      try {
        const ldData = JSON.parse(ldMatch[1]);
        if (ldData['@type'] === 'ProfilePage' || ldData['@type'] === 'ImageObject') {
          // Extract what we can from LD+JSON
          return {
            platform: 'instagram',
            username: username,
            profile_url: `https://www.instagram.com/${username}/`,
            data: ldData,
            note: 'Limited data available from Instagram. They may have changed their page structure.',
          };
        }
      } catch (e) {
        continue;
      }
    }

    // Pattern 3: Try to find embedded JSON in script tags
    const scriptMatches = html.matchAll(/<script[^>]*>(.+?)<\/script>/gs);
    for (const scriptMatch of scriptMatches) {
      const scriptContent = scriptMatch[1];
      if (scriptContent.includes('edge_owner_to_timeline_media') || scriptContent.includes('shortcode_media')) {
        try {
          // Try to extract JSON from the script
          const jsonMatch = scriptContent.match(/({.*edge_owner_to_timeline_media.*})/);
          if (jsonMatch) {
            const data = JSON.parse(jsonMatch[1]);
            if (data.edge_owner_to_timeline_media?.edges?.length > 0) {
              const latestPost = data.edge_owner_to_timeline_media.edges[0].node;
              return formatInstagramPost(latestPost, username);
            }
          }
        } catch (e) {
          continue;
        }
      }
    }

    throw new Error(`Could not find video data for ${username}. Instagram may have changed their page structure.`);
  } catch (error) {
    throw new Error(`Could not find video data for ${username}. Instagram may have changed their page structure.`);
  }
}

/**
 * Format Instagram post data
 */
function formatInstagramPost(post, username) {
  const isVideo = post.is_video || post.__typename === 'GraphVideo';
  const shortcode = post.shortcode;
  const postUrl = `https://www.instagram.com/p/${shortcode}/`;

  return {
    platform: 'instagram',
    type: isVideo ? 'video' : 'image',
    username: username,
    post_url: postUrl,
    shortcode: shortcode,
    caption: post.edge_media_to_caption?.edges?.[0]?.node?.text || '',
    media_url: post.display_url,
    video_url: isVideo ? post.video_url : null,
    thumbnail_url: post.thumbnail_src || post.display_url,
    likes: post.edge_liked_by?.count || post.edge_media_preview_like?.count || 0,
    comments: post.edge_media_to_comment?.count || 0,
    timestamp: post.taken_at_timestamp,
    dimensions: {
      width: post.dimensions?.width,
      height: post.dimensions?.height,
    },
    html_embed: `<blockquote class="instagram-media" data-instgrm-permalink="${postUrl}" data-instgrm-version="14"></blockquote>
<script async src="//www.instagram.com/embed.js"></script>`,
  };
}

/**
 * Get latest Substack note from a user
 */
async function getLatestSubstackNote(username) {
  // Clean username
  username = username.replace('@', '');

  // Try the user's notes feed
  const notesUrl = `https://substack.com/@${username}`;

  try {
    const response = await fetch(notesUrl, {
      headers: {
        'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
      },
    });

    if (!response.ok) {
      throw new Error(`Failed to fetch Substack profile: ${response.status}`);
    }

    const html = await response.text();

    // Try to find embedded JSON data
    // Substack often embeds data in window.__PRELOADED_STATE__ or similar
    let match = html.match(/window\.__PRELOADED_STATE__\s*=\s*({.+?});<\/script>/);
    if (!match) {
      match = html.match(/window\.__INITIAL_STATE__\s*=\s*({.+?});<\/script>/);
    }

    if (match) {
      try {
        const data = JSON.parse(match[1]);
        // Navigate the data structure to find notes
        const notes = data?.notes || data?.posts || [];

        if (notes.length > 0) {
          const latestNote = notes[0];
          return formatSubstackNote(latestNote, username);
        }
      } catch (e) {
        console.log('Error parsing Substack data:', e.message);
      }
    }

    // Alternative: Try to scrape note links from HTML
    const noteMatches = html.matchAll(/\/note\/([a-z0-9-]+)/gi);
    const noteIds = [...new Set([...noteMatches].map(m => m[1]))];

    if (noteIds.length > 0) {
      // Return the first note ID found
      const noteUrl = `https://substack.com/@${username}/note/${noteIds[0]}`;
      return {
        platform: 'substack',
        username: username,
        note_url: noteUrl,
        note_id: noteIds[0],
        profile_url: notesUrl,
        note: 'Note found but full content requires additional parsing',
      };
    }

    throw new Error('Could not find any notes for this Substack user');
  } catch (error) {
    throw new Error(`Failed to get Substack notes: ${error.message}`);
  }
}

/**
 * Format Substack note data
 */
function formatSubstackNote(note, username) {
  return {
    platform: 'substack',
    username: username,
    note_id: note.id || note.slug,
    note_url: note.canonical_url || `https://substack.com/@${username}/note/${note.id}`,
    title: note.title,
    content: note.body || note.truncated_body_text,
    published_date: note.post_date || note.publishedAt,
    likes: note.reactions?.❤ || 0,
    comments_count: note.comment_count || 0,
    profile_url: `https://substack.com/@${username}`,
  };
}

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
  <title>Multi-Platform Content Scraper</title>
  <style>
    body {
      font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Oxygen, Ubuntu, Cantarell, sans-serif;
      max-width: 900px;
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
    .platforms {
      display: flex;
      gap: 10px;
      margin: 20px 0;
    }
    .platform-badge {
      padding: 5px 12px;
      border-radius: 20px;
      font-size: 12px;
      font-weight: bold;
    }
    .instagram { background: #E1306C; color: white; }
    .tiktok { background: #000; color: white; }
    .substack { background: #FF6719; color: white; }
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
      font-size: 13px;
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
    pre {
      background: #f8f9fa;
      padding: 15px;
      border-radius: 5px;
      overflow-x: auto;
    }
  </style>
</head>
<body>
  <div class="container">
    <h1>Multi-Platform Content Scraper</h1>
    <p>Fetch content from Instagram, TikTok, and Substack Notes using this Cloudflare Worker.</p>

    <div class="platforms">
      <span class="platform-badge instagram">Instagram</span>
      <span class="platform-badge tiktok">TikTok</span>
      <span class="platform-badge substack">Substack</span>
    </div>

    <div class="endpoint">
      <h3>🔥 Get Latest Content (All Platforms)</h3>
      <div class="example">
        <code>GET /latest?username=USERNAME</code>
      </div>
      <p>Checks Instagram → TikTok → Substack and returns all available content.</p>
      <p>Example: <a href="/latest?username=willztalks">/latest?username=willztalks</a></p>
    </div>

    <div class="endpoint">
      <h3>📷 Instagram - Latest Post</h3>
      <div class="example">
        <code>GET /instagram?username=USERNAME</code>
      </div>
      <p>Example: <a href="/instagram?username=willztalks">/instagram?username=willztalks</a></p>
    </div>

    <div class="endpoint">
      <h3>🎵 TikTok - Latest Video</h3>
      <div class="example">
        <code>GET /tiktok?username=USERNAME</code>
      </div>
      <p>Example: <a href="/tiktok?username=willztalks">/tiktok?username=willztalks</a></p>
    </div>

    <div class="endpoint">
      <h3>🎵 TikTok - Specific Video</h3>
      <div class="example">
        <code>GET /tiktok?url=VIDEO_URL</code>
      </div>
      <p>Example: <a href="/tiktok?url=https://www.tiktok.com/@willztalks/video/7106594312292453675">/tiktok?url=https://www.tiktok.com/@willztalks/video/7106594312292453675</a></p>
    </div>

    <div class="endpoint">
      <h3>📝 Substack - Latest Note</h3>
      <div class="example">
        <code>GET /substack?username=USERNAME</code>
      </div>
      <p>Example: <a href="/substack?username=willztalks">/substack?username=willztalks</a></p>
    </div>

    <h3>Response Format Examples</h3>

    <h4>/latest Endpoint</h4>
    <pre><code>{
  "instagram": { /* Instagram post data */ },
  "tiktok": { /* TikTok video data */ },
  "substack": { /* Substack note data */ },
  "errors": {
    "instagram": "Error message if failed",
    "tiktok": "Error message if failed",
    "substack": "Error message if failed"
  }
}</code></pre>

    <h4>Platform-Specific Endpoints</h4>
    <p>Each platform returns structured data including URLs, metadata, and embed codes.</p>

    <h3>JavaScript Usage Example</h3>
    <pre><code>// Fetch latest content from all platforms
const response = await fetch('/latest?username=willztalks');
const data = await response.json();

// Check what's available
if (data.instagram) {
  console.log('Latest Instagram post:', data.instagram);
}
if (data.tiktok) {
  console.log('Latest TikTok video:', data.tiktok);
}
if (data.substack) {
  console.log('Latest Substack note:', data.substack);
}</code></pre>

    <h3>Features</h3>
    <ul>
      <li>✅ CORS enabled for cross-origin requests</li>
      <li>✅ Multiple platform support in one API</li>
      <li>✅ Fallback mechanisms for each platform</li>
      <li>✅ Ready-to-use HTML embed codes</li>
      <li>✅ Error handling for platform changes</li>
    </ul>

    <h3>Notes</h3>
    <ul>
      <li>Instagram, TikTok, and Substack may change their page structures without notice</li>
      <li>Some platforms may rate-limit requests</li>
      <li>Download URLs may expire after some time</li>
      <li>Always respect platform Terms of Service and content creators' rights</li>
    </ul>
  </div>
</body>
</html>`;
}
