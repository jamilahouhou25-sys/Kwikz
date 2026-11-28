"use client";

import React, { Suspense, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { LogIn, ShieldCheck } from "lucide-react";
import { useKwikz } from "@/components/providers/KwikzContext";
import { createBrowserSupabaseClient, isSupabaseConfigured } from "@/lib/supabase/client";

function safeRedirectTarget(raw: string | null): string {
  if (!raw || !raw.startsWith("/") || raw.startsWith("//") || raw.includes("://")) {
    return "/profile";
  }
  return raw;
}

function LoginForm() {
  const { t, refreshUser } = useKwikz();
  const router = useRouter();
  const searchParams = useSearchParams();
  const nextPath = safeRedirectTarget(searchParams.get("next"));

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const cloudReady = isSupabaseConfigured();

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    if (!cloudReady) {
      setErrorMsg("Service d'authentification Supabase non encore configuré.");
      return;
    }
    setBusy(true);
    try {
      const supabase = createBrowserSupabaseClient();
      const { error } = await supabase.auth.signInWithPassword({
        email: email.trim(),
        password,
      });
      if (error) {
        setErrorMsg(error.message);
        setBusy(false);
        return;
      }
      await refreshUser();
      router.push(nextPath);
      router.refresh();
    } catch {
      setErrorMsg(t.common.errorGeneric);
      setBusy(false);
    }
  };

  return (
    <div className="kwikz-stadium-bg min-h-[calc(100dvh-140px)] px-4 py-12 text-kwikz-white">
      <div className="mx-auto max-w-md rounded-2xl border border-[var(--kwikz-navy-15)] bg-kwikz-white p-6 text-kwikz-navy shadow-2xl sm:p-8">
        <div className="mb-5 flex items-center gap-2 text-kwikz-navy">
          <LogIn className="h-5 w-5" aria-hidden="true" />
          <h1 className="font-display text-2xl font-extrabold uppercase tracking-tight">
            {t.auth.signInTitle}
          </h1>
        </div>

        {!cloudReady && (
          <div className="mb-4 rounded-xl border border-[var(--kwikz-navy-15)] bg-[var(--kwikz-navy-04)] p-3 text-xs text-[var(--kwikz-navy-80)]">
            <p className="font-semibold">
              Mode invité local actif (Supabase sera configuré à l’étape de déploiement).
            </p>
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label htmlFor="login-email" className="mb-1 block text-xs font-bold uppercase text-[var(--kwikz-navy-70)]">
              {t.auth.emailLabel}
            </label>
            <input
              id="login-email"
              type="email"
              required
              autoComplete="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className="w-full rounded-xl border border-[var(--kwikz-navy-20)] bg-kwikz-white px-3.5 py-2.5 text-sm text-kwikz-navy focus:border-kwikz-navy focus:outline-none"
            />
          </div>

          <div>
            <label htmlFor="login-password" className="mb-1 block text-xs font-bold uppercase text-[var(--kwikz-navy-70)]">
              {t.auth.passwordLabel}
            </label>
            <input
              id="login-password"
              type="password"
              required
              autoComplete="current-password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              className="w-full rounded-xl border border-[var(--kwikz-navy-20)] bg-kwikz-white px-3.5 py-2.5 text-sm text-kwikz-navy focus:border-kwikz-navy focus:outline-none"
            />
          </div>

          {errorMsg && (
            <p role="alert" className="rounded-lg border border-kwikz-navy bg-[var(--kwikz-navy-06)] px-3 py-2 text-xs font-semibold text-kwikz-navy">
              {errorMsg}
            </p>
          )}

          <button
            type="submit"
            disabled={busy}
            className="kwikz-interactive flex w-full items-center justify-center gap-2 rounded-xl bg-kwikz-mint px-5 py-3 text-sm font-extrabold text-kwikz-navy shadow-md hover:bg-[var(--kwikz-mint-hover)] disabled:opacity-50"
          >
            <ShieldCheck className="h-4 w-4" aria-hidden="true" />
            {busy ? t.common.loading : t.auth.submitSignIn}
          </button>
        </form>

        <div className="mt-5 flex flex-wrap items-center justify-between gap-2 border-t border-[var(--kwikz-navy-12)] pt-4 text-xs font-semibold">
          <Link href="/auth/forgot-password" className="text-[var(--kwikz-navy-75)] underline hover:text-kwikz-navy">
            {t.auth.forgotLink}
          </Link>
          <Link href="/auth/register" className="text-kwikz-navy underline">
            {t.auth.noAccount} {t.nav.signUp}
          </Link>
        </div>
      </div>
    </div>
  );
}

export default function LoginPage() {
  return (
    <Suspense fallback={<div className="p-8 text-center">...</div>}>
      <LoginForm />
    </Suspense>
  );
}
