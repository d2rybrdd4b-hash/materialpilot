"use client";

/**
 * Seiten der Browser-Version. Sie lesen dieselben Repository-Funktionen wie die Server-Seiten –
 * hier aus der Browser-Datenbank (StaticRuntime lädt sie, bevor eine Seite gerendert wird).
 */
import { Suspense } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { SearchHome } from "@/components/search-home";
import { BulkOrder } from "@/components/bulk-order";
import { CompareView } from "@/components/compare/compare-view";
import { LieferantenPage } from "@/components/pages/lieferanten";
import { EinstellungenPage } from "@/components/pages/einstellungen";
import { VergleichePage } from "@/components/pages/vergleiche";
import { countObservations, getRequest, getSettings, latestRun, listManualOffers, listQuotes, listRequests, listSuppliers } from "@/server/repo";

const STATIC_FLAGS = { pro: false, researchFetch: false };

export function StaticHome() {
  return <SearchHome settings={getSettings()} />;
}

function Sammel() {
  const id = useSearchParams().get("id");
  return <BulkOrder settings={getSettings()} editId={id && /^[0-9a-f-]{36}$/.test(id) ? id : null} />;
}
export function StaticSammel() {
  return <Suspense><Sammel /></Suspense>;
}

export function StaticVergleiche() {
  return <VergleichePage items={listRequests()} />;
}

function Compare() {
  const sp = useSearchParams();
  const id = sp.get("id") ?? "";
  const request = getRequest(id);
  if (!request) {
    return (
      <div className="space-y-3 py-10">
        <h1 className="text-2xl">Vergleich nicht gefunden</h1>
        <p className="text-sm text-muted">Dieser Vergleich existiert in diesem Browser nicht (Daten liegen nur lokal).</p>
        <Link href="/vergleiche" className="text-petrol-dark underline">Zu den Vergleichen</Link>
      </div>
    );
  }
  return (
    <CompareView
      key={id}
      request={request}
      manualOffers={listManualOffers(id)}
      quotes={listQuotes(id)}
      suppliers={listSuppliers()}
      runs={{ DEMO: latestRun(id, "DEMO"), RESEARCH: latestRun(id, "RESEARCH") }}
      settings={getSettings()}
      autoStart={sp.get("start") === "1"}
    />
  );
}
export function StaticCompare() {
  return <Suspense><Compare /></Suspense>;
}

export function StaticLieferanten() {
  return <LieferantenPage suppliers={listSuppliers()} settings={getSettings()} />;
}

export function StaticEinstellungen() {
  return <EinstellungenPage settings={getSettings()} flags={STATIC_FLAGS} stats={{ requests: listRequests().length, observations: countObservations() }} />;
}
