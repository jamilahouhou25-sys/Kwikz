"use client";

import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  useSyncExternalStore,
} from "react";
import { getDictionary } from "@/i18n";
import type { TranslationDict } from "@/i18n/dictionaries/fr";
import { getDirection, isSupportedLocale, type Locale } from "@/i18n/types";
import { loadGuestStore, updateGuestStore } from "@/lib/guest-storage";

export interface AuthUserSummary {
  id: string;
  username: string;
  avatarId: string;
  role: "player" | "admin";
  preferredLocale: Locale;
  reducedMotionPref: boolean;
  publicDraftOptIn: boolean;
  emailVerified: boolean;
  status: "active" | "suspended" | "deleted";
  suspensionReason?: string | null;
}

interface KwikzContextValue {
  locale: Locale;
  dir: "ltr" | "rtl";
  t: TranslationDict;
  reducedMotion: boolean;
  user: AuthUserSummary | null;
  authLoading: boolean;
  isOnline: boolean;
  setLocale: (next: Locale) => void;
  setReducedMotion: (next: boolean) => void;
  refreshUser: () => Promise<void>;
}

const KwikzContext = createContext<KwikzContextValue | null>(null);

function subscribeOnline(onStoreChange: () => void) {
  window.addEventListener("online", onStoreChange);
  window.addEventListener("offline", onStoreChange);
  return () => {
    window.removeEventListener("online", onStoreChange);
    window.removeEventListener("offline", onStoreChange);
  };
}

export function KwikzProvider({
  children,
  initialLocale = "fr",
  initialUser = null,
}: {
  children: React.ReactNode;
  initialLocale?: Locale;
  initialUser?: AuthUserSummary | null;
}) {
  const [locale, setLocaleState] = useState<Locale>(initialLocale);
  const [reducedMotion, setReducedMotionState] = useState<boolean>(
    initialUser?.reducedMotionPref ?? false
  );
  const [user, setUser] = useState<AuthUserSummary | null>(initialUser);
  const [authLoading, setAuthLoading] = useState<boolean>(false);
  const isOnline = useSyncExternalStore(
    subscribeOnline,
    () => navigator.onLine,
    () => true
  );

  useEffect(() => {
    let active = true;
    Promise.resolve().then(() => {
      if (!active) return;
      const store = loadGuestStore();
      if (!initialUser && isSupportedLocale(store.locale)) {
        setLocaleState(store.locale);
        setReducedMotionState(store.reducedMotion);
      }
    });
    return () => {
      active = false;
    };
  }, [initialUser]);

  useEffect(() => {
    document.documentElement.lang = locale;
    document.documentElement.dir = getDirection(locale);
    document.documentElement.dataset.reducedMotion = reducedMotion ? "true" : "false";
    document.cookie = `kwikz_locale=${locale}; path=/; max-age=31536000; samesite=lax`;
  }, [locale, reducedMotion]);

  const refreshUser = useCallback(async () => {
    setAuthLoading(true);
    try {
      const res = await fetch("/api/auth/me", { cache: "no-store" });
      if (res.ok) {
        const data = (await res.json()) as { user: AuthUserSummary | null };
        setUser(data.user);
        if (data.user) {
          setLocaleState(data.user.preferredLocale);
          setReducedMotionState(data.user.reducedMotionPref);
        }
      }
    } catch {
      // Keep current state when offline
    } finally {
      setAuthLoading(false);
    }
  }, []);

  const setLocale = useCallback(
    (next: Locale) => {
      setLocaleState(next);
      updateGuestStore((prev) => ({ ...prev, locale: next }));
      if (user) {
        fetch("/api/profile", {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ preferredLocale: next }),
        }).catch(() => {});
      }
    },
    [user]
  );

  const setReducedMotion = useCallback(
    (next: boolean) => {
      setReducedMotionState(next);
      updateGuestStore((prev) => ({ ...prev, reducedMotion: next }));
      if (user) {
        fetch("/api/profile", {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ reducedMotionPref: next }),
        }).catch(() => {});
      }
    },
    [user]
  );

  const value = useMemo<KwikzContextValue>(
    () => ({
      locale,
      dir: getDirection(locale),
      t: getDictionary(locale),
      reducedMotion,
      user,
      authLoading,
      isOnline,
      setLocale,
      setReducedMotion,
      refreshUser,
    }),
    [locale, reducedMotion, user, authLoading, isOnline, setLocale, setReducedMotion, refreshUser]
  );

  return <KwikzContext.Provider value={value}>{children}</KwikzContext.Provider>;
}

export function useKwikz() {
  const ctx = useContext(KwikzContext);
  if (!ctx) {
    throw new Error("useKwikz must be used inside KwikzProvider");
  }
  return ctx;
}
