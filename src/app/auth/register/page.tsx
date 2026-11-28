"use client";

import React, { useState } from "react";
import Link from "next/link";
import { CheckCircle2, UserPlus } from "lucide-react";
import { useKwikz } from "@/components/providers/KwikzContext";
import { isSupabaseConfigured } from "@/lib/supabase/client";

export default function RegisterPage() {
  const { locale, t, refreshUser } = useKwikz();
  const [email, setEmail] = useState("");
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const cloudReady = isSupabaseConfigured();

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setSuccessMsg(null);
    if (!cloudReady) {
      setErrorMsg("Service d'inscription Supabase non encore configuré.");
      return;
    }

    setBusy(true);
    try {
      const res = await fetch("/api/auth/register", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          email: email.trim(),
          username: username.trim(),
          password,
          locale,
        }),
      });
      const data = (await res.json()) as {
        ok?: boolean;
        requiresEmailVerification?: boolean;
        error?: string;
      };
      if (!res.ok) {
        setErrorMsg(data.error ?? t.common.errorGeneric);
        setBusy(false);
        return;
      }

      setSuccessMsg(t.auth.verifyEmailNotice);
      await refreshUser();
      setBusy(false);
    } catch {
      setErrorMsg(t.common.errorGeneric);
      setBusy(false);
    }
  };

  return (
    <div className="kwikz-stadium-bg min-h-[calc(100dvh-140px)] px-4 py-12 text-kwikz-white">
      <div className="mx-auto max-w-md rounded-2xl border border-[var(--kwikz-navy-15)] bg-kwikz-white p-6 text-kwikz-navy shadow-2xl sm:p-8">
        <div className="mb-5 flex items-center gap-2">
          <UserPlus className="h-5 w-5" aria-hidden="true" />
          <h1 className="font-display text-2xl font-extrabold uppercase tracking-tight">
            {t.auth.signUpTitle}
          </h1>
        </div>

        {successMsg ? (
          <div className="space-y-4 rounded-xl border border-kwikz-mint bg-[var(--kwikz-mint-15)] p-4 text-sm text-kwikz-navy">
            <div className="flex items-start gap-2 font-bold">
              <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0" aria-hidden="true" />
              <p>{successMsg}</p>
            </div>
            <Link
              href="/auth/login"
              className="inline-flex rounded-xl bg-kwikz-navy px-4 py-2 text-xs font-bold text-kwikz-white hover:opacity-90"
            >
              {t.nav.signIn}
            </Link>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="space-y-4">
            <div>
              <label htmlFor="reg-username" className="mb-1 block text-xs font-bold uppercase text-[var(--kwikz-navy-70)]">
                {t.auth.usernameLabel}
              </label>
              <input
                id="reg-username"
                type="text"
                required
                minLength={3}
                maxLength={24}
                pattern="[A-Za-z0-9][A-Za-z0-9_-]{1,22}[A-Za-z0-9]"
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                className="w-full rounded-xl border border-[var(--kwikz-navy-20)] bg-kwikz-white px-3.5 py-2.5 text-sm text-kwikz-navy focus:border-kwikz-navy focus:outline-none"
              />
            </div>

            <div>
              <label htmlFor="reg-email" className="mb-1 block text-xs font-bold uppercase text-[var(--kwikz-navy-70)]">
                {t.auth.emailLabel}
              </label>
              <input
                id="reg-email"
                type="email"
                required
                autoComplete="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className="w-full rounded-xl border border-[var(--kwikz-navy-20)] bg-kwikz-white px-3.5 py-2.5 text-sm text-kwikz-navy focus:border-kwikz-navy focus:outline-none"
              />
            </div>

            <div>
              <label htmlFor="reg-password" className="mb-1 block text-xs font-bold uppercase text-[var(--kwikz-navy-70)]">
                {t.auth.passwordLabel}
              </label>
              <input
                id="reg-password"
                type="password"
                required
                minLength={8}
                maxLength={128}
                autoComplete="new-password"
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
              className="kwikz-interactive w-full rounded-xl bg-kwikz-mint px-5 py-3 text-sm font-extrabold text-kwikz-navy shadow-md hover:bg-[var(--kwikz-mint-hover)] disabled:opacity-50"
            >
              {busy ? t.common.loading : t.auth.submitSignUp}
            </button>
          </form>
        )}

        <div className="mt-5 border-t border-[var(--kwikz-navy-12)] pt-4 text-xs font-semibold">
          <Link href="/auth/login" className="text-kwikz-navy underline">
            {t.auth.hasAccount} {t.nav.signIn}
          </Link>
        </div>
      </div>
    </div>
  );
}
