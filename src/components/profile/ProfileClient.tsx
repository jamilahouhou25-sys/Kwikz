"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Download, LogOut, Play, ShieldAlert, Trash2 } from "lucide-react";
import { AVATAR_IDS, AvatarBadge } from "@/components/profile/AvatarBadge";
import { useKwikz } from "@/components/providers/KwikzContext";
import { formatMessage } from "@/i18n";
import type { Locale } from "@/i18n/types";
import { createBrowserSupabaseClient, isSupabaseConfigured } from "@/lib/supabase/client";

interface ActiveSessionsInfo {
  guess?: Record<string, string>;
  draft?: string | null;
  quiz?: string | null;
  duels?: Array<{ roomId: string; inviteCode: string; status: string }>;
}

import type { AuthUserSummary } from "@/components/providers/KwikzContext";

export function ProfileClient() {
  const { user, refreshUser, locale, setLocale, setReducedMotion, t } = useKwikz();

  if (!user) {
    return (
      <div className="kwikz-stadium-bg min-h-[calc(100dvh-140px)] px-4 py-12 text-kwikz-white">
        <div className="mx-auto max-w-lg rounded-2xl bg-kwikz-white p-8 text-center text-kwikz-navy shadow-xl">
          <h1 className="font-display text-2xl font-extrabold uppercase">
            {t.auth.profileTitle}
          </h1>
          <p className="mt-2 text-sm text-[var(--kwikz-navy-70)]">
            {t.common.guestRecordNotice}
          </p>
          <div className="mt-6 flex flex-wrap justify-center gap-3">
            <Link
              href="/auth/login"
              className="rounded-xl bg-kwikz-mint px-5 py-2.5 text-sm font-extrabold text-kwikz-navy"
            >
              {t.nav.signIn}
            </Link>
            <Link
              href="/records"
              className="rounded-xl border border-[var(--kwikz-navy-20)] px-5 py-2.5 text-sm font-bold text-kwikz-navy"
            >
              {t.nav.records}
            </Link>
          </div>
        </div>
      </div>
    );
  }

  return (
    <ProfileInner
      key={`${user.id}:${user.username}:${user.avatarId}:${user.preferredLocale}:${user.reducedMotionPref}:${user.publicDraftOptIn}`}
      user={user}
      locale={locale}
      setLocale={setLocale}
      setReducedMotion={setReducedMotion}
      refreshUser={refreshUser}
    />
  );
}

