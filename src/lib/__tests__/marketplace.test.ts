import crypto from "crypto";
import { describe, expect, it } from "vitest";
import { evaluateBotScore } from "@/lib/anti-fraud";
import {
  calculateWithdrawalBreakdown,
  extractCanonicalPostId,
  sanitizePostBody,
  validateCampaignGuardrails,
} from "@/lib/guardrails";
import { assertBalancedLegs } from "@/lib/ledger";
import { verifyTimingSafeHmacHex } from "@/lib/razorpay";

describe("clippin.in core marketplace invariants", () => {
  it("(a) enforces double-entry ledger rows always sum to 0 paise", () => {
    expect(() =>
      assertBalancedLegs([
        { accountType: "CREATOR_AVAILABLE", ownerId: "usr_1", deltaPaise: -500000n },
        { accountType: "WITHDRAWAL_CLEARING", ownerId: "usr_1", deltaPaise: 475000n },
        { accountType: "PLATFORM_FEE", ownerId: "PLATFORM", deltaPaise: 25000n },
      ])
    ).not.toThrow();

    expect(() =>
      assertBalancedLegs([
        { accountType: "CREATOR_AVAILABLE", ownerId: "usr_1", deltaPaise: -500000n },
        { accountType: "WITHDRAWAL_CLEARING", ownerId: "usr_1", deltaPaise: 470000n },
      ])
    ).toThrow(/Unbalanced ledger transaction/);
  });

  it("(b) rejects campaign per-clip cap above 50% of budget and enforces floors", () => {
    const tooHighCap = validateCampaignGuardrails({
      budgetPaise: 1_000_000,
      cpmPaise: 4_000,
      capPaise: 550_000,
    });
    expect(tooHighCap.ok).toBe(false);

    const lowCpm = validateCampaignGuardrails({
      budgetPaise: 1_000_000,
      cpmPaise: 2_500,
      capPaise: 150_000,
    });
    expect(lowCpm.ok).toBe(false);

    const lowBudget = validateCampaignGuardrails({
      budgetPaise: 150_000,
      cpmPaise: 4_000,
      capPaise: 50_000,
    });
    expect(lowBudget.ok).toBe(false);

    const valid = validateCampaignGuardrails({
      budgetPaise: 1_000_000,
      cpmPaise: 4_000,
      capPaise: 500_000,
    });
    expect(valid.ok).toBe(true);
  });

  it("(c) extracts identical canonicalPostId for duplicate Reel/Short/X URLs", () => {
    const ig1 = extractCanonicalPostId(
      "INSTAGRAM",
      "https://www.instagram.com/reel/C9Seekho01/?igsh=abc"
    );
    const ig2 = extractCanonicalPostId(
      "INSTAGRAM",
      "https://instagram.com/reels/C9Seekho01"
    );
    expect(ig1?.canonicalPostId).toBe("IG:C9Seekho01");
    expect(ig2?.canonicalPostId).toBe("IG:C9Seekho01");

    const yt1 = extractCanonicalPostId(
      "YOUTUBE",
      "https://youtube.com/shorts/BoatShorts02?feature=share"
    );
    const yt2 = extractCanonicalPostId("YOUTUBE", "https://youtu.be/BoatShorts02");
    expect(yt1?.canonicalPostId).toBe("YT:BoatShorts02");
    expect(yt2?.canonicalPostId).toBe("YT:BoatShorts02");

    const x1 = extractCanonicalPostId("X", "https://x.com/creator/status/1899991234567890");
    expect(x1?.canonicalPostId).toBe("X:1899991234567890");
  });

  it("(d) calculates UPI withdrawal fee math accurately (₹5,000 -> ₹250 fee -> ₹4,750 net)", () => {
    const res = calculateWithdrawalBreakdown(500_000, false);
    expect(res.grossPaise).toBe(500_000);
    expect(res.feePaise).toBe(25_000);
    expect(res.netPaise).toBe(475_000);

    const thalaiva = calculateWithdrawalBreakdown(500_000, true);
    expect(thalaiva.feePaise).toBe(0);
    expect(thalaiva.netPaise).toBe(500_000);
  });

  it("(e) scores organic vs bot-spiked clips accurately via 11-signal engine", () => {
    const organic = evaluateBotScore({
      views: 120_000,
      likes: 7_400,
      comments: 190,
      shares: 920,
      saves: 2_100,
      likesHidden: false,
      prevViews: 96_000,
      deltaViews24h: 24_000,
      deltaLikes24h: 1_500,
      creatorMedianViews: 45_000,
      creatorAvgLikeRatio: 0.06,
      indiaAudiencePct: 94,
      sharedDeviceOrIpAccounts: 1,
    });
    expect(organic.score).toBe(0);
    expect(organic.signals).toEqual([]);

    const botSpike = evaluateBotScore({
      views: 63_400,
      likes: 140,
      comments: 18,
      shares: 0,
      saves: 0,
      likesHidden: false,
      prevViews: 8_900,
      deltaViews24h: 54_500,
      deltaLikes24h: 11,
      creatorMedianViews: 2_000,
      creatorAvgLikeRatio: 0.05,
      oddHourSharePct: 82,
      spamCommentPct: 55,
      indiaAudiencePct: 35,
      sharedDeviceOrIpAccounts: 2,
    });
    expect(botSpike.score).toBeGreaterThanOrEqual(70);
    expect(botSpike.signals).toContain("LOW_LIKE_RATIO");
    expect(botSpike.signals).toContain("STEP_BLOCK_SPIKE");
  });

  it("(f) validates timing-safe Razorpay HMAC signatures and blocks feed spam", () => {
    const secret = "test_webhook_secret_123";
    const body = '{"event":"payment.captured"}';
    const validSig = crypto.createHmac("sha256", secret).update(body).digest("hex");
    expect(verifyTimingSafeHmacHex(body, secret, validSig)).toBe(true);
    expect(verifyTimingSafeHmacHex(body, secret, `${validSig.slice(0, -1)}0`)).toBe(false);
    expect(verifyTimingSafeHmacHex(body, "", validSig)).toBe(false);

    expect(sanitizePostBody("DM me to buy real views from smm panel").ok).toBe(false);
    expect(sanitizePostBody("Which Hinglish caption font works best?").ok).toBe(true);
  });
});
