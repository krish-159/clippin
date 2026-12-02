import {
  AccessMode,
  CampaignStatus,
  ContentFormat,
  MembershipStatus,
  PayoutModel,
  PayoutStatus,
  PrismaClient,
  SocialPlatform,
  SubmissionStatus,
  UserRole,
} from "@prisma/client";
import Redis from "ioredis";
import { getCurrentIsoWeekKey, getIstDateString } from "../src/lib/format";
import { evaluateBotScore } from "../src/lib/anti-fraud";

const prisma = new PrismaClient();

const CREATOR_SEED = [
  {
    id: "usr_aarav",
    name: "Aarav Sharma",
    phoneE164: "+919876543210",
    email: "aarav.sharma@clippin.in",
    stateName: "Maharashtra",
    cityName: "Mumbai",
    upiId: "aarav@okicici",
    approvedViewsTotal: 1564175n,
    lifetimeEarnedPaise: 14250000n, // ₹1,42,500
    availablePaise: 1850000n, // ₹18,500 ready to withdraw
    handle: "aaravclips.in",
    platform: "INSTAGRAM" as SocialPlatform,
    followers: 42500,
    weeklyViews: 1564175,
  },
  {
    id: "usr_priya",
    name: "Priya Nair",
    phoneE164: "+919811223344",
    email: "priya.nair@clippin.in",
    stateName: "Karnataka",
    cityName: "Bengaluru",
    upiId: "priyanair@okhdfcbank",
    approvedViewsTotal: 1120400n,
    lifetimeEarnedPaise: 9840000n,
    availablePaise: 620000n,
    handle: "priyareels_blr",
    platform: "YOUTUBE" as SocialPlatform,
    followers: 61200,
    weeklyViews: 1120400,
  },
  {
    id: "usr_rohan",
    name: "Rohan Verma",
    phoneE164: "+919822334455",
    email: "rohan.v@clippin.in",
    stateName: "Delhi",
    cityName: "New Delhi",
    upiId: "rohanverma@ybl",
    approvedViewsTotal: 894200n,
    lifetimeEarnedPaise: 7650000n,
    availablePaise: 410000n,
    handle: "rohancuts",
    platform: "INSTAGRAM" as SocialPlatform,
    followers: 19800,
    weeklyViews: 894200,
  },
  {
    id: "usr_karthik",
    name: "Karthik Sundaram",
    phoneE164: "+919840112233",
    email: "karthik.s@clippin.in",
    stateName: "Tamil Nadu",
    cityName: "Chennai",
    upiId: "karthik@oksbi",
    approvedViewsTotal: 10450000n, // Thalaiva tier!
    lifetimeEarnedPaise: 41200000n,
    availablePaise: 2250000n,
    handle: "karthikshorts",
    platform: "YOUTUBE" as SocialPlatform,
    followers: 185000,
    weeklyViews: 782000,
  },
  {
    id: "usr_ananya",
    name: "Ananya Mishra",
    phoneE164: "+919711223300",
    email: "ananya.m@clippin.in",
    stateName: "Uttar Pradesh",
    cityName: "Lucknow",
    upiId: "ananya@paytm",
    approvedViewsTotal: 540200n,
    lifetimeEarnedPaise: 4210000n,
    availablePaise: 320000n,
    handle: "ananyacreates",
    platform: "INSTAGRAM" as SocialPlatform,
    followers: 14200,
    weeklyViews: 540200,
  },
  {
    id: "usr_aman",
    name: "Aman Kumar",
    phoneE164: "+919934556677",
    email: "aman.k@clippin.in",
    stateName: "Bihar",
    cityName: "Patna",
    upiId: "amankumar@ybl",
    approvedViewsTotal: 312000n,
    lifetimeEarnedPaise: 2450000n,
    availablePaise: 190000n,
    handle: "aman_patna_clips",
    platform: "YOUTUBE" as SocialPlatform,
    followers: 8400,
    weeklyViews: 312000,
  },
  {
    id: "usr_sneha",
    name: "Sneha Kulkarni",
    phoneE164: "+919820119988",
    email: "sneha.k@clippin.in",
    stateName: "Maharashtra",
    cityName: "Pune",
    upiId: "snehak@okaxis",
    approvedViewsTotal: 2240000n, // Megastar
    lifetimeEarnedPaise: 11800000n,
    availablePaise: 940000n,
    handle: "sneha.edits.pune",
    platform: "INSTAGRAM" as SocialPlatform,
    followers: 54000,
    weeklyViews: 645000,
  },
  {
    id: "usr_vikram",
    name: "Vikramaditya Singh",
    phoneE164: "+919818009911",
    email: "vikram.s@clippin.in",
    stateName: "Delhi",
    cityName: "Dwarka",
    upiId: "vikram@okicici",
    approvedViewsTotal: 185000n,
    lifetimeEarnedPaise: 1480000n,
    availablePaise: 120000n,
    handle: "vikram_finshorts",
    platform: "YOUTUBE" as SocialPlatform,
    followers: 11900,
    weeklyViews: 185000,
  },
  {
    id: "usr_divya",
    name: "Divya Ramesh",
    phoneE164: "+919845667788",
    email: "divya.r@clippin.in",
    stateName: "Karnataka",
    cityName: "Mysuru",
    upiId: "divyar@ybl",
    approvedViewsTotal: 420000n,
    lifetimeEarnedPaise: 3150000n,
    availablePaise: 250000n,
    handle: "divyaclips.ka",
    platform: "INSTAGRAM" as SocialPlatform,
    followers: 23400,
    weeklyViews: 420000,
  },
  {
    id: "usr_aditya",
    name: "Aditya Tiwari",
    phoneE164: "+919415223344",
    email: "aditya.t@clippin.in",
    stateName: "Uttar Pradesh",
    cityName: "Varanasi",
    upiId: "adityat@oksbi",
    approvedViewsTotal: 95400n,
    lifetimeEarnedPaise: 780000n,
    availablePaise: 75000n,
    handle: "aditya_kashi_reels",
    platform: "INSTAGRAM" as SocialPlatform,
    followers: 3100,
    weeklyViews: 95400,
  },
  {
    id: "usr_meera",
    name: "Meera Subramanian",
    phoneE164: "+919841223399",
    email: "meera.s@clippin.in",
    stateName: "Tamil Nadu",
    cityName: "Coimbatore",
    upiId: "meeras@okaxis",
    approvedViewsTotal: 678000n,
    lifetimeEarnedPaise: 5120000n,
    availablePaise: 380000n,
    handle: "meera_tech_shorts",
    platform: "YOUTUBE" as SocialPlatform,
    followers: 38900,
    weeklyViews: 678000,
  },
  {
    id: "usr_harsh",
    name: "Harshvardhan Jha",
    phoneE164: "+919931002244",
    email: "harsh.j@clippin.in",
    stateName: "Bihar",
    cityName: "Muzaffarpur",
    upiId: "harshjha@paytm",
    approvedViewsTotal: 42500n,
    lifetimeEarnedPaise: 340000n,
    availablePaise: 45000n,
    handle: "harsh_gaming_yt",
    platform: "YOUTUBE" as SocialPlatform,
    followers: 1450,
    weeklyViews: 42500,
  },
  {
    id: "usr_tanvi",
    name: "Tanvi Deshmukh",
    phoneE164: "+919823445566",
    email: "tanvi.d@clippin.in",
    stateName: "Maharashtra",
    cityName: "Nagpur",
    upiId: "tanvid@okhdfcbank",
    approvedViewsTotal: 156000n,
    lifetimeEarnedPaise: 1290000n,
    availablePaise: 150000n,
    handle: "tanvi.lifestyle",
    platform: "INSTAGRAM" as SocialPlatform,
    followers: 9200,
    weeklyViews: 156000,
  },
  {
    id: "usr_kabir",
    name: "Kabir Malhotra",
    phoneE164: "+919810998877",
    email: "kabir.m@clippin.in",
    stateName: "Delhi",
    cityName: "South Delhi",
    upiId: "kabirm@ybl",
    approvedViewsTotal: 8900n,
    lifetimeEarnedPaise: 72000n,
    availablePaise: 18000n,
    handle: "kabir_podclips",
    platform: "X" as SocialPlatform,
    followers: 410,
    weeklyViews: 8900,
  },
  {
    id: "usr_nisha",
    name: "Nisha Gowda",
    phoneE164: "+919900112233",
    email: "nisha.g@clippin.in",
    stateName: "Karnataka",
    cityName: "Hubballi",
    upiId: "nishag@okicici",
    approvedViewsTotal: 268000n,
    lifetimeEarnedPaise: 1950000n,
    availablePaise: 210000n,
    handle: "nisha_ugc_studio",
    platform: "INSTAGRAM" as SocialPlatform,
    followers: 15600,
    weeklyViews: 268000,
  },
];

