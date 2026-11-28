"use client";

import React, { useCallback, useEffect, useState } from "react";
import {
  Activity,
  CheckCircle2,
  Download,
  FileSpreadsheet,
  Search,
  Shield,
  Users,
  XCircle,
} from "lucide-react";
import { useKwikz } from "@/components/providers/KwikzContext";

type AdminTab = "overview" | "players" | "questions" | "import" | "users" | "audit";

interface OverviewData {
  counts: {
    totalPlayers: number;
    publishedPlayers: number;
    totalQuestions: number;
    publishedQuestions: number;
    totalUsers: number;
  };
  poolHealth: {
    draft: { ok: boolean; errors: string[] };
    quiz: { ok: boolean; counts: Record<string, number>; errors: string[] };
  };
  auditLogs: Array<{
    id: string;
    action: string;
    target_type: string;
    target_id: string;
    outcome: string;
    created_at: string;
  }>;
}

interface AdminPlayerCardRow {
  id: string;
  rating: number;
  season_label: string;
  status: "draft" | "published" | "archived";
  players: {
    id: string;
    slug: string;
    canonical_name_fr: string;
    primary_position: string;
  } | null;
  clubs: { name_fr: string } | null;
}

interface AdminQuestionRow {
  id: string;
  slug: string | null;
  league_id: string;
  theme: string;
  difficulty: number;
  status: "draft" | "published" | "archived";
  quiz_question_translations: Array<{ locale: string; prompt_text: string }>;
}

interface AdminUserRow {
  id: string;
  username_display: string;
  status: string;
  suspension_reason: string | null;
  role: string;
}

interface AdminResultRow {
  id: string;
  user_id: string;
  mode: string;
  score_numeric: number;
  max_score: number;
  is_invalidated: boolean;
}

