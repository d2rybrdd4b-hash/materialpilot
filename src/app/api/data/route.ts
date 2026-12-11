import { deleteAllUserData, exportAll } from "@/server/repo";
import { handle } from "@/server/http";

export const dynamic = "force-dynamic";

/** Export aller lokal gespeicherten Nutzerdaten als JSON-Download. */
export function GET() {
  return handle(() =>
    new Response(JSON.stringify(exportAll(), null, 2), {
      headers: {
        "Content-Type": "application/json; charset=utf-8",
        "Content-Disposition": `attachment; filename="materialpilot-export-${new Date().toISOString().slice(0, 10)}.json"`,
        "Cache-Control": "no-store",
      },
    }),
  );
}

export function DELETE(req: Request) {
  return handle(() => {
    if (req.headers.get("x-confirm-delete") !== "ALLE-DATEN-LOESCHEN") return new Response("Bestätigung fehlt", { status: 400 });
    deleteAllUserData();
    return new Response(JSON.stringify({ ok: true }), { headers: { "Content-Type": "application/json" } });
  });
}
