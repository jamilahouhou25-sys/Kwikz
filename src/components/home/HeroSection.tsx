"use client";

import React from "react";
import { ArrowDown } from "lucide-react";
import { KwikzLogo } from "@/components/brand/KwikzLogo";
import { useKwikz } from "@/components/providers/KwikzContext";

export function HeroSection() {
  const { t, reducedMotion } = useKwikz();

  const handleScrollToModes = () => {
    const el = document.getElementById("modes");
    if (el) {
      el.scrollIntoView({ behavior: reducedMotion ? "auto" : "smooth" });
    }
  };

  return (
    <section
      aria-labelledby="kwikz-hero-desc"
      className="relative bg-kwikz-white text-kwikz-navy"
    >
      <div className="mx-auto flex max-w-4xl flex-col items-center px-4 pt-6 pb-8 text-center sm:px-6 sm:pt-10 sm:pb-12">
        <div className="kwikz-animate-in">
          <KwikzLogo size="hero" priority />
        </div>

        <p
          id="kwikz-hero-desc"
          className="kwikz-animate-in mt-4 max-w-2xl text-base font-medium leading-relaxed text-kwikz-navy sm:mt-5 sm:text-lg md:text-xl"
        >
          {t.hero.description}
        </p>

        <div className="mt-6 flex flex-col items-center gap-2.5 sm:mt-7">
          <button
            type="button"
            onClick={handleScrollToModes}
            data-testid="hero-play-cta"
            className="kwikz-interactive inline-flex min-h-[48px] items-center justify-center gap-2.5 rounded-xl bg-kwikz-mint px-7 py-3 text-base font-extrabold text-kwikz-navy shadow-sm hover:bg-kwikz-mint-hover active:bg-kwikz-mint-active sm:text-lg"
          >
            <span>{t.hero.cta}</span>
            <ArrowDown className="h-5 w-5" aria-hidden="true" />
          </button>
          <span className="text-xs font-semibold tracking-wide text-[var(--kwikz-navy-65)]">
            {t.hero.stadiumNote}
          </span>
        </div>
      </div>

      {/* Diagonal slant matching the italic energy of the KWIKZ wordmark */}
      <div className="kwikz-hero-slant" aria-hidden="true" />
    </section>
  );
}
