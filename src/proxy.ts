import { NextResponse, type NextRequest } from "next/server";

/**
 * Optionaler Zugangsschutz für den Betrieb unter einer öffentlichen Adresse.
 * Aktiv, sobald APP_PASSWORD gesetzt ist (Benutzername: APP_USER, Standard „materialpilot“).
 * Die App hat keine Benutzerverwaltung – ohne Schutz kann jede Person mit der Adresse alle Daten sehen und löschen.
 */
function safeEqual(a: string, b: string): boolean {
  let diff = a.length ^ b.length;
  for (let i = 0; i < Math.max(a.length, b.length); i++) diff |= (a.charCodeAt(i) || 0) ^ (b.charCodeAt(i) || 0);
  return diff === 0;
}

export function proxy(request: NextRequest) {
  const password = process.env.APP_PASSWORD;
  if (!password) return NextResponse.next();
  const user = process.env.APP_USER || "materialpilot";
  const header = request.headers.get("authorization") ?? "";
  if (header.startsWith("Basic ")) {
    try {
      const [u, ...rest] = atob(header.slice(6)).split(":");
      if (safeEqual(u ?? "", user) && safeEqual(rest.join(":"), password)) return NextResponse.next();
    } catch {
      // ungültige Kodierung → wie falsche Zugangsdaten behandeln
    }
  }
  return new NextResponse("Anmeldung erforderlich", {
    status: 401,
    headers: { "WWW-Authenticate": 'Basic realm="MaterialPilot", charset="UTF-8"' },
  });
}

export const config = {
  matcher: "/((?!favicon\\.ico$|api/health$).*)",
};
