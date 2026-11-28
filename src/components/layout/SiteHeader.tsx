"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Menu, Shield, Trophy, User, WifiOff, X } from "lucide-react";
import { KwikzLogo } from "@/components/brand/KwikzLogo";
import { useKwikz } from "@/components/providers/KwikzContext";
import { SUPPORTED_LOCALES, type Locale } from "@/i18n/types";

const LOCALE_LABELS: Record<Locale, string> = {
  fr: "FR",
  en: "EN",
  ar: "AR",
};

export function SiteHeader() {
  const { locale, setLocale, t, user, isOnline } = useKwikz();
  const pathname = usePathname();
  const [mobileOpen, setMobileOpen] = useState(false);
  const [prevPath, setPrevPath] = useState(pathname);

  if (prevPath !== pathname) {
    setPrevPath(pathname);
    if (mobileOpen) setMobileOpen(false);
  }

  useEffect(() => {
    if (!mobileOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") setMobileOpen(false);
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [mobileOpen]);

  const navLinks = [
    { href: "/#modes", label: t.nav.play },
    { href: "/records", label: t.nav.records },
    { href: "/leaderboards", label: t.nav.leaderboards },
    { href: "/duel", label: t.nav.duel },
  ];

  return (
    <header className="sticky top-0 z-40 w-full border-b border-[var(--kwikz-navy-12)] bg-kwikz-white">
      <div className="mx-auto flex max-w-6xl items-center justify-between gap-3 px-4 py-2.5 sm:px-6">
        <Link
          href="/"
          className="inline-flex shrink-0 items-center rounded-lg focus-visible:outline-none"
          aria-label={t.meta.siteName}
        >
          <KwikzLogo size="nav" priority />
        </Link>

        {/* Desktop navigation */}
        <nav
          aria-label="Navigation principale"
          className="hidden items-center gap-1 md:flex"
        >
          {navLinks.map((item) => {
            const active =
              item.href !== "/#modes" && pathname.startsWith(item.href);
            return (
              <Link
                key={item.href}
                href={item.href}
                className={`kwikz-interactive whitespace-nowrap rounded-lg px-2.5 py-2 text-sm font-semibold lg:px-3 ${
                  active
                    ? "bg-kwikz-navy text-kwikz-white"
                    : "text-kwikz-navy hover:bg-[var(--kwikz-navy-06)]"
                }`}
              >
                {item.label}
              </Link>
            );
          })}
          {user?.role === "admin" && (
            <Link
              href="/admin"
              className={`kwikz-interactive inline-flex items-center gap-1.5 rounded-lg px-3 py-2 text-sm font-semibold ${
                pathname.startsWith("/admin")
                  ? "bg-kwikz-navy text-kwikz-white"
                  : "text-kwikz-navy hover:bg-[var(--kwikz-navy-06)]"
              }`}
            >
              <Shield className="h-4 w-4" aria-hidden="true" />
              {t.nav.admin}
            </Link>
          )}
        </nav>

        {/* Right controls: Language switcher + Account + Mobile toggle */}
        <div className="flex items-center gap-2">
          <div
            role="group"
            aria-label={t.nav.languageLabel}
            className="inline-flex rounded-lg border border-[var(--kwikz-navy-20)] bg-kwikz-white p-0.5"
          >
            {SUPPORTED_LOCALES.map((loc) => (
              <button
                key={loc}
                type="button"
                onClick={() => setLocale(loc)}
                aria-pressed={locale === loc}
                className={`kwikz-interactive rounded-md px-2 py-1 text-xs font-bold tracking-wide ${
                  locale === loc
                    ? "bg-kwikz-navy text-kwikz-white"
                    : "text-kwikz-navy hover:bg-[var(--kwikz-navy-06)]"
                }`}
              >
                {LOCALE_LABELS[loc]}
              </button>
            ))}
          </div>

          <div className="hidden items-center gap-2 sm:flex">
            {user ? (
              <Link
                href="/profile"
                className="kwikz-interactive inline-flex items-center gap-1.5 rounded-lg border border-[var(--kwikz-navy-20)] bg-kwikz-white px-3 py-1.5 text-sm font-semibold text-kwikz-navy hover:bg-[var(--kwikz-navy-06)]"
              >
                <User className="h-4 w-4" aria-hidden="true" />
                <span className="max-w-[110px] truncate">{user.username}</span>
              </Link>
            ) : (
              <Link
                href="/auth/login"
                className="kwikz-interactive inline-flex items-center gap-1.5 rounded-lg border border-[var(--kwikz-navy-20)] bg-kwikz-white px-3 py-1.5 text-sm font-semibold text-kwikz-navy hover:bg-[var(--kwikz-navy-06)]"
              >
                <User className="h-4 w-4" aria-hidden="true" />
                <span>{t.nav.signIn}</span>
              </Link>
            )}
          </div>

          <button
            type="button"
            onClick={() => setMobileOpen((prev) => !prev)}
            aria-expanded={mobileOpen}
            aria-controls="mobile-nav-drawer"
            aria-label={mobileOpen ? t.nav.menuClose : t.nav.menuOpen}
            className="kwikz-interactive inline-flex h-10 w-10 items-center justify-center rounded-lg border border-[var(--kwikz-navy-20)] text-kwikz-navy hover:bg-[var(--kwikz-navy-06)] md:hidden"
          >
            {mobileOpen ? (
              <X className="h-5 w-5" aria-hidden="true" />
            ) : (
              <Menu className="h-5 w-5" aria-hidden="true" />
            )}
          </button>
        </div>
      </div>

      {/* Mobile collapsible navigation drawer */}
      {mobileOpen && (
        <nav
          id="mobile-nav-drawer"
          aria-label="Menu mobile"
          className="border-t border-[var(--kwikz-navy-12)] bg-kwikz-white px-4 py-3 md:hidden"
        >
          <div className="flex flex-col gap-1.5">
            {navLinks.map((item) => (
              <Link
                key={item.href}
                href={item.href}
                className="kwikz-interactive flex items-center justify-between rounded-lg px-3 py-2.5 text-sm font-semibold text-kwikz-navy hover:bg-[var(--kwikz-navy-06)]"
              >
                <span>{item.label}</span>
                {item.href === "/leaderboards" && (
                  <Trophy className="h-4 w-4 opacity-70" aria-hidden="true" />
                )}
              </Link>
            ))}

            {user?.role === "admin" && (
              <Link
                href="/admin"
                className="kwikz-interactive flex items-center gap-2 rounded-lg px-3 py-2.5 text-sm font-semibold text-kwikz-navy hover:bg-[var(--kwikz-navy-06)]"
              >
                <Shield className="h-4 w-4" aria-hidden="true" />
                <span>{t.nav.admin}</span>
              </Link>
            )}

            <div className="mt-1 border-t border-[var(--kwikz-navy-12)] pt-2">
              {user ? (
                <Link
                  href="/profile"
                  className="kwikz-interactive flex items-center gap-2 rounded-lg bg-kwikz-navy px-3 py-2.5 text-sm font-semibold text-kwikz-white"
                >
                  <User className="h-4 w-4" aria-hidden="true" />
                  <span>{user.username} — {t.nav.profile}</span>
                </Link>
              ) : (
                <div className="grid grid-cols-2 gap-2">
                  <Link
                    href="/auth/login"
                    className="kwikz-interactive rounded-lg border border-[var(--kwikz-navy-20)] px-3 py-2.5 text-center text-sm font-semibold text-kwikz-navy"
                  >
                    {t.nav.signIn}
                  </Link>
                  <Link
                    href="/auth/register"
                    className="kwikz-interactive rounded-lg bg-kwikz-mint px-3 py-2.5 text-center text-sm font-bold text-kwikz-navy"
                  >
                    {t.nav.signUp}
                  </Link>
                </div>
              )}
            </div>
          </div>
        </nav>
      )}

      {/* Offline network notice */}
      {!isOnline && (
        <div
          role="status"
          aria-live="polite"
          className="flex items-center justify-center gap-2 bg-kwikz-navy px-4 py-2 text-xs font-medium text-kwikz-white"
        >
          <WifiOff className="h-4 w-4 shrink-0 text-kwikz-mint" aria-hidden="true" />
          <span>{t.common.offlineWarning}</span>
        </div>
      )}
    </header>
  );
}
