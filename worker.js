export default {
  async fetch(request, env, ctx) {
    const url = new URL(request.url);
    const self = url.origin;

    // =========================
    // 🔒 DOMAIN LOCK
    // =========================
    const allowedDomain = "https://matcheslinks-eaa.pages.dev";

    const origin = request.headers.get("Origin") || "";
    const referer = request.headers.get("Referer") || "";

    if (
      !origin.startsWith(allowedDomain) &&
      !referer.startsWith(allowedDomain) &&
      url.pathname !== "/"  // Allow root check
    ) {
      return Response.redirect("https://t.me/valverdeae", 302);
    }

    // =========================
    // ROOT CHECK
    // =========================
    if (url.pathname === "/") {
      return new Response("HLS Proxy Running", { status: 200 });
    }

    // =========================
    // BLOCK DOWNLOADERS
    // =========================
    const ua = request.headers.get("User-Agent") || "";
    if (/ffmpeg|curl|wget|yt-dlp|python/i.test(ua)) {
      return new Response("Blocked", { status: 403 });
    }

    // =========================
    // 🔥 MAIN PLAYLIST
    // =========================
    if (url.pathname === "/live.m3u8") {
      // 🔥 FIXED USERNAME INSIDE WORKER
      const username = "sgsafsfsfsfsfs";

      // Fetch Kick API
      const apiRes = await fetch(
        `https://kick.com/api/v2/channels/${username}`,
        {
          headers: {
            "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36",
            "Accept": "application/json"
          }
        }
      );

      if (!apiRes.ok) {
        return new Response("Channel not found", { status: 404 });
      }

      const data = await apiRes.json();

      if (!data.playback_url) {
        return new Response("Stream offline", { status: 404 });
      }

      // Fetch original playlist
      const m3u8Res = await fetch(data.playback_url, {
        headers: {
          "Referer": "https://kick.com/",
          "Origin": "https://kick.com",
          "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36"
        }
      });

      if (!m3u8Res.ok) {
        return new Response("Failed to fetch playlist", { status: 500 });
      }

      let m3u8 = await m3u8Res.text();

      // Get hostname without protocol
      const workerHostname = new URL(self).hostname;
      
      // Rewrite IVS domain → Worker domain
      m3u8 = m3u8.replaceAll(
        "https://fa723fc1b171.us-west-2.playback.live-video.net",
        `https://${workerHostname}`
      );

      return new Response(m3u8, {
        headers: {
          "Content-Type": "application/vnd.apple.mpegurl",
          "Access-Control-Allow-Origin": "*", // Temporarily allow all for testing
          "Cache-Control": "no-store, no-cache, must-revalidate",
          "Access-Control-Allow-Headers": "*"
        }
      });
    }

    // =========================
    // 🔥 TS / CHILD PLAYLIST PROXY
    // =========================
    
    // Check if this is a segment request
    if (url.pathname.includes(".ts") || url.pathname.includes(".m3u8")) {
      // Construct the target URL
      const target = `https://fa723fc1b171.us-west-2.playback.live-video.net${url.pathname}${url.search}`;
      
      try {
        const segRes = await fetch(target, {
          headers: {
            "Referer": "https://kick.com/",
            "Origin": "https://kick.com",
            "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36"
          }
        });

        if (!segRes.ok) {
          return new Response(`Failed to fetch segment: ${segRes.status}`, { status: segRes.status });
        }

        const headers = new Headers(segRes.headers);
        headers.set("Access-Control-Allow-Origin", "*"); // Temporarily allow all for testing
        headers.set("Cache-Control", "no-store, no-cache, must-revalidate");
        
        // Ensure correct content type for TS files
        if (url.pathname.endsWith(".ts")) {
          headers.set("Content-Type", "video/MP2T");
        } else if (url.pathname.includes(".m3u8")) {
          headers.set("Content-Type", "application/vnd.apple.mpegurl");
        }

        return new Response(segRes.body, {
          status: segRes.status,
          headers: headers
        });
      } catch (error) {
        return new Response(`Proxy error: ${error.message}`, { status: 500 });
      }
    }

    // If no pattern matches
    return new Response("Not Found", { status: 404 });
  }
};