export function AdminClient() {
  const { t, user } = useKwikz();
  const [tab, setTab] = useState<AdminTab>("overview");
  const [overview, setOverview] = useState<OverviewData | null>(null);
  const [players, setPlayers] = useState<AdminPlayerCardRow[]>([]);
  const [questions, setQuestions] = useState<AdminQuestionRow[]>([]);
  const [users, setUsers] = useState<AdminUserRow[]>([]);
  const [recentResults, setRecentResults] = useState<AdminResultRow[]>([]);
  const [userSearch, setUserSearch] = useState("");
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  // Import state
  const [importFormat, setImportFormat] = useState<"json" | "csv">("json");
  const [importContent, setImportContent] = useState("");
  const [importPreview, setImportPreview] = useState<{
    totalRows: number;
    validCount: number;
    errorCount: number;
    errors: Array<{ row: number; message: string }>;
  } | null>(null);

  const loadOverview = useCallback(async () => {
    const res = await fetch("/api/admin/overview", { cache: "no-store" });
    if (res.ok) setOverview(await res.json());
  }, []);

  const loadPlayers = useCallback(async () => {
    const res = await fetch("/api/admin/players", { cache: "no-store" });
    if (res.ok) {
      const d = (await res.json()) as { items: AdminPlayerCardRow[] };
      setPlayers(d.items);
    }
  }, []);

  const loadQuestions = useCallback(async () => {
    const res = await fetch("/api/admin/questions", { cache: "no-store" });
    if (res.ok) {
      const d = (await res.json()) as { items: AdminQuestionRow[] };
      setQuestions(d.items);
    }
  }, []);

  const loadUsers = useCallback(async (q = "") => {
    const res = await fetch(`/api/admin/users?q=${encodeURIComponent(q)}`, {
      cache: "no-store",
    });
    if (res.ok) {
      const d = (await res.json()) as {
        users: AdminUserRow[];
        recentResults: AdminResultRow[];
      };
      setUsers(d.users);
      setRecentResults(d.recentResults);
    }
  }, []);

  useEffect(() => {
    if (!user || user.role !== "admin") return;
    const timer = window.setTimeout(() => {
      void loadOverview();
      if (tab === "players") void loadPlayers();
      if (tab === "questions") void loadQuestions();
      if (tab === "users") void loadUsers(userSearch);
    }, 0);
    return () => window.clearTimeout(timer);
  }, [loadOverview, loadPlayers, loadQuestions, loadUsers, tab, user, userSearch]);

  if (!user || user.role !== "admin") {
    return (
      <div className="kwikz-stadium-bg min-h-[calc(100dvh-140px)] px-4 py-12 text-kwikz-white">
        <div className="mx-auto max-w-md rounded-2xl bg-kwikz-white p-8 text-center text-kwikz-navy shadow-2xl">
          <Shield className="mx-auto mb-3 h-10 w-10" aria-hidden="true" />
          <h1 className="font-display text-2xl font-extrabold uppercase">
            {t.admin.title}
          </h1>
          <p className="mt-2 text-sm text-[var(--kwikz-navy-70)]">{t.admin.forbidden}</p>
        </div>
      </div>
    );
  }

  const updatePlayerStatus = async (
    playerId: string,
    status: "published" | "archived"
  ) => {
    setErrorMessage(null);
    setStatusMessage(null);
    const res = await fetch("/api/admin/players", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ playerId, status }),
    });
    const d = (await res.json()) as { ok?: boolean; error?: string };
    if (!res.ok) {
      setErrorMessage(d.error ?? t.common.errorGeneric);
    } else {
      setStatusMessage(t.common.savedCloud);
      loadPlayers();
      loadOverview();
    }
  };

  const updateQuestionStatus = async (
    questionId: string,
    status: "published" | "archived"
  ) => {
    setErrorMessage(null);
    setStatusMessage(null);
    const res = await fetch("/api/admin/questions", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ questionId, status }),
    });
    const d = (await res.json()) as { ok?: boolean; error?: string };
    if (!res.ok) {
      setErrorMessage(d.error ?? t.common.errorGeneric);
    } else {
      setStatusMessage(t.common.savedCloud);
      loadQuestions();
      loadOverview();
    }
  };

  const runImport = async (mode: "preview" | "commit") => {
    setErrorMessage(null);
    setStatusMessage(null);
    const res = await fetch("/api/admin/import", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        format: importFormat,
        mode,
        defaultStatus: "published",
        content: importContent,
      }),
    });
    const d = (await res.json()) as {
      totalRows?: number;
      validCount?: number;
      errorCount?: number;
      errors?: Array<{ row: number; message: string }>;
      insertedCount?: number;
      error?: string;
    };
    if (!res.ok) {
      setErrorMessage(d.error ?? t.common.errorGeneric);
      return;
    }
    if (mode === "preview") {
      setImportPreview({
        totalRows: d.totalRows ?? 0,
        validCount: d.validCount ?? 0,
        errorCount: d.errorCount ?? 0,
        errors: d.errors ?? [],
      });
    } else {
      setStatusMessage(`${d.insertedCount ?? 0} questions imported.`);
      setImportPreview(null);
      loadOverview();
    }
  };

  const moderateUser = async (payload: Record<string, unknown>) => {
    setErrorMessage(null);
    const res = await fetch("/api/admin/users", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });
    const d = (await res.json()) as { error?: string };
    if (!res.ok) {
      setErrorMessage(d.error ?? t.common.errorGeneric);
    } else {
      setStatusMessage(t.common.savedCloud);
      loadUsers(userSearch);
      loadOverview();
    }
  };

  const tabs: Array<{ key: AdminTab; label: string }> = [
    { key: "overview", label: t.admin.tabOverview },
    { key: "players", label: t.admin.tabPlayers },
    { key: "questions", label: t.admin.tabQuestions },
    { key: "import", label: t.admin.tabImport },
    { key: "users", label: t.admin.tabUsers },
    { key: "audit", label: t.admin.tabAudit },
  ];

  return (
    <div className="kwikz-stadium-bg min-h-[calc(100dvh-140px)] px-4 py-8 text-kwikz-white">
      <div className="mx-auto max-w-6xl space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-2">
            <Shield className="h-6 w-6 text-kwikz-mint" aria-hidden="true" />
            <h1 className="font-display text-3xl font-extrabold uppercase tracking-tight">
              {t.admin.title}
            </h1>
          </div>

          <div className="flex flex-wrap gap-2">
            <a
              href="/api/admin/export?type=questions"
              download="kwikz-questions.json"
              className="inline-flex items-center gap-1.5 rounded-xl border border-[var(--kwikz-white-20)] bg-[var(--kwikz-white-07)] px-3.5 py-2 text-xs font-bold text-kwikz-white"
            >
              <Download className="h-3.5 w-3.5" aria-hidden="true" />
              Export Questions JSON
            </a>
            <a
              href="/api/admin/export?type=players"
              download="kwikz-players.json"
              className="inline-flex items-center gap-1.5 rounded-xl border border-[var(--kwikz-white-20)] bg-[var(--kwikz-white-07)] px-3.5 py-2 text-xs font-bold text-kwikz-white"
            >
              <Download className="h-3.5 w-3.5" aria-hidden="true" />
              Export Players JSON
            </a>
          </div>
        </div>

        <div className="flex flex-wrap gap-2">
          {tabs.map((item) => (
            <button
              key={item.key}
              type="button"
              onClick={() => setTab(item.key)}
              aria-pressed={tab === item.key}
              className={`rounded-xl px-4 py-2 text-xs font-bold ${
                tab === item.key
                  ? "bg-kwikz-mint text-kwikz-navy"
                  : "border border-[var(--kwikz-white-20)] bg-[var(--kwikz-white-07)] text-kwikz-white"
              }`}
            >
              {item.label}
            </button>
          ))}
        </div>

        {statusMessage && (
          <p className="rounded-xl border border-kwikz-mint bg-kwikz-white px-4 py-2 text-xs font-bold text-kwikz-navy">
            {statusMessage}
          </p>
        )}
        {errorMessage && (
          <p role="alert" className="rounded-xl border-2 border-kwikz-mint bg-kwikz-white px-4 py-2 text-xs font-bold text-kwikz-navy">
            {errorMessage}
          </p>
        )}

        {/* OVERVIEW */}
        {tab === "overview" && overview && (
          <div className="space-y-6">
            <div className="grid grid-cols-2 gap-4 sm:grid-cols-4">
              {[
                { label: t.admin.tabPlayers, val: `${overview.counts.publishedPlayers}/${overview.counts.totalPlayers}` },
                { label: t.admin.tabQuestions, val: `${overview.counts.publishedQuestions}/${overview.counts.totalQuestions}` },
                { label: t.admin.tabUsers, val: String(overview.counts.totalUsers) },
                {
                  label: t.admin.publishChecksTitle,
                  val:
                    overview.poolHealth.draft.ok && overview.poolHealth.quiz.ok
                      ? "PASS"
                      : "WARN",
                },
              ].map((stat) => (
                <div key={stat.label} className="rounded-2xl bg-kwikz-white p-4 text-kwikz-navy shadow">
                  <p className="text-xs font-bold uppercase text-[var(--kwikz-navy-65)]">
                    {stat.label}
                  </p>
                  <p className="mt-1 font-display text-3xl font-extrabold">{stat.val}</p>
                </div>
              ))}
            </div>

            <div className="rounded-2xl bg-kwikz-white p-6 text-kwikz-navy shadow">
              <div className="mb-3 flex items-center gap-2 font-display text-lg font-extrabold uppercase">
                <Activity className="h-5 w-5" aria-hidden="true" />
                {t.admin.publishChecksTitle}
              </div>
              <div className="space-y-2 text-sm">
                <p className="flex items-center gap-2 font-bold">
                  {overview.poolHealth.draft.ok ? (
                    <CheckCircle2 className="h-4 w-4 text-kwikz-navy" aria-hidden="true" />
                  ) : (
                    <XCircle className="h-4 w-4 text-kwikz-navy" aria-hidden="true" />
                  )}
                  Draft XI Capacities: {overview.poolHealth.draft.ok ? "OK" : overview.poolHealth.draft.errors.join("; ")}
                </p>
                <p className="flex items-center gap-2 font-bold">
                  {overview.poolHealth.quiz.ok ? (
                    <CheckCircle2 className="h-4 w-4 text-kwikz-navy" aria-hidden="true" />
                  ) : (
                    <XCircle className="h-4 w-4 text-kwikz-navy" aria-hidden="true" />
                  )}
                  Quiz Pools (&ge;20 / league x theme): {overview.poolHealth.quiz.ok ? "OK" : overview.poolHealth.quiz.errors.join("; ")}
                </p>
              </div>
            </div>
          </div>
        )}

        {/* PLAYERS */}
        {tab === "players" && (
          <div className="overflow-x-auto rounded-2xl bg-kwikz-white text-kwikz-navy shadow-xl">
            <table className="w-full text-start text-xs">
              <thead className="border-b border-[var(--kwikz-navy-12)] bg-[var(--kwikz-navy-04)] font-extrabold uppercase">
                <tr>
                  <th className="px-4 py-3 text-start">Player</th>
                  <th className="px-4 py-3 text-start">Club</th>
                  <th className="px-4 py-3 text-start">Pos / Rating</th>
                  <th className="px-4 py-3 text-start">Status</th>
                  <th className="px-4 py-3 text-end">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--kwikz-navy-08)]">
                {players.map((row) => (
                  <tr key={row.id}>
                    <td className="px-4 py-2.5 font-bold">
                      {row.players?.canonical_name_fr ?? row.players?.slug}
                    </td>
                    <td className="px-4 py-2.5">{row.clubs?.name_fr}</td>
                    <td className="px-4 py-2.5 font-bold">
                      {row.players?.primary_position} • {row.rating}
                    </td>
                    <td className="px-4 py-2.5 uppercase font-bold">{row.status}</td>
                    <td className="px-4 py-2.5 text-end">
                      {row.players && (
                        <button
                          type="button"
                          onClick={() =>
                            updatePlayerStatus(
                              row.players!.id,
                              row.status === "published" ? "archived" : "published"
                            )
                          }
                          className="rounded-lg border border-[var(--kwikz-navy-20)] px-2.5 py-1 font-bold hover:bg-[var(--kwikz-navy-06)]"
                        >
                          {row.status === "published" ? "Archive" : "Publish"}
                        </button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {/* QUESTIONS */}
        {tab === "questions" && (
          <div className="overflow-x-auto rounded-2xl bg-kwikz-white text-kwikz-navy shadow-xl">
            <table className="w-full text-start text-xs">
              <thead className="border-b border-[var(--kwikz-navy-12)] bg-[var(--kwikz-navy-04)] font-extrabold uppercase">
                <tr>
                  <th className="px-4 py-3 text-start">League / Theme</th>
                  <th className="px-4 py-3 text-start">Prompt (FR)</th>
                  <th className="px-4 py-3 text-start">Diff</th>
                  <th className="px-4 py-3 text-start">Status</th>
                  <th className="px-4 py-3 text-end">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--kwikz-navy-08)]">
                {questions.map((q) => {
                  const frText =
                    q.quiz_question_translations.find((tr) => tr.locale === "fr")
                      ?.prompt_text ?? q.slug ?? q.id;
                  return (
                    <tr key={q.id}>
                      <td className="px-4 py-2.5 font-bold">
                        {q.league_id} / {q.theme}
                      </td>
                      <td className="max-w-md px-4 py-2.5 truncate">{frText}</td>
                      <td className="px-4 py-2.5">{q.difficulty}/5</td>
                      <td className="px-4 py-2.5 font-bold uppercase">{q.status}</td>
                      <td className="px-4 py-2.5 text-end">
                        <button
                          type="button"
                          onClick={() =>
                            updateQuestionStatus(
                              q.id,
                              q.status === "published" ? "archived" : "published"
                            )
                          }
                          className="rounded-lg border border-[var(--kwikz-navy-20)] px-2.5 py-1 font-bold hover:bg-[var(--kwikz-navy-06)]"
                        >
                          {q.status === "published" ? "Archive" : "Publish"}
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}

        {/* IMPORT */}
        {tab === "import" && (
          <div className="space-y-4 rounded-2xl bg-kwikz-white p-6 text-kwikz-navy shadow-xl">
            <div className="flex items-center gap-2 font-display text-lg font-extrabold uppercase">
              <FileSpreadsheet className="h-5 w-5" aria-hidden="true" />
              {t.admin.importPreviewTitle}
            </div>
            <div className="flex gap-2">
              {(["json", "csv"] as const).map((fmt) => (
                <button
                  key={fmt}
                  type="button"
                  onClick={() => setImportFormat(fmt)}
                  className={`rounded-xl px-4 py-1.5 text-xs font-extrabold uppercase ${
                    importFormat === fmt
                      ? "bg-kwikz-navy text-kwikz-white"
                      : "border border-[var(--kwikz-navy-20)]"
                  }`}
                >
                  {fmt}
                </button>
              ))}
            </div>
            <textarea
              rows={8}
              value={importContent}
              onChange={(e) => setImportContent(e.target.value)}
              placeholder='[{"leagueId":"ligue-1","theme":"recent","difficulty":2,...}]'
              className="w-full rounded-xl border border-[var(--kwikz-navy-20)] p-3 font-mono text-xs"
            />
            <div className="flex flex-wrap gap-3">
              <button
                type="button"
                onClick={() => runImport("preview")}
                className="rounded-xl border border-kwikz-navy px-4 py-2 text-xs font-extrabold"
              >
                {t.admin.importPreviewTitle}
              </button>
              {importPreview && importPreview.errorCount === 0 && importPreview.validCount > 0 && (
                <button
                  type="button"
                  onClick={() => runImport("commit")}
                  className="rounded-xl bg-kwikz-mint px-5 py-2 text-xs font-extrabold text-kwikz-navy"
                >
                  {t.admin.confirmImport} ({importPreview.validCount})
                </button>
              )}
            </div>
            {importPreview && (
              <div className="rounded-xl border border-[var(--kwikz-navy-15)] bg-[var(--kwikz-navy-04)] p-4 text-xs">
                <p className="font-bold">
                  Rows: {importPreview.totalRows} • Valid: {importPreview.validCount} • Errors:{" "}
                  {importPreview.errorCount}
                </p>
                {importPreview.errors.map((err) => (
                  <p key={err.row} className="mt-1 font-semibold">
                    Row #{err.row}: {err.message}
                  </p>
                ))}
              </div>
            )}
          </div>
        )}

        {/* USERS */}
        {tab === "users" && (
          <div className="space-y-4 rounded-2xl bg-kwikz-white p-6 text-kwikz-navy shadow-xl">
            <div className="flex items-center gap-2">
              <Users className="h-5 w-5" aria-hidden="true" />
              <div className="relative flex-1 max-w-sm">
                <Search className="pointer-events-none absolute start-3 top-2.5 h-4 w-4 text-[var(--kwikz-navy-50)]" aria-hidden="true" />
                <input
                  type="text"
                  value={userSearch}
                  onChange={(e) => setUserSearch(e.target.value)}
                  placeholder="Search username..."
                  className="w-full rounded-xl border border-[var(--kwikz-navy-20)] ps-9 pe-3 py-2 text-xs"
                />
              </div>
            </div>

            <div className="divide-y divide-[var(--kwikz-navy-10)]">
              {users.map((u) => (
                <div key={u.id} className="flex flex-wrap items-center justify-between gap-2 py-2.5 text-xs">
                  <div>
                    <span className="font-bold">{u.username_display}</span>
                    <span className="ms-2 rounded bg-[var(--kwikz-navy-08)] px-1.5 py-0.5 uppercase">
                      {u.status}
                    </span>
                  </div>
                  <div className="flex gap-2">
                    {u.status === "active" ? (
                      <button
                        type="button"
                        onClick={() =>
                          moderateUser({
                            action: "suspend",
                            userId: u.id,
                            reason: "Admin moderation",
                          })
                        }
                        className="rounded-lg border border-[var(--kwikz-navy-25)] px-2.5 py-1 font-bold"
                      >
                        Suspend
                      </button>
                    ) : (
                      <button
                        type="button"
                        onClick={() => moderateUser({ action: "restore", userId: u.id })}
                        className="rounded-lg bg-kwikz-mint px-2.5 py-1 font-extrabold text-kwikz-navy"
                      >
                        Restore
                      </button>
                    )}
                  </div>
                </div>
              ))}
            </div>

            {recentResults.length > 0 && (
              <div className="border-t border-[var(--kwikz-navy-12)] pt-4">
                <p className="mb-2 text-xs font-extrabold uppercase">Recent Results Moderation</p>
                {recentResults.slice(0, 10).map((r) => (
                  <div key={r.id} className="flex items-center justify-between py-1 text-xs">
                    <span>
                      {r.mode} • {r.score_numeric}/{r.max_score}{" "}
                      {r.is_invalidated ? "(INVALIDATED)" : ""}
                    </span>
                    {!r.is_invalidated && (
                      <button
                        type="button"
                        onClick={() =>
                          moderateUser({
                            action: "invalidate_result",
                            resultId: r.id,
                            reason: "Admin score audit",
                          })
                        }
                        className="rounded border border-[var(--kwikz-navy-20)] px-2 py-0.5 font-bold"
                      >
                        Invalidate
                      </button>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {/* AUDIT */}
        {tab === "audit" && overview && (
          <div className="overflow-x-auto rounded-2xl bg-kwikz-white text-kwikz-navy shadow-xl">
            <table className="w-full text-start text-xs">
              <thead className="border-b border-[var(--kwikz-navy-12)] bg-[var(--kwikz-navy-04)] font-extrabold uppercase">
                <tr>
                  <th className="px-4 py-3 text-start">Time (UTC)</th>
                  <th className="px-4 py-3 text-start">Action</th>
                  <th className="px-4 py-3 text-start">Target</th>
                  <th className="px-4 py-3 text-start">Outcome</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--kwikz-navy-08)]">
                {overview.auditLogs.map((l) => (
                  <tr key={l.id}>
                    <td className="px-4 py-2">{l.created_at.slice(0, 19)}Z</td>
                    <td className="px-4 py-2 font-bold">{l.action}</td>
                    <td className="px-4 py-2">
                      {l.target_type}:{l.target_id.slice(0, 12)}
                    </td>
                    <td className="px-4 py-2 uppercase font-bold">{l.outcome}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
