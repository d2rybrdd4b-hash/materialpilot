import { db } from "@/server/db/client";

export const dynamic = "force-dynamic";

/** Gesundheitsprüfung für Hoster (ohne Zugangsschutz, gibt keine Daten preis). */
export function GET() {
  try {
    db().$client.prepare("SELECT 1").get();
    return Response.json({ ok: true });
  } catch {
    return Response.json({ ok: false }, { status: 503 });
  }
}
