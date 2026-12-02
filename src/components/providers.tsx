"use client";

import React, { createContext, useCallback, useContext, useState } from "react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { AuthModal } from "./auth-modal";

interface ToastItem {
  id: string;
  message: string;
  tone: "success" | "error" | "info";
}

interface AppContextValue {
  openAuthModal: (redirectPath?: string) => void;
  closeAuthModal: () => void;
  pushToast: (message: string, tone?: "success" | "error" | "info") => void;
}

const AppContext = createContext<AppContextValue | null>(null);

export function useAppUI() {
  const ctx = useContext(AppContext);
  if (!ctx) {
    throw new Error("useAppUI must be used inside Providers");
  }
  return ctx;
}

export function Providers({ children }: { children: React.ReactNode }) {
  const [queryClient] = useState(
    () =>
      new QueryClient({
        defaultOptions: {
          queries: {
            staleTime: 15_000,
            refetchOnWindowFocus: false,
          },
        },
      })
  );

  const [authOpen, setAuthOpen] = useState(false);
  const [authRedirect, setAuthRedirect] = useState<string | undefined>(undefined);
  const [toasts, setToasts] = useState<ToastItem[]>([]);

  const openAuthModal = useCallback((redirectPath?: string) => {
    setAuthRedirect(redirectPath);
    setAuthOpen(true);
  }, []);

  const closeAuthModal = useCallback(() => {
    setAuthOpen(false);
  }, []);

  const pushToast = useCallback(
    (message: string, tone: "success" | "error" | "info" = "info") => {
      const id = `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
      setToasts((prev) => [...prev.slice(-3), { id, message, tone }]);
      setTimeout(() => {
        setToasts((prev) => prev.filter((t) => t.id !== id));
      }, 4200);
    },
    []
  );

  return (
    <QueryClientProvider client={queryClient}>
      <AppContext.Provider value={{ openAuthModal, closeAuthModal, pushToast }}>
        {children}
        <AuthModal open={authOpen} redirectPath={authRedirect} onClose={closeAuthModal} />
        {toasts.length > 0 && (
          <div
            aria-live="polite"
            className="fixed bottom-20 right-4 z-50 flex flex-col gap-2 sm:bottom-5"
          >
            {toasts.map((t) => (
              <div
                key={t.id}
                className={`animate-ticker-in flex items-center gap-2.5 rounded-2xl border px-4 py-3 text-sm font-medium shadow-lg ${
                  t.tone === "success"
                    ? "border-emerald-200 bg-emerald-50 text-emerald-900"
                    : t.tone === "error"
                      ? "border-rose-200 bg-rose-50 text-rose-900"
                      : "border-slate-200 bg-white text-slate-900"
                }`}
              >
                <span
                  className={`h-2 w-2 rounded-full ${
                    t.tone === "success"
                      ? "bg-emerald-500"
                      : t.tone === "error"
                        ? "bg-rose-500"
                        : "bg-blue-600"
                  }`}
                />
                <span>{t.message}</span>
              </div>
            ))}
          </div>
        )}
      </AppContext.Provider>
    </QueryClientProvider>
  );
}