async function applyStrictCheckConstraints() {
  const statements = [
    `ALTER TABLE "Campaign" DROP CONSTRAINT IF EXISTS chk_campaign_cpm_floor;`,
    `ALTER TABLE "Campaign" ADD CONSTRAINT chk_campaign_cpm_floor CHECK ("cpmPaise" >= 3000);`,
    `ALTER TABLE "Campaign" DROP CONSTRAINT IF EXISTS chk_campaign_budget_floor;`,
    `ALTER TABLE "Campaign" ADD CONSTRAINT chk_campaign_budget_floor CHECK ("budgetPaise" >= 200000);`,
    `ALTER TABLE "Campaign" DROP CONSTRAINT IF EXISTS chk_campaign_cap_half;`,
    `ALTER TABLE "Campaign" ADD CONSTRAINT chk_campaign_cap_half CHECK ("capPaise" <= ("budgetPaise" / 2));`,
    `ALTER TABLE "Submission" DROP CONSTRAINT IF EXISTS chk_submission_bot_score;`,
    `ALTER TABLE "Submission" ADD CONSTRAINT chk_submission_bot_score CHECK ("botScore" >= 0 AND "botScore" <= 100);`,
  ];
  for (const sql of statements) {
    await prisma.$executeRawUnsafe(sql);
  }
}

