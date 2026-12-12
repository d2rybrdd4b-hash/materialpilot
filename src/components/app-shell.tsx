"use client";

import Link from "next/link";
import Image from "next/image";
import { usePathname } from "next/navigation";
import { Home, ListChecks, Scale, Building2, Settings, Tags, Radar, Send, Calculator } from "lucide-react";
import type { ReactNode } from "react";
import { cx } from "./ui";
import { asset } from "./paths";
import { CartBar } from "./platform/bits";

const NAV = [
  { href: "/", label: "Start", short: "Start", icon: Home },
  { href: "/preise", label: "Preisvergleich", short: "Preise", icon: Tags },
  { href: "/radar", label: "Lieferanten-Radar", short: "Radar", icon: Radar },
  { href: "/anfragen", label: "Anfragen & Bestellen", short: "Anfragen", icon: Send },
  { href: "/lieferanten", label: "Lieferanten", short: "Lieferanten", icon: Building2 },
  { href: "/projekt", label: "Projekt-Rechner", short: "Projekt", icon: Calculator },
  { href: "/sammelbestellung", label: "Sammelbestellung", short: "Sammel", icon: ListChecks },
  { href: "/vergleiche", label: "Vergleiche", short: "Vergleiche", icon: Scale },
  { href: "/einstellungen", label: "Einstellungen", short: "Einstellungen", icon: Settings },
];

function active(path: string, href: string) {
  return href === "/" ? path === "/" : path.startsWith(href);
}

export function AppShell({ children }: { children: ReactNode }) {
  const path = usePathname();
  return (
    <div className="min-h-dvh lg:grid lg:grid-cols-[232px_1fr]">
      <a href="#main" className="sr-only focus:not-sr-only focus:absolute focus:left-2 focus:top-2 focus:z-50 focus:rounded focus:bg-white focus:px-3 focus:py-2">
        Zum Inhalt springen
      </a>
      {/* Desktop-Navigation */}
      <aside className="no-print sticky top-0 hidden h-dvh flex-col bg-night text-white lg:flex">
        <Link href="/" className="flex items-center gap-2.5 px-5 py-5" aria-label="MaterialPilot Startseite">
          <Image src={asset("/assets/brand/logo-mark.svg")} alt="" width={34} height={34} priority />
          <span className="text-lg font-bold tracking-tight">
            Material<span className="text-[#9BCBC7]">Pilot</span>
          </span>
        </Link>
        <nav aria-label="Hauptnavigation" className="flex flex-1 flex-col gap-0.5 px-3">
          {NAV.map((n) => (
            <Link
              key={n.href}
              href={n.href}
              aria-current={active(path, n.href) ? "page" : undefined}
              className={cx(
                "flex items-center gap-3 rounded-md px-3 py-2.5 text-sm font-medium",
                active(path, n.href) ? "bg-petrol text-white" : "text-white/80 hover:bg-white/10 hover:text-white",
              )}
            >
              <n.icon size={18} aria-hidden />
              {n.label}
            </Link>
          ))}
        </nav>
        <div className="space-y-2 px-5 py-5 text-xs text-white/65">
          <p>Kauf immer direkt beim Originalhändler. MaterialPilot verkauft nicht.</p>
          <Link href="/rechtliches" className="underline hover:text-white">
            Impressum · Datenschutz · Hinweise
          </Link>
        </div>
      </aside>

      <div className="flex min-w-0 flex-col">
        {/* Mobile-Kopfzeile */}
        <header className="no-print sticky top-0 z-30 flex items-center justify-between border-b border-line bg-white/95 px-4 py-2.5 backdrop-blur lg:hidden">
          <Link href="/" className="flex items-center gap-2" aria-label="MaterialPilot Startseite">
            <Image src={asset("/assets/brand/logo-mark.svg")} alt="" width={28} height={28} priority />
            <span className="font-bold tracking-tight">
              Material<span className="text-petrol">Pilot</span>
            </span>
          </Link>
          <Link href="/einstellungen" className="rounded p-2 text-graphite hover:bg-paper" aria-label="Einstellungen">
            <Settings size={20} aria-hidden />
          </Link>
        </header>

        <main id="main" className="mx-auto w-full max-w-[1280px] flex-1 px-4 pb-28 pt-5 sm:px-6 lg:px-8 lg:pb-10 lg:pt-8">
          {children}
        </main>
        <CartBar />

        {/* Mobile-Navigation unten (5 Ziele) */}
        <nav aria-label="Hauptnavigation mobil" className="no-print fixed inset-x-0 bottom-0 z-30 grid grid-cols-5 border-t border-line bg-white pb-[env(safe-area-inset-bottom)] lg:hidden">
          {NAV.slice(0, 5).map((n) => (
            <Link
              key={n.href}
              href={n.href}
              aria-current={active(path, n.href) ? "page" : undefined}
              className={cx("flex flex-col items-center gap-0.5 py-2 text-[11px] font-medium", active(path, n.href) ? "text-petrol" : "text-muted")}
            >
              <n.icon size={20} aria-hidden />
              {n.short}
            </Link>
          ))}
        </nav>
      </div>
    </div>
  );
}
