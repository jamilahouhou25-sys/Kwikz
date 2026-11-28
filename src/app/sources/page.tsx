import React from "react";
import Link from "next/link";
import { CLUB_CATALOG, PLAYER_CATALOG, QUIZ_QUESTIONS } from "@/lib/data/catalog";

export default function SourcesPage() {
  return (
    <div className="bg-kwikz-white py-10 text-kwikz-navy">
      <div className="mx-auto max-w-5xl px-4 sm:px-6">
        <Link
          href="/"
          className="text-xs font-bold underline hover:opacity-80"
        >
          ← Kwikz
        </Link>
        <h1 className="mt-4 font-display text-3xl font-extrabold sm:text-4xl">
          Sources, notes et licences / Sources & Licenses
        </h1>
        <p className="mt-3 text-sm leading-relaxed text-[var(--kwikz-navy-80)]">
          Kwikz utilise uniquement des portraits de footballeurs et des écussons de clubs
          vérifiés sur Wikimedia Commons (licences libres CC0, CC-BY, CC-BY-SA ou Domaine Public).
          Aucune image non libre (« fair use ») ni illustration inventée n&apos;est utilisée.
          Le détail exhaustif des attributions est maintenu dans <code>docs/SOURCES.md</code>.
        </p>

        <div className="mt-6 grid grid-cols-1 gap-4 sm:grid-cols-3">
          <div className="rounded-2xl border border-[var(--kwikz-navy-12)] bg-[var(--kwikz-navy-06)] p-4">
            <div className="font-display text-3xl font-black">{PLAYER_CATALOG.length}</div>
            <div className="text-xs font-bold">Portraits vérifiés</div>
          </div>
          <div className="rounded-2xl border border-[var(--kwikz-navy-12)] bg-[var(--kwikz-navy-06)] p-4">
            <div className="font-display text-3xl font-black">{CLUB_CATALOG.length}</div>
            <div className="text-xs font-bold">Écussons domaine public</div>
          </div>
          <div className="rounded-2xl border border-[var(--kwikz-navy-12)] bg-[var(--kwikz-navy-06)] p-4">
            <div className="font-display text-3xl font-black">{QUIZ_QUESTIONS.length}</div>
            <div className="text-xs font-bold">Questions sourcées FR/EN/AR</div>
          </div>
        </div>

        <h2 className="mt-8 font-display text-2xl font-extrabold">
          Écussons de clubs ({CLUB_CATALOG.length})
        </h2>
        <div className="mt-3 overflow-x-auto rounded-xl border border-[var(--kwikz-navy-12)]">
          <table className="w-full text-start text-xs">
            <thead className="bg-[var(--kwikz-navy-06)] font-bold">
              <tr>
                <th className="px-3 py-2 text-start">Club</th>
                <th className="px-3 py-2 text-start">Période</th>
                <th className="px-3 py-2 text-start">Licence</th>
                <th className="px-3 py-2 text-start">Source</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--kwikz-navy-12)]">
              {CLUB_CATALOG.map((c) => (
                <tr key={c.id}>
                  <td className="px-3 py-2 font-bold">{c.name.fr}</td>
                  <td className="px-3 py-2">{c.periodLabel}</td>
                  <td className="px-3 py-2">{c.crestLicense}</td>
                  <td className="px-3 py-2">
                    <a
                      href={c.crestSourceUrl}
                      target="_blank"
                      rel="noreferrer"
                      className="underline"
                    >
                      Wikimedia Commons
                    </a>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        <h2 className="mt-8 font-display text-2xl font-extrabold">
          Portraits et notes des joueurs ({PLAYER_CATALOG.length})
        </h2>
        <div className="mt-3 overflow-x-auto rounded-xl border border-[var(--kwikz-navy-12)]">
          <table className="w-full text-start text-xs">
            <thead className="bg-[var(--kwikz-navy-06)] font-bold">
              <tr>
                <th className="px-3 py-2 text-start">Joueur</th>
                <th className="px-3 py-2 text-start">Club / Saison</th>
                <th className="px-3 py-2 text-start">Note</th>
                <th className="px-3 py-2 text-start">Licence & Attribution</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--kwikz-navy-12)]">
              {PLAYER_CATALOG.map((p) => (
                <tr key={p.cardId}>
                  <td className="px-3 py-2 font-bold">{p.name.fr}</td>
                  <td className="px-3 py-2">
                    {p.clubName.fr} ({p.seasonLabel})
                  </td>
                  <td className="px-3 py-2 tabular-nums font-bold">{p.rating}/99</td>
                  <td className="px-3 py-2">
                    <a
                      href={p.photoSourceUrl}
                      target="_blank"
                      rel="noreferrer"
                      className="underline"
                    >
                      {p.photoLicense}
                    </a>{" "}
                    — {p.photoAttribution}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