async function main() {
  console.log("Seeding clippin.in database...");

  // Clear existing data cleanly in dependency order
  await prisma.notification.deleteMany();
  await prisma.activityEvent.deleteMany();
  await prisma.pollVote.deleteMany();
  await prisma.feedLike.deleteMany();
  await prisma.feedReply.deleteMany();
  await prisma.feedPost.deleteMany();
  await prisma.payout.deleteMany();
  await prisma.ledgerEntry.deleteMany();
  await prisma.viewSnapshot.deleteMany();
  await prisma.submission.deleteMany();
  await prisma.campaignMembership.deleteMany();
  await prisma.campaign.deleteMany();
  await prisma.organization.deleteMany();
  await prisma.socialAccount.deleteMany();
  await prisma.user.deleteMany();

  await applyStrictCheckConstraints();

  // 1. Seed 15 Creators + Brand Owner / Admin
  const brandOwner = await prisma.user.create({
    data: {
      id: "usr_brand_seekho",
      name: "Siddharth Rao",
      email: "growth@seekho.in",
      phoneE164: "+919820001122",
      stateName: "Maharashtra",
      cityName: "Mumbai",
      roles: [UserRole.BRAND, UserRole.CREATOR, UserRole.ADMIN],
      approvedViewsTotal: 45000n,
      lifetimeEarnedPaise: 0n,
    },
  });

  const brandOwner2 = await prisma.user.create({
    data: {
      id: "usr_brand_boat",
      name: "Meghna Kapoor",
      email: "creatorops@boat-lifestyle.com",
      phoneE164: "+919811002233",
      stateName: "Delhi",
      cityName: "Gurugram",
      roles: [UserRole.BRAND],
    },
  });

  const creatorAccounts: Array<{
    userId: string;
    socialAccountId: string;
    platform: SocialPlatform;
    handle: string;
    name: string;
    stateName: string;
  }> = [];

  for (const c of CREATOR_SEED) {
    const user = await prisma.user.create({
      data: {
        id: c.id,
        name: c.name,
        email: c.email,
        phoneE164: c.phoneE164,
        stateName: c.stateName,
        cityName: c.cityName,
        upiId: c.upiId,
        roles: c.id === "usr_aarav" ? [UserRole.CREATOR, UserRole.BRAND] : [UserRole.CREATOR],
        approvedViewsTotal: c.approvedViewsTotal,
        lifetimeEarnedPaise: c.lifetimeEarnedPaise,
      },
    });

    const sa = await prisma.socialAccount.create({
      data: {
        userId: user.id,
        platform: c.platform,
        handle: c.handle,
        externalUserId: `ext_${c.id}`,
        followerCount: c.followers,
        analyticsEnabled: true,
        verifiedAt: new Date(Date.now() - 10 * 86400 * 1000),
      },
    });

    // Give Aarav a second verified YouTube account too
    if (c.id === "usr_aarav") {
      await prisma.socialAccount.create({
        data: {
          userId: user.id,
          platform: "YOUTUBE",
          handle: "aaravshorts_in",
          externalUserId: "yt_aarav_99",
          followerCount: 28400,
          analyticsEnabled: true,
          verifiedAt: new Date(Date.now() - 8 * 86400 * 1000),
        },
      });
    }

    creatorAccounts.push({
      userId: user.id,
      socialAccountId: sa.id,
      platform: c.platform,
      handle: c.handle,
      name: c.name,
      stateName: c.stateName,
    });

    // Seed balanced CREATOR_AVAILABLE ledger balance for each creator
    if (c.availablePaise > 0n) {
      const txGroupId = `seed_avail_${user.id}`;
      await prisma.ledgerEntry.createMany({
        data: [
          {
            txGroupId,
            accountType: "BRAND_ESCROW",
            ownerId: "SEED_ESCROW",
            deltaPaise: -c.availablePaise,
            idempotencyKey: `${txGroupId}:0`,
            metadataJson: { source: "seed" },
          },
          {
            txGroupId,
            accountType: "CREATOR_AVAILABLE",
            ownerId: user.id,
            deltaPaise: c.availablePaise,
            idempotencyKey: `${txGroupId}:1`,
            metadataJson: { source: "seed" },
          },
        ],
      });
    }
  }

  // 2. Seed Brand Organizations
  const orgSeekho = await prisma.organization.create({
    data: {
      id: "org_seekho",
      ownerId: brandOwner.id,
      name: "Seekho App",
      category: "Education",
      websiteUrl: "https://seekho.in",
      socialUrl: "https://instagram.com/seekhoapp",
      gstin: "27AABCS1429B1Z5",
      billingName: "Siddharth Rao",
      billingEmail: "finance@seekho.in",
      isVerified: true,
    },
  });

  const orgBoat = await prisma.organization.create({
    data: {
      id: "org_boat",
      ownerId: brandOwner2.id,
      name: "boAt Lifestyle",
      category: "D2C Brands",
      websiteUrl: "https://boat-lifestyle.com",
      socialUrl: "https://instagram.com/boat.nirvana",
      gstin: "07AAACI7890K1Z2",
      billingName: "Meghna Kapoor",
      billingEmail: "ads@boat-lifestyle.com",
      isVerified: true,
    },
  });

  const orgAaravBrand = await prisma.organization.create({
    data: {
      id: "org_aarav_studio",
      ownerId: "usr_aarav",
      name: "Desi Pod Studio",
      category: "Podcasts",
      websiteUrl: "https://desipod.in",
      billingName: "Aarav Sharma",
      billingEmail: "aarav@desipod.in",
      isVerified: false,
    },
  });

  // 3. Seed 6 Realistic Indian Campaigns
  const now = Date.now();
  const daysFromNow = (d: number) => new Date(now + d * 86400 * 1000);
  const daysAgo = (d: number) => new Date(now - d * 86400 * 1000);

  const campaignsData = [
    {
      id: "cmp_seekho_reels",
      orgId: orgSeekho.id,
      title: "Seekho App — Hacks That Save 2 Hours Daily",
      goal: "Turn Seekho podcast & productivity clips into punchy 35s Hinglish Reels.",
      language: "Hinglish",
      category: "Education",
      thumbnailUrl: "/thumbnails/seekho.svg",
      model: PayoutModel.CPM,
      format: ContentFormat.CLIPPING,
      accessMode: AccessMode.OPEN,
      platforms: [SocialPlatform.INSTAGRAM, SocialPlatform.YOUTUBE],
      cpmPaise: 4000n, // ₹40/1K
      minViews: 1000,
      capPaise: 1500000n, // ₹15,000
      budgetPaise: 12000000n, // ₹1,20,000
      spentPaise: 4280000n, // ₹42,800
      platformFeePct: 8,
      botThreshold: 70,
      requirePreApproval: false,
      requireOAuthAnalytics: false,
      isFeatured: true,
      searchCount24h: 1840,
      searchCount7d: 9420,
      searchCount30d: 28100,
      promoCode: "CLIP40",
      trackingUrl: "https://seekho.in/clippin?utm_source=clippin",
      referenceLinksJson: [
        { label: "Raw Podcast Footage Drive", url: "https://drive.google.com/drive/folders/seekho-raw-2026" },
        { label: "Logo Pack & End-Card", url: "https://drive.google.com/drive/folders/seekho-brand-kit" },
      ],
      requirementsJson: {
        checklist: [
          "Hook viewer in first 2.5 seconds with bold Hindi/Hinglish subtitles",
          "Include Seekho app end-card in final 3 seconds",
          "Minimum 1080p vertical 9:16 export without watermarks",
        ],
        mandatoryTags: ["#ad", "#SeekhoApp"],
        prohibitedClaims: ["Guaranteed ₹1 lakh/month income", "Government job guarantee"],
        hookAngles: ["Excel shortcut that saves 2 hours", "3 AI tools Indian students miss"],
      },
      questionsJson: [],
      status: CampaignStatus.LIVE,
      createdAt: daysAgo(2),
      endsAt: daysFromNow(25),
    },
    {
      id: "cmp_boat_gym",
      orgId: orgBoat.id,
      title: "boAt Nirvana — Bass Drops & Gym Reels",
      goal: "Showcase Nirvana ANC headphones in high-energy gym & commute edits.",
      language: "Hinglish",
      category: "D2C Brands",
      thumbnailUrl: "/thumbnails/boat.svg",
      model: PayoutModel.CPM,
      format: ContentFormat.CLIPPING,
      accessMode: AccessMode.APPLICATION,
      platforms: [SocialPlatform.INSTAGRAM, SocialPlatform.YOUTUBE],
      cpmPaise: 5500n, // ₹55/1K
      minViews: 1500,
      capPaise: 2500000n, // ₹25,000
      budgetPaise: 25000000n, // ₹2,50,000
      spentPaise: 8750000n, // ₹87,500
      platformFeePct: 8,
      botThreshold: 70,
      requirePreApproval: false,
      requireOAuthAnalytics: true,
      isFeatured: true,
      searchCount24h: 2150,
      searchCount7d: 11200,
      searchCount30d: 34900,
      promoCode: "BOATCLIP",
      trackingUrl: "https://boat-lifestyle.com/nirvana?ref=clippin",
      referenceLinksJson: [
        { label: "4K Product B-Roll Pack", url: "https://drive.google.com/drive/folders/boat-broll" },
        { label: "Trending Audio Stems", url: "https://drive.google.com/drive/folders/boat-audio" },
      ],
      requirementsJson: {
        checklist: [
          "Sync beat drop at 0:03 with headphone reveal",
          "Show ANC mode toggle or gym focus transition",
          "Disclose #ad in first 2 lines of caption",
        ],
        mandatoryTags: ["#ad", "#boAtNirvana"],
        prohibitedClaims: ["Waterproof for swimming", "100% noise elimination"],
        hookAngles: ["POV: You turn on ANC in Mumbai local", "Gym PR hits different with Nirvana"],
      },
      questionsJson: [
        "Share 1 link to your best gym or tech Reel.",
        "Which city/language is your primary audience?",
      ],
      status: CampaignStatus.LIVE,
      createdAt: daysAgo(4),
      endsAt: daysFromNow(19),
    },
    {
      id: "cmp_zerodha_varsity",
      orgId: orgSeekho.id,
      title: "Zerodha Varsity — 60s Finance Simplified Shorts",
      goal: "Explain SIP compounding, tax saving, and index funds in crisp visual Shorts.",
      language: "English",
      category: "Finance",
      thumbnailUrl: "/thumbnails/zerodha.svg",
      model: PayoutModel.CPM,
      format: ContentFormat.UGC,
      accessMode: AccessMode.APPLICATION,
      platforms: [SocialPlatform.YOUTUBE, SocialPlatform.INSTAGRAM],
      cpmPaise: 6000n, // ₹60/1K
      minViews: 2000,
      capPaise: 2000000n, // ₹20,000
      budgetPaise: 18000000n, // ₹1,80,000
      spentPaise: 5400000n, // ₹54,000
      platformFeePct: 8,
      botThreshold: 65,
      requirePreApproval: true,
      requireOAuthAnalytics: true,
      isFeatured: true,
      searchCount24h: 1490,
      searchCount7d: 8900,
      searchCount30d: 21400,
      promoCode: "VARSITY60",
      referenceLinksJson: [
        { label: "Varsity Module Scripts", url: "https://zerodha.com/varsity/" },
      ],
      requirementsJson: {
        checklist: [
          "Include SEBI educational disclaimer text on screen",
          "Cite exact Varsity module in pinned comment",
          "Clean motion graphics or whiteboard explainer",
        ],
        mandatoryTags: ["#ad", "#ZerodhaVarsity"],
        prohibitedClaims: ["Guaranteed stock returns", "Buy/Sell stock tips"],
        hookAngles: ["Why ₹5,000 SIP beats ₹15,000 late", "The hidden expense ratio trap"],
      },
      questionsJson: ["Have you posted finance or educational Shorts before?"],
      status: CampaignStatus.LIVE,
      createdAt: daysAgo(6),
      endsAt: daysFromNow(28),
    },
    {
      id: "cmp_kukufm_pool",
      orgId: orgAaravBrand.id,
      title: "Kuku FM — Thriller Audio Story Hook Pool",
      goal: "Clip dramatic 40s cliffhanger moments from Hindi audio thrillers.",
      language: "Hindi",
      category: "Podcasts",
      thumbnailUrl: "/thumbnails/kukufm.svg",
      model: PayoutModel.POOL,
      format: ContentFormat.CLIPPING,
      accessMode: AccessMode.OPEN,
      platforms: [SocialPlatform.INSTAGRAM, SocialPlatform.YOUTUBE, SocialPlatform.X],
      cpmPaise: 3500n, // ₹35/1K
      minViews: 1000,
      capPaise: 800000n, // ₹8,000
      budgetPaise: 5000000n, // ₹50,000
      spentPaise: 2650000n, // ₹26,500
      platformFeePct: 10,
      botThreshold: 70,
      requirePreApproval: false,
      requireOAuthAnalytics: false,
      isFeatured: false,
      searchCount24h: 980,
      searchCount7d: 5400,
      searchCount30d: 14200,
      referenceLinksJson: [
        { label: "Top 10 Thriller Audio Stems", url: "https://drive.google.com/drive/folders/kukufm-stems" },
      ],
      requirementsJson: {
        checklist: [
          "Add animated Hindi captions + suspense B-roll",
          "Stop on cliffhanger with 'Listen full story on Kuku FM'",
        ],
        mandatoryTags: ["#ad", "#KukuFM"],
        prohibitedClaims: ["Free lifetime subscription"],
        hookAngles: ["Raat 2 baje station par jo hua..."],
      },
      questionsJson: [],
      status: CampaignStatus.LIVE,
      createdAt: daysAgo(1),
      endsAt: daysFromNow(14),
    },
    {
      id: "cmp_bgmi_clutch",
      orgId: orgBoat.id,
      title: "KRAFTON BGMI — 1v4 Clutch & Lobby Moments",
      goal: "High-retention gaming edits showcasing BGMI Update 3.6 clutches.",
      language: "Hinglish",
      category: "Gaming",
      thumbnailUrl: "/thumbnails/bgmi.svg",
      model: PayoutModel.CPM,
      format: ContentFormat.CLIPPING,
      accessMode: AccessMode.OPEN,
      platforms: [SocialPlatform.YOUTUBE, SocialPlatform.INSTAGRAM],
      cpmPaise: 3000n, // ₹30/1K floor
      minViews: 1000,
      capPaise: 1000000n, // ₹10,000
      budgetPaise: 8000000n, // ₹80,000
      spentPaise: 1920000n, // ₹19,200
      platformFeePct: 8,
      botThreshold: 75,
      requirePreApproval: false,
      requireOAuthAnalytics: false,
      isFeatured: false,
      searchCount24h: 1620,
      searchCount7d: 7100,
      searchCount30d: 18500,
      referenceLinksJson: [
        { label: "Streamer VODs & Sound SFX", url: "https://drive.google.com/drive/folders/bgmi-vods" },
      ],
      requirementsJson: {
        checklist: [
          "60fps vertical crop with kill-feed visible",
          "Zero copyrighted background music",
        ],
        mandatoryTags: ["#ad", "#BGMI"],
        prohibitedClaims: ["Free UC generator", "Aimbot / config hacks"],
        hookAngles: ["1HP 1v4 Pochinki clutch"],
      },
      questionsJson: [],
      status: CampaignStatus.LIVE,
      createdAt: daysAgo(3),
      endsAt: daysFromNow(21),
    },
    {
      id: "cmp_minimalist_ugc",
      orgId: orgSeekho.id,
      title: "Minimalist Lab — Science-Backed Skincare UGC",
      goal: "Creator testimonials breaking down Niacinamide & Vitamin C routines.",
      language: "English",
      category: "Lifestyle",
      thumbnailUrl: "/thumbnails/minimalist.svg",
      model: PayoutModel.PER_POST,
      format: ContentFormat.UGC,
      accessMode: AccessMode.PRIVATE,
      platforms: [SocialPlatform.INSTAGRAM],
      cpmPaise: 4500n,
      minViews: 1000,
      capPaise: 1200000n,
      budgetPaise: 10000000n,
      spentPaise: 1800000n,
      platformFeePct: 8,
      botThreshold: 70,
      requirePreApproval: true,
      requireOAuthAnalytics: false,
      isFeatured: false,
      inviteToken: "min-vip-2026",
      searchCount24h: 410,
      searchCount7d: 1900,
      searchCount30d: 4800,
      referenceLinksJson: [
        { label: "Ingredient Fact Sheet", url: "https://beminimalist.co/pages/science" },
      ],
      requirementsJson: {
        checklist: [
          "Natural daylight bathroom/desk setup",
          "State exact % active ingredient on screen",
        ],
        mandatoryTags: ["#collab", "#MinimalistSkincare"],
        prohibitedClaims: ["Cures cystic acne overnight"],
        hookAngles: ["Why 10% Niacinamide isn't always better"],
      },
      questionsJson: [],
      status: CampaignStatus.LIVE,
      createdAt: daysAgo(5),
      endsAt: daysFromNow(30),
    },
  ];

  for (const camp of campaignsData) {
    await prisma.campaign.create({ data: camp });
    // Seed campaign escrow ledger
    const unspent = camp.budgetPaise - camp.spentPaise;
    const txId = `seed_camp_${camp.id}`;
    await prisma.ledgerEntry.createMany({
      data: [
        {
          txGroupId: txId,
          accountType: "WITHDRAWAL_CLEARING",
          ownerId: "RAZORPAY_INFLOW",
          deltaPaise: -unspent,
          idempotencyKey: `${txId}:0`,
        },
        {
          txGroupId: txId,
          accountType: "BRAND_ESCROW",
          ownerId: camp.id,
          deltaPaise: unspent,
          idempotencyKey: `${txId}:1`,
        },
      ],
    });
  }

  // 4. Seed Memberships (including pending applications for /brand/applications)
  await prisma.campaignMembership.createMany({
    data: [
      {
        campaignId: "cmp_seekho_reels",
        userId: "usr_aarav",
        socialAccountId: creatorAccounts[0].socialAccountId,
        status: MembershipStatus.ACCEPTED,
        reviewedAt: daysAgo(2),
      },
      {
        campaignId: "cmp_boat_gym",
        userId: "usr_aarav",
        socialAccountId: creatorAccounts[0].socialAccountId,
        pitchText: "I make 60fps gym & tech edits with 4.2% avg engagement in Mumbai.",
        status: MembershipStatus.ACCEPTED,
        reviewedAt: daysAgo(3),
      },
      {
        campaignId: "cmp_boat_gym",
        userId: "usr_rohan",
        socialAccountId: creatorAccounts[2].socialAccountId,
        pitchText: "Edited 18 tech & audio Reels last month, avg 85K views per Reel.",
        status: MembershipStatus.PENDING,
      },
      {
        campaignId: "cmp_zerodha_varsity",
        userId: "usr_vikram",
        socialAccountId: creatorAccounts[7].socialAccountId,
        pitchText: "CA finalist making clean Hindi/English finance explainers.",
        status: MembershipStatus.PENDING,
      },
      {
        campaignId: "cmp_zerodha_varsity",
        userId: "usr_priya",
        socialAccountId: creatorAccounts[1].socialAccountId,
        pitchText: "61K YT Shorts subscribers in tech & personal finance niche.",
        status: MembershipStatus.ACCEPTED,
        reviewedAt: daysAgo(4),
      },
      {
        campaignId: "cmp_kukufm_pool",
        userId: "usr_ananya",
        socialAccountId: creatorAccounts[4].socialAccountId,
        status: MembershipStatus.ACCEPTED,
        reviewedAt: daysAgo(1),
      },
    ],
  });

  // 5. Seed 10 Submissions with 7-day ViewSnapshot curves & Bot Scores
  const submissionSpecs = [
    {
      id: "sub_1",
      campaignId: "cmp_seekho_reels",
      creatorIdx: 0, // Aarav
      canonicalPostId: "IG:C9Seekho01",
      postUrl: "https://www.instagram.com/reel/C9Seekho01/",
      status: SubmissionStatus.APPROVED,
      viewsSeries: [18200, 54000, 118000, 210000, 315000, 382000, 412000],
      likes: 24800,
      comments: 610,
      shares: 4200,
      saves: 9100,
      earnedPaise: 1500000n, // hit cap ₹15,000
      likesHidden: false,
      avgWatchTimeSec: 18.4,
      skipRatePct: 24,
      feedTrafficPct: 86,
      indiaAudiencePct: 94,
    },
    {
      id: "sub_2",
      campaignId: "cmp_boat_gym",
      creatorIdx: 1, // Priya
      canonicalPostId: "YT:BoatShorts02",
      postUrl: "https://youtube.com/shorts/BoatShorts02",
      status: SubmissionStatus.APPROVED,
      viewsSeries: [12400, 41200, 88500, 142000, 189000, 226000, 248000],
      likes: 16200,
      comments: 420,
      shares: 1900,
      saves: 3100,
      earnedPaise: 1364000n,
      likesHidden: false,
      engagedViews: 198000,
      stayedToWatchPct: 71,
      feedTrafficPct: 89,
      indiaAudiencePct: 92,
    },
    {
      id: "sub_3",
      campaignId: "cmp_seekho_reels",
      creatorIdx: 2, // Rohan (Pending review - suspicious bot spike!)
      canonicalPostId: "IG:C9BotSpike03",
      postUrl: "https://www.instagram.com/reel/C9BotSpike03/",
      status: SubmissionStatus.FLAGGED_FRAUD,
      viewsSeries: [2100, 4800, 7400, 8900, 62400, 63100, 63400],
      likes: 140,
      comments: 18,
      shares: 0,
      saves: 0,
      earnedPaise: 0n,
      likesHidden: false,
      oddHourSharePct: 82,
      spamCommentPct: 55,
      avgWatchTimeSec: 1.9,
      skipRatePct: 84,
      accountsReached: 14000,
      indiaAudiencePct: 38,
    },
    {
      id: "sub_4",
      campaignId: "cmp_zerodha_varsity",
      creatorIdx: 3, // Karthik
      canonicalPostId: "YT:VarsitySip04",
      postUrl: "https://youtube.com/shorts/VarsitySip04",
      status: SubmissionStatus.APPROVED,
      viewsSeries: [24000, 68000, 129000, 198000, 265000, 310000, 338000],
      likes: 28900,
      comments: 940,
      shares: 5400,
      saves: 12100,
      earnedPaise: 2000000n, // hit cap ₹20,000
      likesHidden: false,
      engagedViews: 284000,
      stayedToWatchPct: 78,
      feedTrafficPct: 91,
      indiaAudiencePct: 96,
    },
    {
      id: "sub_5",
      campaignId: "cmp_kukufm_pool",
      creatorIdx: 4, // Ananya (Pending Review - clean organic)
      canonicalPostId: "IG:C9KukuHook05",
      postUrl: "https://www.instagram.com/reel/C9KukuHook05/",
      status: SubmissionStatus.PENDING_REVIEW,
      viewsSeries: [4500, 12800, 24100, 39600, 52400, 64200, 71800],
      likes: 4920,
      comments: 148,
      shares: 610,
      saves: 1450,
      earnedPaise: 251300n,
      likesHidden: false,
      avgWatchTimeSec: 16.2,
      skipRatePct: 29,
      indiaAudiencePct: 95,
    },
    {
      id: "sub_6",
      campaignId: "cmp_bgmi_clutch",
      creatorIdx: 5, // Aman (Pending Review - borderline spike)
      canonicalPostId: "YT:BgmiClutch06",
      postUrl: "https://youtube.com/shorts/BgmiClutch06",
      status: SubmissionStatus.PENDING_REVIEW,
      viewsSeries: [3200, 9100, 18400, 24200, 49800, 56200, 59100],
      likes: 880,
      comments: 42,
      shares: 0,
      saves: 0,
      earnedPaise: 177300n,
      likesHidden: false,
      engagedViews: 19000,
      stayedToWatchPct: 28,
      feedTrafficPct: 42,
      indiaAudiencePct: 88,
    },
    {
      id: "sub_7",
      campaignId: "cmp_boat_gym",
      creatorIdx: 6, // Sneha
      canonicalPostId: "IG:C9BoatGym07",
      postUrl: "https://www.instagram.com/reel/C9BoatGym07/",
      status: SubmissionStatus.APPROVED,
      viewsSeries: [9800, 27400, 54000, 89200, 124000, 152000, 174000],
      likes: 11800,
      comments: 310,
      shares: 1420,
      saves: 2890,
      earnedPaise: 957000n,
      likesHidden: false,
      avgWatchTimeSec: 14.7,
      skipRatePct: 31,
      indiaAudiencePct: 93,
    },
    {
      id: "sub_8",
      campaignId: "cmp_seekho_reels",
      creatorIdx: 8, // Divya (Pending review)
      canonicalPostId: "IG:C9SeekhoDiv08",
      postUrl: "https://www.instagram.com/reel/C9SeekhoDiv08/",
      status: SubmissionStatus.PENDING_REVIEW,
      viewsSeries: [3100, 8400, 16200, 28900, 41200, 49500, 54800],
      likes: 3420,
      comments: 95,
      shares: 480,
      saves: 910,
      earnedPaise: 219200n,
      likesHidden: false,
      avgWatchTimeSec: 15.1,
      skipRatePct: 27,
      indiaAudiencePct: 91,
    },
    {
      id: "sub_9",
      campaignId: "cmp_bgmi_clutch",
      creatorIdx: 11, // Harsh
      canonicalPostId: "YT:BgmiHarsh09",
      postUrl: "https://youtube.com/shorts/BgmiHarsh09",
      status: SubmissionStatus.REJECTED,
      viewsSeries: [800, 2100, 3400, 4200, 4800, 5100, 5300],
      likes: 210,
      comments: 14,
      shares: 12,
      saves: 8,
      earnedPaise: 0n,
      likesHidden: false,
      rejectionCode: "MISSING_DISCLOSURE" as const,
      rejectionNote: "Caption did not include mandatory #ad or #BGMI tag.",
    },
    {
      id: "sub_10",
      campaignId: "cmp_kukufm_pool",
      creatorIdx: 10, // Meera
      canonicalPostId: "YT:KukuMeera10",
      postUrl: "https://youtube.com/shorts/KukuMeera10",
      status: SubmissionStatus.APPROVED,
      viewsSeries: [6400, 19200, 38500, 64000, 92000, 114000, 128000],
      likes: 8900,
      comments: 230,
      shares: 1120,
      saves: 2450,
      earnedPaise: 448000n,
      likesHidden: false,
      engagedViews: 102000,
      stayedToWatchPct: 68,
      feedTrafficPct: 84,
      indiaAudiencePct: 95,
    },
  ];

  for (const spec of submissionSpecs) {
    const creator = creatorAccounts[spec.creatorIdx];
    const finalViews = spec.viewsSeries[spec.viewsSeries.length - 1];
    const prevViews = spec.viewsSeries[spec.viewsSeries.length - 2];
    const deltaViews24h = finalViews - prevViews;

    const evalRes = evaluateBotScore({
      views: finalViews,
      likes: spec.likes,
      comments: spec.comments,
      shares: spec.shares,
      saves: spec.saves,
      likesHidden: spec.likesHidden,
      prevViews,
      deltaViews24h,
      deltaLikes24h: Math.round(spec.likes * 0.08),
      creatorMedianViews: 35000,
      creatorAvgLikeRatio: 0.055,
      oddHourSharePct: spec.oddHourSharePct,
      spamCommentPct: spec.spamCommentPct ?? null,
      accountsReached: spec.accountsReached ?? Math.round(finalViews * 0.85),
      avgWatchTimeSec: spec.avgWatchTimeSec ?? null,
      skipRatePct: spec.skipRatePct ?? null,
      engagedViews: spec.engagedViews ?? null,
      stayedToWatchPct: spec.stayedToWatchPct ?? null,
      feedTrafficPct: spec.feedTrafficPct ?? null,
      indiaAudiencePct: spec.indiaAudiencePct ?? 92,
      sharedDeviceOrIpAccounts: spec.id === "sub_3" ? 2 : 1,
    });

    const sub = await prisma.submission.create({
      data: {
        id: spec.id,
        campaignId: spec.campaignId,
        userId: creator.userId,
        socialAccountId: creator.socialAccountId,
        platform: creator.platform,
        postUrl: spec.postUrl,
        canonicalPostId: spec.canonicalPostId,
        postedAt: daysAgo(7),
        latestViews: finalViews,
        latestLikes: spec.likes,
        latestComments: spec.comments,
        botScore: evalRes.score,
        fraudSignalsJson: evalRes.signals,
        earnedPaise: spec.earnedPaise,
        settledPaise: spec.status === SubmissionStatus.APPROVED ? spec.earnedPaise : 0n,
        approvedAt: spec.status === SubmissionStatus.APPROVED ? daysAgo(6) : null,
        status: spec.status,
        rejectionCode: spec.rejectionCode ?? null,
        rejectionNote: spec.rejectionNote ?? null,
      },
    });

    for (let d = 0; d < spec.viewsSeries.length; d++) {
      const dateObj = new Date(now - (spec.viewsSeries.length - 1 - d) * 86400 * 1000);
      const istDate = getIstDateString(dateObj);
      const ratio = spec.viewsSeries[d] / Math.max(1, finalViews);
      await prisma.viewSnapshot.create({
        data: {
          submissionId: sub.id,
          istDate,
          views: spec.viewsSeries[d],
          likes: Math.round(spec.likes * ratio),
          comments: Math.round(spec.comments * ratio),
          shares: Math.round(spec.shares * ratio),
          saves: Math.round(spec.saves * ratio),
          accountsReached: spec.accountsReached ? Math.round(spec.accountsReached * ratio) : null,
          avgWatchTimeSec: spec.avgWatchTimeSec ?? null,
          skipRatePct: spec.skipRatePct ?? null,
          engagedViews: spec.engagedViews ? Math.round(spec.engagedViews * ratio) : null,
          stayedToWatchPct: spec.stayedToWatchPct ?? null,
          feedTrafficPct: spec.feedTrafficPct ?? null,
          spamCommentPct: spec.spamCommentPct ?? null,
          audienceGeoJson: spec.indiaAudiencePct
            ? { IN: spec.indiaAudiencePct, OTHER: 100 - spec.indiaAudiencePct }
            : undefined,
        },
      });
    }
  }

  // 6. Seed Completed & Arriving Payouts for Aarav
  await prisma.payout.createMany({
    data: [
      {
        userId: "usr_aarav",
        upiId: "aarav@okicici",
        grossPaise: 550000n,
        feePaise: 27500n,
        netPaise: 522500n,
        razorpayxPayoutId: "rpx_seed_001",
        status: PayoutStatus.COMPLETED,
        createdAt: daysAgo(5),
      },
      {
        userId: "usr_aarav",
        upiId: "aarav@okicici",
        grossPaise: 1200000n,
        feePaise: 60000n,
        netPaise: 1140000n,
        razorpayxPayoutId: "rpx_seed_002",
        status: PayoutStatus.COMPLETED,
        createdAt: daysAgo(12),
      },
    ],
  });

  // 7. Seed 20 ActivityEvent rows (Zero PII!)
  const activitySeeds = [
    { eventType: "UPI_WITHDRAWAL", publicLabel: "Aarav withdrew ₹5,500 to UPI", stateName: "Maharashtra", amountPaise: 550000n, minsAgo: 2 },
    { eventType: "CAMPAIGN_LAUNCHED", publicLabel: "New campaign launched: Seekho Reels · ₹40/1K", stateName: "Maharashtra", amountPaise: 4000n, campaignId: "cmp_seekho_reels", minsAgo: 6 },
    { eventType: "CLIP_APPROVED", publicLabel: "Priya's clip approved · ₹1,200 earned", stateName: "Karnataka", amountPaise: 120000n, campaignId: "cmp_boat_gym", minsAgo: 11 },
    { eventType: "UPI_WITHDRAWAL", publicLabel: "Karthik withdrew ₹18,000 to UPI", stateName: "Tamil Nadu", amountPaise: 1800000n, minsAgo: 17 },
    { eventType: "CLIP_APPROVED", publicLabel: "Sneha's clip approved · ₹9,570 earned", stateName: "Maharashtra", amountPaise: 957000n, campaignId: "cmp_boat_gym", minsAgo: 24 },
    { eventType: "UPI_WITHDRAWAL", publicLabel: "Ananya withdrew ₹2,400 to UPI", stateName: "Uttar Pradesh", amountPaise: 240000n, minsAgo: 31 },
    { eventType: "CAMPAIGN_LAUNCHED", publicLabel: "New campaign launched: Kuku FM Pool · ₹50K", stateName: "Delhi", amountPaise: 5000000n, campaignId: "cmp_kukufm_pool", minsAgo: 44 },
    { eventType: "CLIP_APPROVED", publicLabel: "Meera's clip approved · ₹4,480 earned", stateName: "Tamil Nadu", amountPaise: 448000n, campaignId: "cmp_kukufm_pool", minsAgo: 52 },
    { eventType: "UPI_WITHDRAWAL", publicLabel: "Aman withdrew ₹1,850 to UPI", stateName: "Bihar", amountPaise: 185000n, minsAgo: 67 },
    { eventType: "UPI_WITHDRAWAL", publicLabel: "Rohan withdrew ₹7,200 to UPI", stateName: "Delhi", amountPaise: 720000n, minsAgo: 85 },
    { eventType: "CLIP_APPROVED", publicLabel: "Divya's clip approved · ₹2,192 earned", stateName: "Karnataka", amountPaise: 219200n, campaignId: "cmp_seekho_reels", minsAgo: 98 },
    { eventType: "CAMPAIGN_LAUNCHED", publicLabel: "New campaign launched: boAt Nirvana · ₹55/1K", stateName: "Delhi", amountPaise: 5500n, campaignId: "cmp_boat_gym", minsAgo: 120 },
    { eventType: "UPI_WITHDRAWAL", publicLabel: "Sneha withdrew ₹9,400 to UPI", stateName: "Maharashtra", amountPaise: 940000n, minsAgo: 145 },
    { eventType: "CLIP_APPROVED", publicLabel: "Vikram's clip approved · ₹3,600 earned", stateName: "Delhi", amountPaise: 360000n, campaignId: "cmp_zerodha_varsity", minsAgo: 170 },
    { eventType: "UPI_WITHDRAWAL", publicLabel: "Nisha withdrew ₹3,100 to UPI", stateName: "Karnataka", amountPaise: 310000n, minsAgo: 195 },
    { eventType: "CLIP_APPROVED", publicLabel: "Tanvi's clip approved · ₹1,500 earned", stateName: "Maharashtra", amountPaise: 150000n, campaignId: "cmp_minimalist_ugc", minsAgo: 220 },
    { eventType: "UPI_WITHDRAWAL", publicLabel: "Aditya withdrew ₹950 to UPI", stateName: "Uttar Pradesh", amountPaise: 95000n, minsAgo: 260 },
    { eventType: "CAMPAIGN_LAUNCHED", publicLabel: "New campaign launched: BGMI Clutch · ₹30/1K", stateName: "Karnataka", amountPaise: 3000n, campaignId: "cmp_bgmi_clutch", minsAgo: 310 },
    { eventType: "UPI_WITHDRAWAL", publicLabel: "Priya withdrew ₹11,500 to UPI", stateName: "Karnataka", amountPaise: 1150000n, minsAgo: 360 },
    { eventType: "CLIP_APPROVED", publicLabel: "Aarav's clip approved · ₹15,000 cap hit", stateName: "Maharashtra", amountPaise: 1500000n, campaignId: "cmp_seekho_reels", minsAgo: 420 },
  ];

  for (const ev of activitySeeds) {
    await prisma.activityEvent.create({
      data: {
        eventType: ev.eventType,
        publicLabel: ev.publicLabel,
        stateName: ev.stateName,
        amountPaise: ev.amountPaise,
        campaignId: ev.campaignId ?? null,
        createdAt: new Date(now - ev.minsAgo * 60 * 1000),
      },
    });
  }

  // 8. Seed 5 Community Feed Posts (including 2 polls + threaded replies)
  const poll1 = await prisma.feedPost.create({
    data: {
      authorId: "usr_aarav",
      postType: "POLL",
      body: "Which Hinglish hook format is giving you the highest 3-second hold rate on Seekho Reels this week?",
      pollOptionsJson: [
        { id: "opt_1", label: "Bold yellow Devanagari+English captions + fast zoom" },
        { id: "opt_2", label: "\"99% log yeh galti karte hain\" POV opener" },
        { id: "opt_3", label: "Split-screen gameplay / satisfying B-roll underneath" },
      ],
      likesCount: 42,
      createdAt: new Date(now - 90 * 60 * 1000),
    },
  });

  await prisma.pollVote.createMany({
    data: [
      { postId: poll1.id, userId: "usr_priya", optionId: "opt_2" },
      { postId: poll1.id, userId: "usr_rohan", optionId: "opt_2" },
      { postId: poll1.id, userId: "usr_karthik", optionId: "opt_1" },
      { postId: poll1.id, userId: "usr_ananya", optionId: "opt_2" },
      { postId: poll1.id, userId: "usr_sneha", optionId: "opt_1" },
      { postId: poll1.id, userId: "usr_aman", optionId: "opt_3" },
    ],
  });

  await prisma.feedReply.createMany({
    data: [
      {
        postId: poll1.id,
        authorId: "usr_priya",
        body: "Option 2 gave me 74% stayed-to-watch on Shorts yesterday. Keep captions above the bottom 25% safe zone!",
      },
      {
        postId: poll1.id,
        authorId: "usr_karthik",
        body: "For Tamil & Hinglish both, 2-word punchy subtitles in Plus Jakarta ExtraBold beat karaoke subtitles.",
      },
    ],
  });

  const post2 = await prisma.feedPost.create({
    data: {
      authorId: "usr_karthik",
      postType: "TEXT",
      body: "Just crossed 10M approved views and unlocked Thalaiva tier (0% UPI withdrawal fee)! Tip for new clippers: submit within 20 mins of posting on CPM campaigns and always put #ad in the first 2 lines so reviewers approve in 1 click.",
      likesCount: 89,
      createdAt: new Date(now - 3 * 3600 * 1000),
    },
  });

  await prisma.feedReply.create({
    data: {
      postId: post2.id,
      authorId: "usr_aman",
      body: "Congrats Anna! Started from Patna 3 weeks ago with 400 followers and just withdrew my first ₹1,850.",
    },
  });

  const poll2 = await prisma.feedPost.create({
    data: {
      authorId: "usr_sneha",
      postType: "POLL",
      body: "Where are you getting higher RPMs right now — Instagram Reels or YouTube Shorts?",
      pollOptionsJson: [
        { id: "p2_1", label: "Instagram Reels (faster viral velocity)" },
        { id: "p2_2", label: "YouTube Shorts (steady 7-day search tail)" },
        { id: "p2_3", label: "Posting same edit natively to both" },
      ],
      likesCount: 31,
      createdAt: new Date(now - 6 * 3600 * 1000),
    },
  });

  await prisma.pollVote.createMany({
    data: [
      { postId: poll2.id, userId: "usr_aarav", optionId: "p2_3" },
      { postId: poll2.id, userId: "usr_divya", optionId: "p2_1" },
      { postId: poll2.id, userId: "usr_meera", optionId: "p2_2" },
      { postId: poll2.id, userId: "usr_vikram", optionId: "p2_3" },
    ],
  });

  await prisma.feedPost.create({
    data: {
      authorId: "usr_priya",
      postType: "TEXT",
      body: "Zerodha Varsity's ₹60/1K campaign has plenty of budget left (70% remaining). Connecting YouTube OAuth took 10 seconds and auto-listed my last 2h Shorts!",
      likesCount: 27,
      createdAt: new Date(now - 10 * 3600 * 1000),
    },
  });

  await prisma.feedPost.create({
    data: {
      authorId: "usr_ananya",
      postType: "TEXT",
      body: "Reminder: never crop out the speaker's eyes on podcast clips, and avoid copyright background tracks on BGMI edits — lost a slot earlier this week to audio mute.",
      likesCount: 19,
      createdAt: new Date(now - 18 * 3600 * 1000),
    },
  });

  // 9. Notifications for Aarav & Seekho Brand
  await prisma.notification.createMany({
    data: [
      {
        userId: "usr_aarav",
        title: "Clip approved & settled",
        body: "Your Seekho Reel hit the ₹15,000 clip cap! Balance moved to Available.",
        linkUrl: "/wallet",
      },
      {
        userId: "usr_aarav",
        title: "Accepted into boAt Nirvana",
        body: "boAt Lifestyle accepted your creator application. Brief & B-roll unlocked.",
        linkUrl: "/campaigns/cmp_boat_gym",
      },
    ],
  });

  // 10. Seed Redis Sorted Sets for fast leaderboard queries if Redis is up
  try {
    const redisUrl = process.env.REDIS_URL || "redis://localhost:6379";
    const redis = new Redis(redisUrl, { maxRetriesPerRequest: 1, lazyConnect: true });
    await redis.connect();
    const weekKey = `lb:views:${getCurrentIsoWeekKey()}`;
    await redis.del(weekKey, "lb:rupees:all");
    for (const c of CREATOR_SEED) {
      await redis.zadd(weekKey, c.weeklyViews, c.id);
      await redis.zadd("lb:rupees:all", Math.round(Number(c.lifetimeEarnedPaise) / 100), c.id);
    }
    await redis.quit();
    console.log("Seeded Redis leaderboards:", weekKey);
  } catch (err) {
    console.log("Redis not reachable during seed (DB fallback ready):", (err as Error).message);
  }

  console.log("Seed completed successfully!");
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
