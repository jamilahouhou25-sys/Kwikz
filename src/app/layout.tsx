import type { Metadata, Viewport } from "next";
import { Barlow_Condensed, Cairo, Plus_Jakarta_Sans } from "next/font/google";
import "./globals.css";
import { KwikzProvider } from "@/components/providers/KwikzContext";
import { SiteFooter } from "@/components/layout/SiteFooter";
import { SiteHeader } from "@/components/layout/SiteHeader";
import { getDirection } from "@/i18n/types";
import { getCurrentUserSummary, getInitialLocale } from "@/lib/auth/session";

const plusJakarta = Plus_Jakarta_Sans({
  subsets: ["latin"],
  weight: ["400", "500", "600", "700", "800"],
  variable: "--font-latin",
  display: "swap",
});

const barlowCondensed = Barlow_Condensed({
  subsets: ["latin"],
  weight: ["600", "700", "800"],
  variable: "--font-display-latin",
  display: "swap",
});

const cairo = Cairo({
  subsets: ["arabic", "latin"],
  weight: ["400", "500", "600", "700", "800"],
  variable: "--font-arabic",
  display: "swap",
});

export const metadata: Metadata = {
  title: {
    default: "Kwikz — Culture football interactive",
    template: "%s | Kwikz",
  },
  description:
    "Teste ta culture foot : devine les joueurs, compose ton onze idéal, réponds aux quiz des 5 grands championnats et défie tes amis.",
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  themeColor: "#0B1640",
};

export default async function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  const [initialLocale, initialUser] = await Promise.all([
    getInitialLocale(),
    getCurrentUserSummary(),
  ]);

  const effectiveLocale = initialUser?.preferredLocale ?? initialLocale;
  const dir = getDirection(effectiveLocale);

  return (
    <html
      lang={effectiveLocale}
      dir={dir}
      data-reduced-motion={initialUser?.reducedMotionPref ? "true" : "false"}
      className={`${plusJakarta.variable} ${barlowCondensed.variable} ${cairo.variable}`}
    >
      <body className="flex min-h-dvh flex-col bg-kwikz-white text-kwikz-navy antialiased">
        <KwikzProvider initialLocale={effectiveLocale} initialUser={initialUser}>
          <SiteHeader />
          <main className="flex-1">{children}</main>
          <SiteFooter />
        </KwikzProvider>
      </body>
    </html>
  );
}
