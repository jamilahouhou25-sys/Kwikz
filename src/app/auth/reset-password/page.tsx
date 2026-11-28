"use client";

import React, { useState } from "react";
import { useRouter } from "next/navigation";
import { CheckCircle2, LockKeyhole } from "lucide-react";
import { useKwikz } from "@/components/providers/KwikzContext";
import { createBrowserSupabaseClient, isSupabaseConfigured } from "@/lib/supabase/client";

export default function ResetPasswordPage() {
  const { t, refreshUser } = useKwikz();
  const router = useRouter();
  const [password, setPassword] = useState("");
  const [done, setDone] = useState(false);
  const [busy, setBusy] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    if (!isSupabaseConfigured()) return;
    setBusy(true);
    try {
      const supabase = createBrowserSupabaseClient();
      const { error } = await supabase.auth.updateUser({ password });
      if (error) {
        setErrorMsg(error.message);
        setBusy(false);
        return;
      }
      setDone(true);
      await refreshUser();
      setTimeout(() => router.push("/profile"), 1200);
    } catch {
      setErrorMsg(t.common.errorGeneric);
      setBusy(false);
    }
  };

  return (
    <div className="kwikz-stadium-bg min-h-[calc(100dvh-140px)] px-4 py-12 text-kwikz-white">
      <div className="mx-auto max-w-md rounded-2xl border border-[var(--kwikz-navy-15)] bg-kwikz-white p-6 text-kwikz-navy shadow-2xl sm:p-8">
        <div className="mb-5 flex items-center gap-2">
          <LockKeyhole className="h-5 w-5" aria-hidden="true" />
          <h1 className="font-display text-2xl font-extrabold uppercase tracking-tight">
            {t.auth.forgotTitle}
          </h1>
        </div>

        {done ? (
          <div className="flex items-center gap-2 rounded-xl border border-kwikz-mint bg-[var(--kwikz-mint-15)] p-4 text-sm font-bold text-kwikz-navy">
            <CheckCircle2 className="h-5 w-5 shrink-0" aria-hidden="true" />
            <span>{t.common.savedCloud}</span>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="space-y-4">
            <div>
              <label htmlFor="new-password" className="mb-1 block text-xs font-bold uppercase text-[var(--kwikz-navy-70)]">
                {t.auth.passwordLabel}
              </label>
              <input
                id="new-password"
                type="password"
                required
                minLength={8}
                maxLength={128}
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
              {busy ? t.common.loading : t.common.confirm}
            </button>
          </form>
        )}
      </div>
    </div>
  );
}
