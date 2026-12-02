import { describe, expect, it } from "vitest";
import { evaluateBotScore } from "@/lib/anti-fraud";
import {
  calculateWithdrawalBreakdown,
  extractCanonicalPostId,
  validateCampaignGuardrails,
} from "@/lib/guardrails";
import { assertBalancedLegs } from "@/lib/ledger";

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
      budgetPaise: 1_000_000, // ₹10,000
      cpmPaise: 4_000, // ₹40/1K
      capPaise: 550_000, // ₹5,500 (> 50%)
    });
    expect(tooHighCap.ok).toBe(false);

    const lowCpm = validateCampaignGuardrails({
      budgetPaise: 1_000_000,
      cpmPaise: 2_500, // ₹25 < ₹30 floor
      capPaise: 150_000,
    });
    expect(lowCpm.ok).toBe(false);

    const lowBudget = validateCampaignGuardrails({
      budgetPaise: 150_000, // ₹1,500 < ₹2,000 floor
      cpmPaise: 4_000,
      capPaise: 50_000,
    });
    expect(lowBudget.ok).toBe(false);

    const valid = validateCampaignGuardrails({
      budgetPaise: 1_000_000,
      cpmPaise: 4_000,
      capPaise: 500_000, // exactly 50%
    });
    expect(valid.ok).toBe(true);
  });

  it("(c) extracts identical canonicalPostId for duplicate Reel/Short URLs", () => {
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

    const yt1 = extractCanonicalPostId("YOUTUBE", "https://youtube.com/shorts/BoatShorts02?feature=share");
    const yt2 = extractCanonicalPostId("YOUTUBE", "https://youtu.be/BoatShorts02");
    expect(yt1?.canonicalPostId).toBe("YT:BoatShorts02");
    expect(yt2?.canonicalPostId).toBe("YT:BoatShorts02");
  });

  it("(d) calculates UPI withdrawal fee math accurately (₹5,000 -> ₹250 fee -> ₹4,750 net)", () => {
    const res = calculateWithdrawalBreakdown(500_000, false); // ₹5,000 in paise
    expect(res.grossPaise).toBe(500_000);
    expect(res.feePaise).toBe(25_000); // ₹250
    expect(res.netPaise).toBe(475_000); // ₹4,750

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
});
