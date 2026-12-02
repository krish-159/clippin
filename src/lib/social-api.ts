import { SocialPlatform } from "@prisma/client";
import { decryptOAuthToken } from "./auth";

export interface FetchedPostMetrics {
  views: number;
  likes: number;
  comments: number;
  shares: number;
  saves: number;
  accountsReached?: number | null;
  avgWatchTimeSec?: number | null;
  skipRatePct?: number | null;
  engagedViews?: number | null;
  stayedToWatchPct?: number | null;
  feedTrafficPct?: number | null;
  indiaAudiencePct?: number | null;
}

export interface RecentShortItem {
  videoId: string;
  title: string;
  url: string;
  publishedAt: string;
  viewCount: number;
}

export async function verifyPublicBioCodeLive(params: {
  platform: SocialPlatform;
  handle: string;
  bioCode: string;
}): Promise<boolean> {
  if (process.env.SOCIAL_API_MODE !== "live") return true;

  const targetUrl =
    params.platform === "INSTAGRAM"
      ? `https://www.instagram.com/${params.handle}/`
      : params.platform === "YOUTUBE"
        ? `https://www.youtube.com/@${params.handle}`
        : `https://x.com/${params.handle}`;

  try {
    const res = await fetch(targetUrl, {
      headers: { "User-Agent": "Mozilla/5.0 (compatible; ClippinVerifier/1.0)" },
      signal: AbortSignal.timeout(8000),
    });
    if (!res.ok) return false;
    const html = await res.text();
    return html.includes(params.bioCode);
  } catch {
    return false;
  }
}

export async function fetchRecentShortsForAccount(params: {
  handle: string;
  oauthTokenEnc: string | null;
}): Promise<RecentShortItem[]> {
  if (process.env.SOCIAL_API_MODE !== "live" || !params.oauthTokenEnc) {
    return [
      {
        videoId: `yt_${params.handle.slice(0, 6)}_01`,
        title: "3 Productivity Shortcuts You Missed (Hindi)",
        url: `https://youtube.com/shorts/${params.handle.slice(0, 6)}Short1`,
        publishedAt: new Date(Date.now() - 35 * 60 * 1000).toISOString(),
        viewCount: 1840,
      },
      {
        videoId: `yt_${params.handle.slice(0, 6)}_02`,
        title: "POV: You Turn On ANC in Mumbai Local",
        url: `https://youtube.com/shorts/${params.handle.slice(0, 6)}Short2`,
        publishedAt: new Date(Date.now() - 88 * 60 * 1000).toISOString(),
        viewCount: 4120,
      },
    ];
  }

  try {
    const token = decryptOAuthToken(params.oauthTokenEnc);
    const twoHoursAgo = new Date(Date.now() - 2 * 3600 * 1000).toISOString();
    const searchUrl = new URL("https://www.googleapis.com/youtube/v3/search");
    searchUrl.searchParams.set("part", "snippet");
    searchUrl.searchParams.set("forMine", "true");
    searchUrl.searchParams.set("type", "video");
    searchUrl.searchParams.set("publishedAfter", twoHoursAgo);
    searchUrl.searchParams.set("maxResults", "10");

    const res = await fetch(searchUrl.toString(), {
      headers: { Authorization: `Bearer ${token}` },
      signal: AbortSignal.timeout(8000),
    });
    if (!res.ok) return [];
    const data = (await res.json()) as {
      items?: Array<{ id?: { videoId?: string }; snippet?: { title?: string; publishedAt?: string } }>;
    };
    return (data.items || [])
      .filter((i) => i.id?.videoId)
      .map((i) => ({
        videoId: i.id!.videoId!,
        title: i.snippet?.title || "YouTube Short",
        url: `https://youtube.com/shorts/${i.id!.videoId!}`,
        publishedAt: i.snippet?.publishedAt || new Date().toISOString(),
        viewCount: 0,
      }));
  } catch {
    return [];
  }
}

export async function fetchPostMetricsLive(params: {
  platform: SocialPlatform;
  canonicalPostId: string;
  oauthTokenEnc: string | null;
}): Promise<FetchedPostMetrics | null> {
  if (process.env.SOCIAL_API_MODE !== "live" || !params.oauthTokenEnc) {
    return null;
  }

  try {
    const token = decryptOAuthToken(params.oauthTokenEnc);
    const postId = params.canonicalPostId.split(":")[1];

    if (params.platform === "YOUTUBE" && postId) {
      const res = await fetch(
        `https://www.googleapis.com/youtube/v3/videos?part=statistics&id=${encodeURIComponent(postId)}`,
        {
          headers: { Authorization: `Bearer ${token}` },
          signal: AbortSignal.timeout(8000),
        }
      );
      if (!res.ok) return null;
      const data = (await res.json()) as {
        items?: Array<{ statistics?: { viewCount?: string; likeCount?: string; commentCount?: string } }>;
      };
      const stats = data.items?.[0]?.statistics;
      if (!stats) return null;
      return {
        views: Number(stats.viewCount || 0),
        likes: Number(stats.likeCount || 0),
        comments: Number(stats.commentCount || 0),
        shares: 0,
        saves: 0,
      };
    }

    if (params.platform === "INSTAGRAM" && postId) {
      const res = await fetch(
        `https://graph.instagram.com/v21.0/${encodeURIComponent(postId)}/insights?metric=plays,likes,comments,shares,saved,reach,ig_reels_avg_watch_time`,
        {
          headers: { Authorization: `Bearer ${token}` },
          signal: AbortSignal.timeout(8000),
        }
      );
      if (!res.ok) return null;
      const data = (await res.json()) as {
        data?: Array<{ name: string; values?: Array<{ value: number }> }>;
      };
      const getVal = (name: string) =>
        data.data?.find((m) => m.name === name)?.values?.[0]?.value ?? 0;

      const avgWatchMs = getVal("ig_reels_avg_watch_time");
      return {
        views: getVal("plays"),
        likes: getVal("likes"),
        comments: getVal("comments"),
        shares: getVal("shares"),
        saves: getVal("saved"),
        accountsReached: getVal("reach") || null,
        avgWatchTimeSec: avgWatchMs > 0 ? avgWatchMs / 1000 : null,
      };
    }

    return null;
  } catch {
    return null;
  }
}