function ProfileInner({
  user,
  locale,
  setLocale,
  setReducedMotion,
  refreshUser,
}: {
  user: AuthUserSummary;
  locale: Locale;
  setLocale: (l: Locale) => void;
  setReducedMotion: (v: boolean) => void;
  refreshUser: () => Promise<void>;
}) {
  const { t } = useKwikz();
  const router = useRouter();

  const [username, setUsername] = useState(user.username);
  const [avatarId, setAvatarId] = useState(user.avatarId);
  const [prefLocale, setPrefLocale] = useState<Locale>(user.preferredLocale ?? locale);
  const [reducedPref, setReducedPref] = useState(user.reducedMotionPref);
  const [optInDraft, setOptInDraft] = useState(user.publicDraftOptIn);
  const [activeInfo, setActiveInfo] = useState<ActiveSessionsInfo | null>(null);
  const [saving, setSaving] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [confirmDelete, setConfirmDelete] = useState(false);

  useEffect(() => {
    fetch("/api/games/active", { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : null))
      .then((d: { active?: ActiveSessionsInfo } | null) => {
        if (d?.active) setActiveInfo(d.active);
      })
      .catch(() => {});
  }, [user.id]);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setFeedback(null);
    setErrorMsg(null);
    try {
      const res = await fetch("/api/profile", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          username: username.trim(),
          avatarId,
          preferredLocale: prefLocale,
          reducedMotionPref: reducedPref,
          publicDraftOptIn: optInDraft,
        }),
      });
      const data = (await res.json()) as { ok?: boolean; error?: string };
      if (!res.ok) {
        setErrorMsg(data.error ?? t.common.errorGeneric);
      } else {
        setLocale(prefLocale);
        setReducedMotion(reducedPref);
        await refreshUser();
        setFeedback(t.common.savedCloud);
      }
    } catch {
      setErrorMsg(t.common.errorGeneric);
    } finally {
      setSaving(false);
    }
  };

  const handleExportJson = async () => {
    const res = await fetch("/api/profile", { cache: "no-store" });
    if (!res.ok) return;
    const data = await res.json();
    const blob = new Blob([JSON.stringify(data, null, 2)], {
      type: "application/json",
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `kwikz-profile-${user.username}.json`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  };

  const handleDeleteAccount = async () => {
    const res = await fetch("/api/profile", { method: "DELETE" });
    if (res.ok) {
      await refreshUser();
      router.push("/");
      router.refresh();
    }
  };

  const handleSignOut = async () => {
    if (isSupabaseConfigured()) {
      const supabase = createBrowserSupabaseClient();
      await supabase.auth.signOut();
    }
    await refreshUser();
    router.push("/");
    router.refresh();
  };

  return (
    <div className="kwikz-stadium-bg min-h-[calc(100dvh-140px)] px-4 py-10 text-kwikz-white">
      <div className="mx-auto max-w-3xl space-y-6">
        {user.status === "suspended" && (
          <div role="alert" className="rounded-2xl border-2 border-kwikz-mint bg-kwikz-navy p-4 text-sm text-kwikz-white shadow-lg">
            <div className="flex items-center gap-2 font-bold text-kwikz-mint">
              <ShieldAlert className="h-5 w-5" aria-hidden="true" />
              <span>
                {formatMessage(t.auth.accountSuspended, {
                  reason: user.suspensionReason ?? "-",
                })}
              </span>
            </div>
          </div>
        )}

        {!user.emailVerified && (
          <div className="rounded-2xl border border-kwikz-mint bg-kwikz-white p-4 text-sm font-semibold text-kwikz-navy shadow">
            {t.auth.verifyEmailNotice}
          </div>
        )}

        <div className="rounded-2xl bg-kwikz-white p-6 text-kwikz-navy shadow-2xl sm:p-8">
          <div className="mb-6 flex flex-wrap items-center justify-between gap-4 border-b border-[var(--kwikz-navy-12)] pb-5">
            <div className="flex items-center gap-3">
              <AvatarBadge avatarId={user.avatarId} size="lg" />
              <div>
                <h1 className="font-display text-2xl font-extrabold uppercase tracking-tight">
                  {user.username}
                </h1>
                <p className="text-xs font-semibold uppercase tracking-wider text-[var(--kwikz-navy-65)]">
                  {user.role === "admin" ? t.nav.admin : t.nav.profile}
                </p>
              </div>
            </div>

            <div className="flex flex-wrap gap-2">
              <Link
                href="/records"
                className="rounded-xl border border-[var(--kwikz-navy-20)] px-3.5 py-2 text-xs font-bold text-kwikz-navy hover:bg-[var(--kwikz-navy-06)]"
              >
                {t.nav.records}
              </Link>
              {user.role === "admin" && (
                <Link
                  href="/admin"
                  className="rounded-xl bg-kwikz-navy px-3.5 py-2 text-xs font-bold text-kwikz-white"
                >
                  {t.nav.admin}
                </Link>
              )}
              <button
                type="button"
                onClick={handleSignOut}
                className="inline-flex items-center gap-1.5 rounded-xl border border-[var(--kwikz-navy-20)] px-3.5 py-2 text-xs font-bold text-kwikz-navy hover:bg-[var(--kwikz-navy-06)]"
              >
                <LogOut className="h-3.5 w-3.5" aria-hidden="true" />
                {t.nav.signOut}
              </button>
            </div>
          </div>

          {activeInfo &&
            (Boolean(activeInfo.draft) ||
              Boolean(activeInfo.quiz) ||
              Object.keys(activeInfo.guess ?? {}).length > 0 ||
              (activeInfo.duels?.length ?? 0) > 0) && (
              <div className="mb-6 rounded-xl border border-kwikz-mint bg-[var(--kwikz-mint-15)] p-4">
                <p className="mb-2 text-xs font-bold uppercase text-kwikz-navy">
                  {t.home.resumeAvailable}
                </p>
                <div className="flex flex-wrap gap-2">
                  {Object.keys(activeInfo.guess ?? {}).map((sub) => (
                    <Link
                      key={sub}
                      href={`/play/guess/${sub}?resume=1`}
                      className="inline-flex items-center gap-1 rounded-lg bg-kwikz-navy px-3 py-1.5 text-xs font-bold text-kwikz-white"
                    >
                      <Play className="h-3 w-3" aria-hidden="true" />
                      {t.home.guess.title} ({sub})
                    </Link>
                  ))}
                  {activeInfo.draft && (
                    <Link
                      href="/play/draft?resume=1"
                      className="inline-flex items-center gap-1 rounded-lg bg-kwikz-navy px-3 py-1.5 text-xs font-bold text-kwikz-white"
                    >
                      <Play className="h-3 w-3" aria-hidden="true" />
                      {t.home.draft.title}
                    </Link>
                  )}
                  {activeInfo.quiz && (
                    <Link
                      href="/play/quiz?resume=1"
                      className="inline-flex items-center gap-1 rounded-lg bg-kwikz-navy px-3 py-1.5 text-xs font-bold text-kwikz-white"
                    >
                      <Play className="h-3 w-3" aria-hidden="true" />
                      {t.home.quiz.title}
                    </Link>
                  )}
                  {(activeInfo.duels ?? []).map((d) => (
                    <Link
                      key={d.roomId}
                      href={`/duel/${d.roomId}`}
                      className="inline-flex items-center gap-1 rounded-lg bg-kwikz-mint px-3 py-1.5 text-xs font-extrabold text-kwikz-navy"
                    >
                      <Play className="h-3 w-3" aria-hidden="true" />
                      {t.duel.resumeFromProfile} ({d.inviteCode})
                    </Link>
                  ))}
                </div>
              </div>
            )}

          <form onSubmit={handleSave} className="space-y-5">
            <div>
              <label htmlFor="prof-username" className="mb-1 block text-xs font-bold uppercase text-[var(--kwikz-navy-70)]">
                {t.auth.usernameLabel}
              </label>
              <input
                id="prof-username"
                type="text"
                minLength={3}
                maxLength={24}
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                className="w-full rounded-xl border border-[var(--kwikz-navy-20)] bg-kwikz-white px-3.5 py-2.5 text-sm text-kwikz-navy focus:border-kwikz-navy focus:outline-none"
              />
            </div>

            <div>
              <span className="mb-2 block text-xs font-bold uppercase text-[var(--kwikz-navy-70)]">
                {t.auth.avatarLabel}
              </span>
              <div className="flex flex-wrap gap-3">
                {AVATAR_IDS.map((id) => {
                  const selected = avatarId === id;
                  return (
                    <button
                      key={id}
                      type="button"
                      onClick={() => setAvatarId(id)}
                      aria-pressed={selected}
                      aria-label={id}
                      className={`rounded-full p-1 transition-transform ${
                        selected
                          ? "ring-2 ring-kwikz-mint ring-offset-2"
                          : "opacity-80 hover:opacity-100"
                      }`}
                    >
                      <AvatarBadge avatarId={id} size="md" />
                    </button>
                  );
                })}
              </div>
            </div>

            <div>
              <label htmlFor="prof-locale" className="mb-1 block text-xs font-bold uppercase text-[var(--kwikz-navy-70)]">
                {t.nav.languageLabel}
              </label>
              <select
                id="prof-locale"
                value={prefLocale}
                onChange={(e) => setPrefLocale(e.target.value as Locale)}
                className="rounded-xl border border-[var(--kwikz-navy-20)] bg-kwikz-white px-3.5 py-2 text-sm font-semibold text-kwikz-navy"
              >
                <option value="fr">Français (FR)</option>
                <option value="en">English (EN)</option>
                <option value="ar">العربية (AR)</option>
              </select>
            </div>

            <div className="space-y-3">
              <label className="flex items-center gap-2.5 text-sm font-semibold text-kwikz-navy">
                <input
                  type="checkbox"
                  checked={reducedPref}
                  onChange={(e) => setReducedPref(e.target.checked)}
                  className="h-4 w-4 accent-kwikz-navy"
                />
                {t.auth.reducedMotionLabel}
              </label>

              <label className="flex items-center gap-2.5 text-sm font-semibold text-kwikz-navy">
                <input
                  type="checkbox"
                  checked={optInDraft}
                  onChange={(e) => setOptInDraft(e.target.checked)}
                  className="h-4 w-4 accent-kwikz-navy"
                />
                {t.draft.shareLeaderboardLabel}
              </label>
            </div>

            {feedback && (
              <p className="rounded-lg border border-kwikz-mint bg-[var(--kwikz-mint-15)] px-3 py-2 text-xs font-bold text-kwikz-navy">
                {feedback}
              </p>
            )}
            {errorMsg && (
              <p role="alert" className="rounded-lg border border-kwikz-navy bg-[var(--kwikz-navy-06)] px-3 py-2 text-xs font-bold text-kwikz-navy">
                {errorMsg}
              </p>
            )}

            <button
              type="submit"
              disabled={saving}
              className="kwikz-interactive rounded-xl bg-kwikz-mint px-6 py-2.5 text-sm font-extrabold text-kwikz-navy shadow hover:bg-[var(--kwikz-mint-hover)] disabled:opacity-50"
            >
              {saving ? t.common.saving : t.auth.updateProfile}
            </button>
          </form>

          <div className="mt-8 flex flex-wrap items-center justify-between gap-3 border-t border-[var(--kwikz-navy-12)] pt-6">
            <button
              type="button"
              onClick={handleExportJson}
              className="inline-flex items-center gap-1.5 rounded-xl border border-[var(--kwikz-navy-20)] px-4 py-2 text-xs font-bold text-kwikz-navy hover:bg-[var(--kwikz-navy-06)]"
            >
              <Download className="h-4 w-4" aria-hidden="true" />
              {t.auth.exportDataCta}
            </button>

            {!confirmDelete ? (
              <button
                type="button"
                onClick={() => setConfirmDelete(true)}
                className="inline-flex items-center gap-1.5 rounded-xl border border-[var(--kwikz-navy-25)] px-4 py-2 text-xs font-bold text-[var(--kwikz-navy-75)] hover:bg-[var(--kwikz-navy-08)]"
              >
                <Trash2 className="h-4 w-4" aria-hidden="true" />
                {t.auth.deleteAccountCta}
              </button>
            ) : (
              <div className="flex flex-wrap items-center gap-2 rounded-xl border border-kwikz-navy bg-[var(--kwikz-navy-06)] p-3">
                <p className="text-xs font-semibold text-kwikz-navy">
                  {t.auth.deleteAccountConfirm}
                </p>
                <button
                  type="button"
                  onClick={handleDeleteAccount}
                  className="rounded-lg bg-kwikz-navy px-3 py-1.5 text-xs font-bold text-kwikz-white"
                >
                  {t.common.confirm}
                </button>
                <button
                  type="button"
                  onClick={() => setConfirmDelete(false)}
                  className="rounded-lg border border-[var(--kwikz-navy-25)] px-3 py-1.5 text-xs font-bold text-kwikz-navy"
                >
                  {t.common.cancel}
                </button>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
