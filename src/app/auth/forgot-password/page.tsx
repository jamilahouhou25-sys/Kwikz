"use client";

import React, { useState } from "react";
import Link from "next/link";
import { KeyRound } from "lucide-react";
import { useKwikz } from "@/components/providers/KwikzContext";
import { createBrowserSupabaseClient, isSupabaseConfigured } from "@/lib/supabase/client";

export default function ForgotPasswordPage() {
  const { t } = useKwikz();
  const [email, setEmail] = useState("");
  const [submitted, setSubmitted] = useState(false);
  const [busy, setBusy] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    if (!isSupabaseConfigured()) {
      setErrorMsg("Service d'authentification Supabase non encore configuré.");
      return;
    }
    setBusy(true);
    try {
      const supabase = createBrowserSupabaseClient();
      const origin = window.location.origin;
      await supabase.auth.resetPasswordForEmail(email.trim(), {
        redirectTo: `${origin}/auth/callback?next=/auth/reset-password`,
      });
      // Always display neutral message to prevent account enumeration
      setSubmitted(true);
    } catch {
      setErrorMsg(t.common.errorGeneric);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="kwikz-stadium-bg min-h-[calc(100dvh-140px)] px-4 py-12 text-kwikz-white">
      <div className="mx-auto max-w-md rounded-2xl border border-[var(--kwikz-navy-15)] bg-kwikz-white p-6 text-kwikz-navy shadow-2xl sm:p-8">
        <div className="mb-5 flex items-center gap-2">
          <KeyRound className="h-5 w-5" aria-hidden="true" />
          <h1 className="font-display text-2xl font-extrabold uppercase tracking-tight">
            {t.auth.forgotTitle}
          </h1>
        </div>

        {submitted ? (
          <p className="rounded-xl border border-kwikz-mint bg-[var(--kwikz-mint-15)] p-4 text-sm font-semibold text-kwikz-navy">
            {t.auth.resetSent}
          </p>
        ) : (
          <form onSubmit={handleSubmit} className="space-y-4">
            <div>
              <label htmlFor="forgot-email" className="mb-1 block text-xs font-bold uppercase text-[var(--kwikz-navy-70)]">
                {t.auth.emailLabel}
              </label>
              <input
                id="forgot-email"
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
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
              className="kwikz-interactive w-full rounded-xl bg-kwikz-mint px-5 py-3 text-sm font-extrabold text-kwikz-navy shadow-md hover:bg-[var(--kwikz-mint-hover)] disabled:opacity-50"
            >
              {busy ? t.common.loading : t.auth.submitReset}
            </button>
          </form>
        )}

        <div className="mt-5 border-t border-[var(--kwikz-navy-12)] pt-4 text-xs font-semibold">
          <Link href="/auth/login" className="text-kwikz-navy underline">
            {t.nav.signIn}
          </Link>
        </div>
      </div>
    </div>
  );
}
