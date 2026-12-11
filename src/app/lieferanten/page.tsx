import type { Metadata } from "next";
import { getSettings, listSuppliers } from "@/server/repo";
import { SupplierDirectory } from "@/components/supplier-directory";
import { Notice } from "@/components/ui";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Lieferanten" };

export default function Page() {
  return (
    <div className="space-y-5">
      <header>
        <h1 className="text-2xl">Lieferanten</h1>
        <p className="text-sm text-muted">Registry der Händlerkandidaten und ihres Anbindungsstatus – als Liste oder Radar um Ihren Lieferort. Keine Logos, nur Name und Land.</p>
      </header>
      <Notice tone="warn" title="Ehrlicher Stand">
        Kein realer Händler ist derzeit automatisch angebunden. „Nicht integriert“ oder „Login erforderlich“ heißt nicht „kein Material“. Preise echter Händler erfassen Sie im Vergleich unter „Eigene Angebote“.
      </Notice>
      <SupplierDirectory suppliers={listSuppliers()} settings={getSettings()} />
    </div>
  );
}
