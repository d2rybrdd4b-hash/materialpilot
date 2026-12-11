import type { Metadata, Viewport } from "next";
import "./globals.css";
import { AppShell } from "@/components/app-shell";
import { asset } from "@/components/paths";

export const metadata: Metadata = {
  title: { default: "MaterialPilot – Dein Material. Dein Preisvorteil.", template: "%s · MaterialPilot" },
  description: "Vergleich von Metallhalbzeugen (Stahl, Edelstahl, Aluminium, Guss) über mehrere Händler – Kauf direkt beim Originalhändler.",
  icons: { icon: asset("/assets/brand/favicon.svg"), apple: asset("/assets/app/icon-180.png") },
  manifest: asset("/manifest.webmanifest"),
  appleWebApp: { capable: true, title: "MaterialPilot", statusBarStyle: "default" },
  robots: { index: false, follow: false },
};

export const viewport: Viewport = { themeColor: "#17282B", width: "device-width", initialScale: 1 };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="de">
      <body>
        <AppShell>{children}</AppShell>
      </body>
    </html>
  );
}
