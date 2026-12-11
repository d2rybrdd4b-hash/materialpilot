import type { Settings } from "@/domain/request";
import type { Supplier } from "@/domain/supplier";
import { SupplierDirectory } from "@/components/supplier-directory";
import { Notice } from "@/components/ui";

export function LieferantenPage({ suppliers, settings }: { suppliers: Supplier[]; settings: Settings }) {
  return (
    <div className="space-y-5">
      <header>
        <h1 className="text-2xl">Lieferanten</h1>
        <p className="text-sm text-muted">Registry der Händlerkandidaten und ihres Anbindungsstatus – als Liste oder Radar um Ihren Lieferort. Keine Logos, nur Name und Land.</p>
      </header>
      <Notice tone="warn" title="Ehrlicher Stand">
        Kein realer Händler ist derzeit automatisch angebunden. „Nicht integriert“ oder „Login erforderlich“ heißt nicht „kein Material“. Preise echter Händler erfassen Sie im Vergleich unter „Eigene Angebote“.
      </Notice>
      <SupplierDirectory suppliers={suppliers} settings={settings} />
    </div>
  );
}
