/**
 * Prüft externe Händlerlinks: nur https, keine Zugangsdaten in der URL, kein Port-Trick.
 * Gibt die normalisierte URL und den sichtbaren Zielhost zurück – oder null.
 */
export function safeExternalUrl(raw: string | null | undefined): { href: string; host: string } | null {
  if (!raw) return null;
  let u: URL;
  try {
    u = new URL(raw.trim());
  } catch {
    return null;
  }
  if (u.protocol !== "https:") return null;
  if (u.username || u.password) return null;
  if (u.port && u.port !== "443") return null;
  if (!/^[a-z0-9.-]+\.[a-z]{2,}$/i.test(u.hostname)) return null; // keine IPs/localhost
  return { href: u.toString(), host: u.hostname.replace(/^www\./, "") };
}
