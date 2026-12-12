import type { NextConfig } from "next";

const isDev = process.env.NODE_ENV !== "production";

// Strikte Content-Security-Policy: keine externen Skripte, Bilder oder Verbindungen.
// MaterialPilot lädt im Browser nichts von Händlerseiten; Links öffnen nur in neuem Tab.
const csp = [
  "default-src 'self'",
  `script-src 'self' 'unsafe-inline'${isDev ? " 'unsafe-eval'" : ""}`,
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data: blob: https://tile.openstreetmap.org",
  "font-src 'self'",
  "connect-src 'self' https://nominatim.openstreetmap.org" + (isDev ? " ws:" : ""),
  "frame-src 'self' blob:",
  "object-src 'self' blob:",
  "base-uri 'self'",
  "form-action 'self'",
  "frame-ancestors 'none'",
].join("; ");

/**
 * MP_STATIC=1 → Browser-Version für kostenloses statisches Hosting (GitHub Pages, Cloudflare Pages, Netlify):
 * - nur *.static.tsx-Dateien sind Seiten/Layouts (route.ts und proxy.ts entfallen),
 * - API-Handler laufen im Browser, Datenbank = SQLite-WASM in IndexedDB,
 * - MP_BASE_PATH z. B. "/materialpilot" für https://<name>.github.io/materialpilot/.
 */
const isStatic = process.env.MP_STATIC === "1";
const basePath = process.env.MP_BASE_PATH ?? "";
if (basePath && !/^\/[A-Za-z0-9._-]+$/.test(basePath)) throw new Error(`MP_BASE_PATH ungültig: ${basePath}`);

const serverConfig: NextConfig = {
  reactStrictMode: true,
  poweredByHeader: false,
  serverExternalPackages: ["better-sqlite3"],
  async headers() {
    return [
      {
        source: "/:path*",
        headers: [
          { key: "Content-Security-Policy", value: csp },
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "Referrer-Policy", value: "no-referrer" },
          { key: "X-Frame-Options", value: "DENY" },
          { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=(self)" },
        ],
      },
    ];
  },
};

const staticConfig: NextConfig = {
  reactStrictMode: true,
  output: "export",
  distDir: ".next-static", // eigener Ordner: .next (Server-Version) bleibt unberührt
  trailingSlash: true,
  basePath: basePath || undefined,
  images: { unoptimized: true },
  pageExtensions: ["static.tsx"],
  env: { NEXT_PUBLIC_STATIC: "1", NEXT_PUBLIC_BASE_PATH: basePath },
  turbopack: {
    resolveAlias: {
      "@/server/server-guard": "./src/static/empty.ts",
      "@/server/db/client": "./src/static/db-client.ts",
      "@/server/net/safe-fetch": "./src/static/safe-fetch.ts",
    },
  },
};

export default isStatic ? staticConfig : serverConfig;
