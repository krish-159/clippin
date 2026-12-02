export interface FraudInput {
  views: number;
  likes: number;
  comments: number;
  shares: number;
  saves: number;
  likesHidden: boolean;
  prevViews: number;
  deltaViews24h: number;
  deltaLikes24h: number;
  creatorMedianViews: number;
  creatorAvgLikeRatio: number;
  oddHourSharePct?: number;
  spamCommentPct?: number | null;
  accountsReached?: number | null;
  avgWatchTimeSec?: number | null;
  skipRatePct?: number | null;
  engagedViews?: number | null;
  stayedToWatchPct?: number | null;
  feedTrafficPct?: number | null;
  indiaAudiencePct?: number | null;
  sharedDeviceOrIpAccounts: number;
}

export interface FraudSignalMeta {
  code: string;
  label: string;
  weight: number;
  severity: "high" | "medium";
}

export const FRAUD_SIGNAL_CATALOG: Record<string, FraudSignalMeta> = {
  LOW_LIKE_RATIO: {
    code: "LOW_LIKE_RATIO",
    label: "Likes/Views < 0.4% or hidden likes",
    weight: 35,
    severity: "high",
  },
  ZERO_SHARE_SAVE: {
    code: "ZERO_SHARE_SAVE",
    label: "Zero shares & saves on >= 25K views",
    weight: 25,
    severity: "medium",
  },
  STEP_BLOCK_SPIKE: {
    code: "STEP_BLOCK_SPIKE",
    label: "24h step spike >= 20K views with flat likes",
    weight: 30,
    severity: "high",
  },
  ODD_HOUR_SURGE: {
    code: "ODD_HOUR_SURGE",
    label: "01:00–05:00 IST surge > 70% followed by flatline",
    weight: 20,
    severity: "medium",
  },
  BASELINE_OUTLIER: {
    code: "BASELINE_OUTLIER",
    label: "20x above creator median with low engagement",
    weight: 20,
    severity: "medium",
  },
  VIEW_PURGE_DROP: {
    code: "VIEW_PURGE_DROP",
    label: "Platform view purge drop (>3% view decline)",
    weight: 45,
    severity: "high",
  },
  COMMENT_SPAM_BURST: {
    code: "COMMENT_SPAM_BURST",
    label: "Bot/emoji comment spam > 40%",
    weight: 25,
    severity: "medium",
  },
  OAUTH_LOW_WATCH_REELS: {
    code: "OAUTH_LOW_WATCH_REELS",
    label: "IG Reels watch time < 2.5s or skip rate > 75%",
    weight: 35,
    severity: "high",
  },
  OAUTH_SHORTS_TRAFFIC_GAP: {
    code: "OAUTH_SHORTS_TRAFFIC_GAP",
    label: "YT Shorts engaged views / feed traffic below threshold",
    weight: 35,
    severity: "high",
  },
  OAUTH_GEO_MISMATCH: {
    code: "OAUTH_GEO_MISMATCH",
    label: "India viewer share < 60%",
    weight: 25,
    severity: "medium",
  },
  DEVICE_IP_CLUSTER: {
    code: "DEVICE_IP_CLUSTER",
    label: "Device fingerprint / IP shared across >= 2 accounts",
    weight: 40,
    severity: "high",
  },
};

export function evaluateBotScore(i: FraudInput): { score: number; signals: string[] } {
  let score = 0;
  const signals: string[] = [];
  const likeRatio = i.views > 0 ? i.likes / i.views : 0;

  if (i.views >= 5000 && (i.likesHidden || likeRatio < 0.004)) {
    score += 35;
    signals.push("LOW_LIKE_RATIO");
  }
  if (i.views >= 25000 && i.shares === 0 && i.saves === 0) {
    score += 25;
    signals.push("ZERO_SHARE_SAVE");
  }
  if (i.deltaViews24h >= 20000 && i.deltaLikes24h / Math.max(1, i.deltaViews24h) < 0.003) {
    score += 30;
    signals.push("STEP_BLOCK_SPIKE");
  }
  if ((i.oddHourSharePct ?? 0) > 70) {
    score += 20;
    signals.push("ODD_HOUR_SURGE");
  }
  if (
    i.creatorMedianViews > 0 &&
    i.views >= i.creatorMedianViews * 20 &&
    likeRatio < i.creatorAvgLikeRatio * 0.5
  ) {
    score += 20;
    signals.push("BASELINE_OUTLIER");
  }
  if (i.prevViews >= 1000 && i.views < i.prevViews * 0.97) {
    score += 45;
    signals.push("VIEW_PURGE_DROP");
  }
  if (i.comments >= 10 && i.spamCommentPct != null && i.spamCommentPct > 40) {
    score += 25;
    signals.push("COMMENT_SPAM_BURST");
  }
  if (
    (i.avgWatchTimeSec != null && i.avgWatchTimeSec < 2.5) ||
    (i.skipRatePct != null && i.skipRatePct > 75) ||
    (i.accountsReached != null && i.views > 0 && i.accountsReached / i.views < 0.35)
  ) {
    score += 35;
    signals.push("OAUTH_LOW_WATCH_REELS");
  }
  if (
    (i.engagedViews != null && i.views > 0 && i.engagedViews / i.views < 0.35) ||
    (i.stayedToWatchPct != null && i.stayedToWatchPct < 30) ||
    (i.feedTrafficPct != null && i.feedTrafficPct < 45)
  ) {
    score += 35;
    signals.push("OAUTH_SHORTS_TRAFFIC_GAP");
  }
  if (i.indiaAudiencePct != null && i.indiaAudiencePct < 60) {
    score += 25;
    signals.push("OAUTH_GEO_MISMATCH");
  }
  if (i.sharedDeviceOrIpAccounts >= 2) {
    score += 40;
    signals.push("DEVICE_IP_CLUSTER");
  }

  return { score: Math.min(100, score), signals };
}
