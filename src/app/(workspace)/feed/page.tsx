"use client";

import React, { useState } from "react";
import Link from "next/link";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import {
  BarChart3,
  Heart,
  MessageSquare,
  Plus,
  Send,
  Sparkles,
  Trash2,
} from "lucide-react";
import { formatINRFromPaise, formatRelativeTime, getCreatorLevel } from "@/lib/format";
import { PlatformPill, VerifiedBadge } from "@/components/brand-mark";
import { useAppUI } from "@/components/providers";
import { WorkspaceShell } from "@/components/workspace-shell";

interface FeedPostItem {
  id: string;
  postType: "TEXT" | "POLL";
  body: string;
  pollOptionsJson?: Array<{ id: string; label: string }>;
  likesCount: number;
  createdAt: string;
  author: {
    id: string;
    name: string;
    stateName: string | null;
    approvedViewsTotal: number;
  };
  votes: Array<{ optionId: string; userId: string }>;
  replies: Array<{
    id: string;
    body: string;
    createdAt: string;
    author: { id: string; name: string; approvedViewsTotal: number };
  }>;
}

interface FeedCampaignCard {
  id: string;
  title: string;
  cpmPaise: number;
  capPaise: number;
  budgetPaise: number;
  spentPaise: number;
  platforms: string[];
  org: { name: string; isVerified: boolean };
}

function getIstGreeting(): string {
  const hr = Number(
    new Intl.DateTimeFormat("en-US", {
      timeZone: "Asia/Kolkata",
      hour: "numeric",
      hour12: false,
    }).format(new Date())
  );
  if (hr < 12) return "Good morning";
  if (hr < 17) return "Good afternoon";
  return "Good evening";
}

