// Liefert ./out wie GitHub Pages aus (unter MP_BASE_PATH, Standard "/materialpilot"). Nur für lokale Tests.
import http from "node:http";
import fs from "node:fs";
import path from "node:path";

const root = path.resolve("out");
const base = process.env.MP_BASE_PATH ?? "/materialpilot";
const port = Number(process.env.PORT ?? 3300);
const TYPES = { ".html": "text/html; charset=utf-8", ".js": "text/javascript", ".css": "text/css", ".json": "application/json", ".txt": "text/plain; charset=utf-8", ".svg": "image/svg+xml", ".webp": "image/webp", ".png": "image/png", ".wasm": "application/wasm", ".ico": "image/x-icon", ".webmanifest": "application/manifest+json" };

http
  .createServer((req, res) => {
    const url = new URL(req.url ?? "/", "http://x");
    let p = decodeURIComponent(url.pathname);
    if (base && !p.startsWith(base)) return void res.writeHead(302, { Location: `${base}/` }).end();
    p = p.slice(base.length) || "/";
    let file = path.resolve(root, `.${p}`);
    if (!file.startsWith(root)) return void res.writeHead(403).end();
    if (fs.existsSync(file) && fs.statSync(file).isDirectory()) file = path.join(file, "index.html");
    if (!fs.existsSync(file)) file = path.join(root, "404.html");
    res.writeHead(file.endsWith("404.html") && !p.endsWith("404.html") ? 404 : 200, { "Content-Type": TYPES[path.extname(file)] ?? "application/octet-stream" });
    fs.createReadStream(file).pipe(res);
  })
  .listen(port, () => console.log(`Browser-Version: http://localhost:${port}${base}/`));
