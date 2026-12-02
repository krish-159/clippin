"use client";

import React, { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { useQueryClient } from "@tanstack/react-query";
import { CheckCircle2, MessageCircle, ShieldCheck, X } from "lucide-react";

interface AuthModalProps {
  open: boolean;
  redirectPath?: string;
  onClose: () => void;
}

function getBrowserFingerprint(): string {
  if (typeof window === "undefined") return "ssr";
  const raw = [
    navigator.userAgent,
    navigator.language,
    screen.width,
    screen.height,
    Intl.DateTimeFormat().resolvedOptions().timeZone,
  ].join("|");
  let hash = 0;
  for (let i = 0; i < raw.length; i++) {
    hash = (hash << 5) - hash + raw.charCodeAt(i);
    hash |= 0;
  }
  return `fp_${Math.abs(hash).toString(36)}`;
}

export function AuthModal({ open, redirectPath, onClose }: AuthModalProps) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const router = useRouter();
  const queryClient = useQueryClient();

  const [step, setStep] = useState<"phone" | "otp">("phone");
  const [phoneDigits, setPhoneDigits] = useState("9876543210");
  const [otpCode, setOtpCode] = useState("123456");
  const [name, setName] = useState("");
  const [isAdult, setIsAdult] = useState(true);
  const [cooldown, setCooldown] = useState(0);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [hint, setHint] = useState<string | null>(null);

  useEffect(() => {
    const dlg = dialogRef.current;
    if (!dlg) return;
    if (open && !dlg.open) {
      dlg.showModal();
    } else if (!open && dlg.open) {
      dlg.close();
    }
  }, [open]);

  // Safari fallback for closedby="any" light dismiss
  useEffect(() => {
    const dlg = dialogRef.current;
    if (!dlg || "closedBy" in HTMLDialogElement.prototype) return;
    let pressedOutside = false;
    const isOutside = (e: PointerEvent) => {
      const r = dlg.getBoundingClientRect();
      return (
        e.clientX < r.left ||
        e.clientX > r.right ||
        e.clientY < r.top ||
        e.clientY > r.bottom
      );
    };
    const onDown = (e: PointerEvent) => {
      pressedOutside = isOutside(e);
    };
    const onUp = (e: PointerEvent) => {
      if (pressedOutside && isOutside(e)) onClose();
    };
    dlg.addEventListener("pointerdown", onDown);
    dlg.addEventListener("pointerup", onUp);
    return () => {
      dlg.removeEventListener("pointerdown", onDown);
      dlg.removeEventListener("pointerup", onUp);
    };
  }, [onClose]);

  useEffect(() => {
    if (cooldown <= 0) return;
    const timer = setInterval(() => setCooldown((c) => Math.max(0, c - 1)), 1000);
    return () => clearInterval(timer);
  }, [cooldown]);

  async function handleSendOtp(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      const clean = phoneDigits.replace(/\D/g, "").slice(-10);
      const res = await fetch("/api/auth/whatsapp/send", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ phoneE164: `+91${clean}` }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Could not send WhatsApp OTP");
      } else {
        setHint(data.message);
        setCooldown(60);
        setStep("otp");
      }
    } catch {
      setError("Network error while sending OTP.");
    } finally {
      setLoading(false);
    }
  }

  async function handleVerifyOtp(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      const clean = phoneDigits.replace(/\D/g, "").slice(-10);
      const res = await fetch("/api/auth/whatsapp/verify", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          phoneE164: `+91${clean}`,
          code: otpCode.trim(),
          name: name.trim() || undefined,
          fpVisitorId: getBrowserFingerprint(),
          isAdultIndianResident: isAdult,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Invalid OTP code");
      } else {
        await queryClient.invalidateQueries({ queryKey: ["me"] });
        onClose();
        if (redirectPath) {
          router.push(redirectPath);
        } else {
          router.refresh();
        }
      }
    } catch {
      setError("Verification failed.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <dialog
      ref={dialogRef}
      closedby="any"
      aria-labelledby="auth-dialog-title"
      onClose={onClose}
      className="w-[min(94vw,440px)] rounded-3xl border border-[#E2E8F0] bg-white p-0 text-[#0F172A] shadow-2xl"
    >
      <div className="p-6 sm:p-7">
        <div className="flex items-start justify-between gap-4">
          <div>
            <span className="inline-flex items-center gap-1.5 rounded-full bg-[#ECFDF5] px-2.5 py-1 text-xs font-semibold text-[#059669]">
              <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />
              Passwordless Indian Auth
            </span>
            <h1 id="auth-dialog-title" className="font-heading mt-2.5 text-2xl font-extrabold">
              Sign in to <span className="brand-gradient-text">clippin.in</span>
            </h1>
            <p className="mt-1 text-sm text-[#475569]">
              0 followers needed. Instant UPI payouts from ₹10.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close sign in dialog"
            className="flex h-9 w-9 items-center justify-center rounded-full border border-[#E2E8F0] text-[#475569] hover:bg-slate-50"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        {error && (
          <div
            role="alert"
            className="mt-4 rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-sm text-rose-800"
          >
            {error}
          </div>
        )}

        {step === "phone" ? (
          <form onSubmit={handleSendOtp} className="mt-5 space-y-4">
            <div>
              <label htmlFor="wa-phone" className="block text-xs font-semibold uppercase tracking-wide text-[#475569]">
                WhatsApp Mobile Number
              </label>
              <div className="mt-1.5 flex items-center rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] px-3 focus-within:border-[#2563EB] focus-within:bg-white">
                <span className="font-mono-num border-r border-[#E2E8F0] pr-2.5 text-sm font-semibold text-[#0F172A]">
                  +91
                </span>
                <input
                  id="wa-phone"
                  type="tel"
                  inputMode="numeric"
                  autoComplete="tel-national"
                  autoFocus
                  required
                  value={phoneDigits}
                  onChange={(e) => setPhoneDigits(e.target.value)}
                  placeholder="9876543210"
                  className="font-mono-num w-full bg-transparent px-3 py-2.5 text-sm font-medium text-[#0F172A] outline-none"
                />
              </div>
              <p className="mt-1.5 text-xs text-[#475569]">
                Demo creator account prefilled (<span className="font-mono-num">+91 9876543210</span> · Aarav Sharma).
              </p>
            </div>

            <button
              type="submit"
              disabled={loading}
              className="flex w-full items-center justify-center gap-2 rounded-full bg-[#0A0A0A] px-5 py-3 text-sm font-semibold text-white transition hover:bg-slate-800 disabled:opacity-50"
            >
              <MessageCircle className="h-4 w-4 text-emerald-400" aria-hidden="true" />
              {loading ? "Sending OTP..." : "Send WhatsApp OTP"}
            </button>
          </form>
        ) : (
          <form onSubmit={handleVerifyOtp} className="mt-5 space-y-4">
            {hint && (
              <div className="rounded-xl border border-emerald-200 bg-[#ECFDF5] px-3.5 py-2 text-xs font-medium text-[#059669]">
                {hint}
              </div>
            )}
            <div>
              <label htmlFor="wa-otp" className="block text-xs font-semibold uppercase tracking-wide text-[#475569]">
                6-Digit WhatsApp OTP
              </label>
              <input
                id="wa-otp"
                type="text"
                inputMode="numeric"
                maxLength={6}
                autoFocus
                required
                value={otpCode}
                onChange={(e) => setOtpCode(e.target.value)}
                className="font-mono-num mt-1.5 w-full rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] px-4 py-2.5 text-center text-lg font-bold tracking-[0.3em] text-[#0F172A]"
              />
            </div>

            <div>
              <label htmlFor="wa-name" className="block text-xs font-semibold uppercase tracking-wide text-[#475569]">
                Display Name (new accounts)
              </label>
              <input
                id="wa-name"
                type="text"
                autoComplete="name"
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="e.g. Rohan Verma"
                className="mt-1.5 w-full rounded-xl border border-[#E2E8F0] px-3.5 py-2 text-sm"
              />
            </div>

            <label className="flex items-start gap-2.5 text-xs text-[#475569]">
              <input
                type="checkbox"
                checked={isAdult}
                onChange={(e) => setIsAdult(e.target.checked)}
                required
                className="mt-0.5 h-4 w-4 rounded border-slate-300 accent-[#0A0A0A]"
              />
              <span>
                I confirm I am <strong>18+ years old</strong> and a resident of India eligible for UPI payouts.
              </span>
            </label>

            <div className="flex items-center justify-between gap-3">
              <button
                type="button"
                onClick={() => setStep("phone")}
                className="text-xs font-semibold text-[#475569] hover:text-[#0F172A]"
              >
                ← Change number
              </button>
              <button
                type="button"
                disabled={cooldown > 0}
                onClick={handleSendOtp}
                className="text-xs font-semibold text-[#2563EB] disabled:text-slate-400"
              >
                {cooldown > 0 ? `Resend in ${cooldown}s` : "Resend OTP"}
              </button>
            </div>

            <button
              type="submit"
              disabled={loading}
              className="flex w-full items-center justify-center gap-2 rounded-full bg-[#0A0A0A] px-5 py-3 text-sm font-semibold text-white transition hover:bg-slate-800 disabled:opacity-50"
            >
              <CheckCircle2 className="h-4 w-4 text-emerald-400" aria-hidden="true" />
              {loading ? "Verifying..." : "Verify & Continue"}
            </button>
          </form>
        )}

        <div className="my-5 flex items-center gap-3 text-xs text-[#475569]">
          <div className="h-px flex-1 bg-[#E2E8F0]" />
          <span>or instant demo / Google OAuth</span>
          <div className="h-px flex-1 bg-[#E2E8F0]" />
        </div>

        <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
          <a
            href={`/api/auth/google/callback?demo=aarav&next=${encodeURIComponent(redirectPath || "/feed")}`}
            className="flex items-center justify-center gap-2 rounded-full border border-[#E2E8F0] bg-white px-4 py-2.5 text-xs font-semibold text-[#0F172A] transition hover:bg-slate-50"
          >
            <span className="h-2 w-2 rounded-full bg-[#10B981]" />
            Google · Creator (Aarav)
          </a>
          <a
            href={`/api/auth/google/callback?demo=brand&next=${encodeURIComponent(redirectPath || "/brand/review")}`}
            className="flex items-center justify-center gap-2 rounded-full border border-[#E2E8F0] bg-white px-4 py-2.5 text-xs font-semibold text-[#0F172A] transition hover:bg-slate-50"
          >
            <span className="h-2 w-2 rounded-full bg-[#2563EB]" />
            Google · Brand (Seekho)
          </a>
        </div>
      </div>
    </dialog>
  );
}
