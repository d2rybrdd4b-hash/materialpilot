import type { Metadata } from "next";
import Link from "next/link";
import { listRequests } from "@/server/repo";
import { DATA_MODE_LABEL } from "@/domain/offer/types";
import { Badge, Card } from "@/components/ui";
import { fmtDateTime, lineTitle } from "@/components/format";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Vergleiche" };

export default function Page() {
  const items = listRequests();
  return (
    <div className="space-y-5">
      <header>
        <h1 className="text-2xl">Vergleiche</h1>
        <p className="text-sm text-muted">Gespeicherte Anfragen mit ihren Angeboten. Daten liegen nur in Ihrer lokalen Datenbank.</p>
      </header>
      {items.length === 0 ? (
        <Card className="p-6 text-sm">
          Noch keine Vergleiche. <Link href="/" className="text-petrol-dark underline">Material suchen</Link> oder eine <Link href="/sammelbestellung" className="text-petrol-dark underline">Sammelbestellung</Link> anlegen.
        </Card>
      ) : (
        <ul className="grid gap-3 md:grid-cols-2">
          {items.map((r) => (
            <li key={r.id}>
              <Link href={`/vergleiche/${r.id}`} className="block rounded-lg border border-line bg-white p-4 hover:border-petrol" data-testid="request-item">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h2 className="text-base">{r.name}</h2>
                  <Badge tone={r.dataMode === "DEMO" ? "demo" : r.dataMode === "MANUAL" ? "info" : "warn"}>{DATA_MODE_LABEL[r.dataMode]}</Badge>
                </div>
                <p className="mt-1 truncate text-sm text-muted">{r.lines.map(lineTitle).join(" · ")}</p>
                <p className="mt-1 text-xs text-muted">{r.lines.length} Position(en) · zuletzt geändert {fmtDateTime(r.updatedAt)} · {r.delivery.postcode} {r.delivery.city}</p>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