export default function FeedPage() {
  const queryClient = useQueryClient();
  const { openAuthModal, pushToast } = useAppUI();

  const { data: me } = useQuery<{ user: { id: string; name: string } | null }>({
    queryKey: ["me"],
    queryFn: async () => {
      const res = await fetch("/api/auth/me");
      if (!res.ok) return { user: null };
      return res.json();
    },
  });

  const { data, isLoading, isError, refetch } = useQuery<{
    posts: FeedPostItem[];
    featuredCampaigns: FeedCampaignCard[];
    unclippedCampaignsCount: number;
    currentUserId: string | null;
  }>({
    queryKey: ["feed"],
    queryFn: async () => {
      const res = await fetch("/api/feed");
      if (!res.ok) throw new Error("Failed to load feed");
      return res.json();
    },
  });

  const [body, setBody] = useState("");
  const [isPoll, setIsPoll] = useState(false);
  const [pollOptions, setPollOptions] = useState(["", ""]);
  const [posting, setPosting] = useState(false);
  const [openReplies, setOpenReplies] = useState<Record<string, boolean>>({});
  const [replyText, setReplyText] = useState<Record<string, string>>({});

  async function handlePublish(e: React.FormEvent) {
    e.preventDefault();
    if (!me?.user) {
      openAuthModal("/feed");
      return;
    }
    setPosting(true);
    try {
      const cleanOpts = pollOptions.map((o) => o.trim()).filter(Boolean);
      const res = await fetch("/api/feed", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          postType: isPoll ? "POLL" : "TEXT",
          body,
          ...(isPoll ? { pollOptions: cleanOpts } : {}),
        }),
      });
      const resData = await res.json();
      if (!res.ok) {
        pushToast(resData.error || "Could not publish post", "error");
      } else {
        setBody("");
        setIsPoll(false);
        setPollOptions(["", ""]);
        pushToast("Published to community feed!", "success");
        await queryClient.invalidateQueries({ queryKey: ["feed"] });
      }
    } finally {
      setPosting(false);
    }
  }

  async function handleInteract(
    postId: string,
    payload: { action: "LIKE" | "VOTE" | "REPLY"; optionId?: string; body?: string }
  ) {
    if (!me?.user) {
      openAuthModal("/feed");
      return;
    }
    const res = await fetch(`/api/feed/${postId}/interact`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });
    const resData = await res.json();
    if (!res.ok) {
      pushToast(resData.error || "Action failed", "error");
      return;
    }
    if (payload.action === "REPLY") {
      setReplyText((prev) => ({ ...prev, [postId]: "" }));
    }
    await queryClient.invalidateQueries({ queryKey: ["feed"] });
  }

  const posts = data?.posts ?? [];
  const featured = data?.featuredCampaigns ?? [];
  const currentUserId = data?.currentUserId ?? me?.user?.id ?? null;

  return (
    <WorkspaceShell>
      <div className="space-y-5">
        {/* Sticky Greeting Header */}
        <header className="sticky top-2 z-20 rounded-2xl border border-[#E2E8F0] bg-white/95 px-5 py-4 shadow-xs backdrop-blur">
          <h1 className="font-heading text-xl font-extrabold text-[#0F172A] sm:text-2xl">
            {getIstGreeting()}, {me?.user?.name?.split(" ")[0] ?? "Creator"}.
          </h1>
          <p className="mt-0.5 text-xs text-[#475569] sm:text-sm">
            There are{" "}
            <Link href="/discover" className="font-bold text-[#2563EB] underline underline-offset-2">
              {data?.unclippedCampaignsCount ?? 5} live campaigns you haven&apos;t clipped
            </Link>{" "}
            today.
          </p>
        </header>

        {/* Post & Poll Composer */}
        <section
          aria-label="Community composer"
          className="rounded-2xl border border-[#E2E8F0] bg-white p-4 sm:p-5"
        >
          <form onSubmit={handlePublish} className="space-y-3">
            <div className="flex items-start gap-3">
              <div className="brand-gradient-bg flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-xs font-extrabold text-white">
                {(me?.user?.name ?? "C").charAt(0)}
              </div>
              <textarea
                rows={2}
                aria-label="Ask the community a question or share a hook"
                value={body}
                onChange={(e) => setBody(e.target.value)}
                placeholder="Ask the community a question or share a hook..."
                className="w-full resize-none rounded-2xl border border-[#E2E8F0] bg-[#F8FAFC] px-4 py-2.5 text-sm text-[#0F172A] outline-none focus:border-[#2563EB] focus:bg-white"
              />
            </div>

            {isPoll && (
              <div className="space-y-2 pl-12">
                {pollOptions.map((opt, idx) => (
                  <div key={idx} className="flex items-center gap-2">
                    <input
                      type="text"
                      value={opt}
                      onChange={(e) => {
                        const next = [...pollOptions];
                        next[idx] = e.target.value;
                        setPollOptions(next);
                      }}
                      placeholder={`Poll option ${idx + 1}`}
                      className="w-full rounded-xl border border-[#E2E8F0] px-3 py-1.5 text-xs"
                    />
                    {pollOptions.length > 2 && (
                      <button
                        type="button"
                        aria-label={`Remove option ${idx + 1}`}
                        onClick={() => setPollOptions(pollOptions.filter((_, i) => i !== idx))}
                        className="rounded-lg p-1.5 text-[#475569] hover:bg-slate-100"
                      >
                        <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                      </button>
                    )}
                  </div>
                ))}
                {pollOptions.length < 4 && (
                  <button
                    type="button"
                    onClick={() => setPollOptions([...pollOptions, ""])}
                    className="inline-flex items-center gap-1 text-xs font-semibold text-[#2563EB]"
                  >
                    <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                    Add option
                  </button>
                )}
              </div>
            )}

            <div className="flex items-center justify-between pl-12">
              <button
                type="button"
                onClick={() => setIsPoll((p) => !p)}
                className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs font-semibold transition ${
                  isPoll
                    ? "border-[#2563EB] bg-blue-50 text-[#2563EB]"
                    : "border-[#E2E8F0] bg-white text-[#475569] hover:bg-slate-50"
                }`}
              >
                <BarChart3 className="h-3.5 w-3.5" aria-hidden="true" />
                {isPoll ? "Poll Enabled" : "Add Poll"}
              </button>

              <button
                type="submit"
                disabled={posting || body.trim().length < 3}
                className="inline-flex items-center gap-1.5 rounded-full bg-[#0A0A0A] px-4 py-2 text-xs font-bold text-white hover:bg-slate-800 disabled:opacity-45"
              >
                <Send className="h-3.5 w-3.5 text-emerald-400" aria-hidden="true" />
                {posting ? "Checking..." : "Post"}
              </button>
            </div>
          </form>
        </section>

        {/* Loading / Error States */}
        {isLoading && (
          <div className="space-y-4">
            {[1, 2, 3, 4].map((n) => (
              <div
                key={n}
                className="h-44 animate-pulse rounded-2xl border border-[#E2E8F0] bg-white"
              />
            ))}
          </div>
        )}

        {isError && (
          <div className="rounded-2xl border border-rose-200 bg-rose-50 p-5 text-center">
            <p className="text-sm font-semibold text-rose-900">Could not load community feed.</p>
            <button
              type="button"
              onClick={() => refetch()}
              className="mt-2 rounded-full bg-[#0A0A0A] px-4 py-1.5 text-xs font-bold text-white"
            >
              Retry
            </button>
          </div>
        )}

        {/* Mixed Feed Stream */}
        <div className="space-y-4">
          {posts.map((post, idx) => {
            const authorLevel = getCreatorLevel(post.author.approvedViewsTotal);
            const totalVotes = post.votes.length;
            const userVote = post.votes.find((v) => v.userId === currentUserId);
            const repliesOpen = Boolean(openReplies[post.id]);
            const inFeedCampaign = featured[Math.floor(idx / 2)];
            const showCampaignAfter = idx % 2 === 0 && inFeedCampaign;

            return (
              <React.Fragment key={post.id}>
                <article className="rounded-2xl border border-[#E2E8F0] bg-white p-5">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2.5">
                      <span className="flex h-8 w-8 items-center justify-center rounded-full bg-slate-900 text-xs font-bold text-white">
                        {post.author.name.charAt(0)}
                      </span>
                      <div>
                        <div className="flex items-center gap-1.5">
                          <span className="text-sm font-bold text-[#0F172A]">
                            {post.author.name}
                          </span>
                          <span
                            className="rounded-full px-2 py-0.5 text-[10px] font-bold text-white"
                            style={{ backgroundColor: authorLevel.badgeColor }}
                          >
                            {authorLevel.name}
                          </span>
                        </div>
                        <p className="text-[11px] text-[#475569]">
                          {post.author.stateName || "India"} · {formatRelativeTime(post.createdAt)}
                        </p>
                      </div>
                    </div>
                  </div>

                  <p className="mt-3 text-sm leading-relaxed text-[#0F172A]">{post.body}</p>

                  {/* Poll Options */}
                  {post.postType === "POLL" && post.pollOptionsJson && (
                    <div className="mt-4 space-y-2">
                      {post.pollOptionsJson.map((opt) => {
                        const count = post.votes.filter((v) => v.optionId === opt.id).length;
                        const pct = totalVotes > 0 ? Math.round((count / totalVotes) * 100) : 0;
                        const isChosen = userVote?.optionId === opt.id;
                        return (
                          <button
                            key={opt.id}
                            type="button"
                            onClick={() =>
                              handleInteract(post.id, { action: "VOTE", optionId: opt.id })
                            }
                            className={`relative flex w-full items-center justify-between overflow-hidden rounded-full border px-4 py-2.5 text-left text-xs font-semibold transition ${
                              isChosen
                                ? "border-[#2563EB] bg-blue-50/40 text-[#0F172A]"
                                : "border-[#E2E8F0] bg-[#F8FAFC] text-[#0F172A] hover:border-slate-300"
                            }`}
                          >
                            {totalVotes > 0 && (
                              <span
                                className={`absolute inset-y-0 left-0 transition-all ${
                                  isChosen ? "bg-blue-500/15" : "bg-slate-200/60"
                                }`}
                                style={{ width: `${pct}%` }}
                              />
                            )}
                            <span className="relative z-10 pr-4">{opt.label}</span>
                            {totalVotes > 0 && (
                              <span className="font-mono-num relative z-10 shrink-0 font-bold text-[#475569]">
                                {pct}%
                              </span>
                            )}
                          </button>
                        );
                      })}
                      <p className="font-mono-num text-[11px] text-[#475569]">
                        {totalVotes} vote{totalVotes === 1 ? "" : "s"}
                      </p>
                    </div>
                  )}

                  {/* Actions */}
                  <div className="mt-4 flex items-center gap-4 border-t border-slate-100 pt-3 text-xs font-semibold text-[#475569]">
                    <button
                      type="button"
                      onClick={() => handleInteract(post.id, { action: "LIKE" })}
                      className="inline-flex items-center gap-1.5 transition hover:text-rose-600"
                    >
                      <Heart className="h-4 w-4" aria-hidden="true" />
                      <span className="font-mono-num">{post.likesCount}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        setOpenReplies((prev) => ({ ...prev, [post.id]: !prev[post.id] }))
                      }
                      className="inline-flex items-center gap-1.5 transition hover:text-[#0F172A]"
                    >
                      <MessageSquare className="h-4 w-4" aria-hidden="true" />
                      <span className="font-mono-num">{post.replies.length} replies</span>
                    </button>
                  </div>

                  {/* Reply Drawer */}
                  {repliesOpen && (
                    <div className="mt-3 space-y-2.5 border-t border-slate-100 pt-3">
                      {post.replies.map((r) => (
                        <div key={r.id} className="rounded-xl bg-[#F8FAFC] px-3.5 py-2.5 text-xs">
                          <span className="font-bold text-[#0F172A]">{r.author.name}</span>{" "}
                          <span className="text-[#475569]">· {formatRelativeTime(r.createdAt)}</span>
                          <p className="mt-1 text-[#0F172A]">{r.body}</p>
                        </div>
                      ))}
                      <div className="flex gap-2">
                        <input
                          type="text"
                          value={replyText[post.id] || ""}
                          onChange={(e) =>
                            setReplyText((prev) => ({ ...prev, [post.id]: e.target.value }))
                          }
                          placeholder="Write a helpful reply..."
                          className="w-full rounded-full border border-[#E2E8F0] px-3.5 py-1.5 text-xs"
                        />
                        <button
                          type="button"
                          onClick={() =>
                            handleInteract(post.id, {
                              action: "REPLY",
                              body: replyText[post.id] || "",
                            })
                          }
                          className="rounded-full bg-[#0A0A0A] px-3.5 py-1.5 text-xs font-bold text-white"
                        >
                          Reply
                        </button>
                      </div>
                    </div>
                  )}
                </article>

                {/* In-Feed NEW CAMPAIGN Card */}
                {showCampaignAfter && (
                  <div className="rounded-2xl border border-blue-200 bg-gradient-to-r from-white to-blue-50/50 p-5 shadow-xs">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <span className="inline-flex items-center gap-1 rounded-full bg-[#2563EB] px-2.5 py-0.5 text-[10px] font-extrabold text-white">
                          <Sparkles className="h-3 w-3" aria-hidden="true" />
                          NEW CAMPAIGN
                        </span>
                        <span className="text-xs font-bold text-[#0F172A]">
                          {inFeedCampaign.org.name}
                        </span>
                        {inFeedCampaign.org.isVerified && <VerifiedBadge />}
                      </div>
                      <div className="flex items-center gap-1">
                        {inFeedCampaign.platforms.map((p) => (
                          <PlatformPill key={p} platform={p} />
                        ))}
                      </div>
                    </div>

                    <h3 className="font-heading mt-2.5 text-base font-extrabold text-[#0F172A]">
                      {inFeedCampaign.title}
                    </h3>

                    <div className="mt-3 flex flex-wrap items-center justify-between gap-3">
                      <div className="text-xs text-[#475569]">
                        <span className="font-mono-num text-sm font-extrabold text-[#2563EB]">
                          {formatINRFromPaise(inFeedCampaign.cpmPaise)}
                        </span>{" "}
                        per 1,000 views · up to{" "}
                        <span className="font-mono-num font-bold text-[#0F172A]">
                          {formatINRFromPaise(inFeedCampaign.capPaise)}
                        </span>{" "}
                        ·{" "}
                        <span className="font-semibold text-[#059669]">
                          {Math.max(
                            0,
                            100 -
                              Math.round(
                                (inFeedCampaign.spentPaise /
                                  Math.max(1, inFeedCampaign.budgetPaise)) *
                                  100
                              )
                          )}
                          % of budget left
                        </span>
                      </div>
                      <Link
                        href={`/campaigns/${inFeedCampaign.id}`}
                        className="rounded-full bg-[#0A0A0A] px-4 py-2 text-xs font-bold text-white hover:bg-slate-800"
                      >
                        Submit a clip
                      </Link>
                    </div>
                  </div>
                )}
              </React.Fragment>
            );
          })}
        </div>
      </div>
    </WorkspaceShell>
  );
}
