import type { Viewport } from "next";
import "./globals.css";
import { AppShell } from "@/components/app-shell";
import { StaticRuntime } from "@/static/static-runtime";
import { metadata as baseMetadata } from "./layout";

export const metadata = baseMetadata;
export const viewport: Viewport = { themeColor: "#17282B", width: "device-width", initialScale: 1 };

// Statisches Hosting (GitHub Pages) kann keine Header setzen → CSP als Meta-Tag. 'wasm-unsafe-eval' nur für SQLite-WASM.
const CSP = [
  "default-src 'self'",
  "script-src 'self' 'unsafe-inline' 'wasm-unsafe-eval'",
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data: blob: https://tile.openstreetmap.org",
  "font-src 'self'",
  "connect-src 'self' https://nominatim.openstreetmap.org",
  "frame-src 'self' blob:",
  "object-src 'none'",
  "base-uri 'self'",
  "form-action 'self'",
].join("; ");

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="de">
      <head>
        <meta httpEquiv="Content-Security-Policy" content={CSP} />
        <meta name="referrer" content="no-referrer" />
      </head>
      <body>
        <AppShell>
          <StaticRuntime>{children}</StaticRuntime>
        </AppShell>
      </body>
    </html>
  );
}
