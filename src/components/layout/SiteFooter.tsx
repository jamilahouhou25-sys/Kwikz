"use client";

import React from "react";
import Link from "next/link";
import { KwikzLogo } from "@/components/brand/KwikzLogo";
import { useKwikz } from "@/components/providers/KwikzContext";

export function SiteFooter() {
  const { t } = useKwikz();

  return (
    <footer className="border-t border-[var(--kwikz-white-14)] bg-kwikz-navy text-kwikz-white">
      <div className="mx-auto flex max-w-6xl flex-col items-start justify-between gap-6 px-4 py-8 sm:flex-row sm:items-center sm:px-6">
        <div className="flex flex-col gap-2">
          <KwikzLogo size="badge" onDarkSurface />
          <p className="text-xs text-[var(--kwikz-white-80)]">
            {t.meta.tagline} • #0B1640 / #FFFFFF / #3DDC97
          </p>
        </div>

        <nav
          aria-label="Pied de page"
          className="flex flex-wrap items-center gap-x-5 gap-y-2 text-xs font-medium text-[var(--kwikz-white-92)]"
        >
          <Link href="/records" className="hover:underline">
            {t.nav.records}
          </Link>
          <Link href="/leaderboards" className="hover:underline">
            {t.nav.leaderboards}
          </Link>
          <Link href="/duel" className="hover:underline">
            {t.nav.duel}
          </Link>
          <Link href="/sources" className="hover:underline">
            {t.legal.sourcesTitle}
          </Link>
          <Link href="/legal/privacy" className="hover:underline">
            {t.legal.privacyTitle}
          </Link>
          <Link href="/legal/terms" className="hover:underline">
            {t.legal.termsTitle}
          </Link>
        </nav>
      </div>
    </footer>
  );
}
