/**
 * Cloudflare Worker for Instagram Video Scraper
 *
 * Fetches latest videos from willz.talks Instagram account
 *
 * Usage:
 * GET / - Get latest video from @willz.talks
 * GET /?url=POST_URL - Get specific Instagram post/reel
 */

export default {
  async fetch(request, env, ctx) {
    const url = new URL(request.url);
    const postUrl = url.searchParams.get('url');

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
      let videoData;

      if (postUrl) {
        // Get specific post
        videoData = await getVideoByUrl(postUrl);
      } else {
        // Get latest video from willz.talks
        videoData = await getLatestVideoFromWillzTalks();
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
 * Get latest video from willz.talks Instagram account
 */
async function getLatestVideoFromWillzTalks() {
  const username = 'willz.talks';

  // Fetch Instagram profile page
  const profileUrl = `https://www.instagram.com/${username}/`;

  const response = await fetch(profileUrl, {
    headers: {
      'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
      'Accept': 'text/html,application/xhtml+xml,application/xml;q=0.9,image/webp,*/*;q=0.8',
      'Accept-Language': 'en-US,en;q=0.5',
      'Cache-Control': 'no-cache',
    },
  });

  if (!response.ok) {
    throw new Error(`Failed to fetch Instagram profile: ${response.status} ${response.statusText}`);
  }

  const html = await response.text();

  // Extract JSON data from the page
  // Instagram embeds data in multiple script tags
  let postData = null;

  // Try to find the data in script tags
  const scriptMatches = html.matchAll(/<script type="application\/ld\+json">(.*?)<\/script>/gs);

  for (const match of scriptMatches) {
    try {
      const data = JSON.parse(match[1]);
      if (data && data['@type'] === 'ProfilePage') {
        postData = data;
        break;
      }
    } catch (e) {
      // Continue to next match
    }
  }

  // Try alternate method: look for shared data
  const sharedDataMatch = html.match(/window\._sharedData = ({.*?});<\/script>/s);
  if (sharedDataMatch) {
    try {
      const sharedData = JSON.parse(sharedDataMatch[1]);
      const user = sharedData?.entry_data?.ProfilePage?.[0]?.graphql?.user;

      if (user && user.edge_owner_to_timeline_media?.edges?.length > 0) {
        // Find the first video post
        for (const edge of user.edge_owner_to_timeline_media.edges) {
          const node = edge.node;
          if (node.is_video || node.__typename === 'GraphVideo') {
            const postUrl = `https://www.instagram.com/p/${node.shortcode}/`;
            return await getVideoByUrl(postUrl);
          }
        }
      }
    } catch (e) {
      console.error('Error parsing shared data:', e);
    }
  }

  // Alternative: Try to extract shortcode from the page and construct URL
  const shortcodeMatch = html.match(/"shortcode":"([^"]+)"/);
  if (shortcodeMatch) {
    const postUrl = `https://www.instagram.com/p/${shortcodeMatch[1]}/`;
    return await getVideoByUrl(postUrl);
  }

  // If we still don't have data, try the Instagram API approach
  // Use the embed endpoint which is more accessible
  const embedUrl = `https://www.instagram.com/${username}/embed/`;
  const embedResponse = await fetch(embedUrl, {
    headers: {
      'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36',
    },
  });

  if (embedResponse.ok) {
    const embedHtml = await embedResponse.text();
    const embedShortcodeMatch = embedHtml.match(/instagram\.com\/p\/([a-zA-Z0-9_-]+)/);

    if (embedShortcodeMatch) {
      const postUrl = `https://www.instagram.com/p/${embedShortcodeMatch[1]}/`;
      return await getVideoByUrl(postUrl);
    }
  }

  throw new Error('Could not find video data for willz.talks. Instagram may have changed their page structure.');
}

/**
 * Get video data from a specific Instagram post URL
 */
async function getVideoByUrl(postUrl) {
  // Ensure URL is properly formatted
  let cleanUrl = postUrl.trim();

  // Extract shortcode from URL
  const shortcodeMatch = cleanUrl.match(/instagram\.com\/(?:p|reel)\/([a-zA-Z0-9_-]+)/);

  if (!shortcodeMatch) {
    throw new Error('Invalid Instagram URL format');
  }

  const shortcode = shortcodeMatch[1];
  const normalizedUrl = `https://www.instagram.com/p/${shortcode}/`;

  // Try the oEmbed API first (most reliable)
  try {
    const oembedUrl = `https://graph.facebook.com/v12.0/instagram_oembed?url=${encodeURIComponent(normalizedUrl)}&access_token=`;

    // Try without access token (public posts)
    const oembedResponse = await fetch(`https://www.instagram.com/p/${shortcode}/embed/captioned/`, {
      headers: {
        'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36',
      },
    });

    if (oembedResponse.ok) {
      const embedHtml = await oembedResponse.text();

      // The embed page contains the video URL
      const videoUrlMatch = embedHtml.match(/"video_url":"([^"]+)"/);
      const thumbnailMatch = embedHtml.match(/"thumbnail_url":"([^"]+)"/);

      if (videoUrlMatch) {
        const videoUrl = videoUrlMatch[1].replace(/\\u0026/g, '&').replace(/\\\//g, '/');
        const thumbnailUrl = thumbnailMatch ? thumbnailMatch[1].replace(/\\u0026/g, '&').replace(/\\\//g, '/') : null;

        return {
          success: true,
          instagram_url: normalizedUrl,
          download_url: videoUrl,
          thumbnail_url: thumbnailUrl,
          shortcode: shortcode,
          message: 'Video from @willz.talks',
        };
      }
    }
  } catch (e) {
    console.error('Embed API failed:', e);
  }

  // Fallback: Fetch the post page directly
  const response = await fetch(normalizedUrl, {
    headers: {
      'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
      'Accept': 'text/html,application/xhtml+xml,application/xml;q=0.9,image/webp,*/*;q=0.8',
      'Accept-Language': 'en-US,en;q=0.5',
    },
  });

  if (!response.ok) {
    throw new Error(`Failed to fetch Instagram post: ${response.status}`);
  }

  const html = await response.text();

  // Try to extract video URL from the page
  let videoUrl = null;
  let thumbnailUrl = null;

  // Method 1: Look for video_url in the HTML
  const videoUrlMatch = html.match(/"video_url":"([^"]+)"/);
  if (videoUrlMatch) {
    videoUrl = videoUrlMatch[1].replace(/\\u0026/g, '&').replace(/\\\//g, '/');
  }

  // Method 2: Look in shared data
  const sharedDataMatch = html.match(/window\._sharedData = ({.*?});<\/script>/s);
  if (sharedDataMatch && !videoUrl) {
    try {
      const sharedData = JSON.parse(sharedDataMatch[1]);
      const media = sharedData?.entry_data?.PostPage?.[0]?.graphql?.shortcode_media;

      if (media) {
        videoUrl = media.video_url;
        thumbnailUrl = media.thumbnail_src || media.display_url;
      }
    } catch (e) {
      console.error('Error parsing shared data:', e);
    }
  }

  // Method 3: Look for og:video meta tag
  if (!videoUrl) {
    const ogVideoMatch = html.match(/<meta property="og:video" content="([^"]+)"/);
    if (ogVideoMatch) {
      videoUrl = ogVideoMatch[1];
    }
  }

  // Look for thumbnail
  if (!thumbnailUrl) {
    const ogImageMatch = html.match(/<meta property="og:image" content="([^"]+)"/);
    if (ogImageMatch) {
      thumbnailUrl = ogImageMatch[1];
    }
  }

  if (!videoUrl) {
    // Return partial data with the Instagram URL at least
    return {
      success: false,
      instagram_url: normalizedUrl,
      download_url: null,
      thumbnail_url: thumbnailUrl,
      shortcode: shortcode,
      error: 'Could not extract video download URL. Instagram may require login or has changed their structure.',
      message: 'You can still view the video at the instagram_url',
    };
  }

  return {
    success: true,
    instagram_url: normalizedUrl,
    download_url: videoUrl,
    thumbnail_url: thumbnailUrl,
    shortcode: shortcode,
    message: 'Video from @willz.talks',
  };
}
