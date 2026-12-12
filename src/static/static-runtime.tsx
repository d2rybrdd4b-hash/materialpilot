"use client";

import { useEffect, useState } from "react";
import { initBrowserDb, persistNow } from "./browser-db";
import { installApiShim } from "./api-router";
import { seedDemoRequests } from "@/server/seed";
import { BASE_PATH } from "@/components/paths";
import { Notice } from "@/components/ui";

/**
 * Browser-Version: lädt die lokale Datenbank, legt beim ersten Start zwei Demo-Vergleiche an
 * und leitet /api-Aufrufe an die eingebauten Handler. Erst danach werden die Seiten gerendert.
 */
export function StaticRuntime({ children }: { children: React.ReactNode }) {
  const [state, setState] = useState<"loading" | "ready" | "error">("loading");
  useEffect(() => {
    let alive = true;
    initBrowserDb()
      .then(async ({ fresh }) => {
        installApiShim(BASE_PATH);
        if (fresh) {
          seedDemoRequests();
          await persistNow();
        }
        if (alive) setState("ready");
      })
      .catch((e: unknown) => {
        console.error(e);
        if (alive) setState("error");
      });
    const onHide = () => void persistNow();
    window.addEventListener("pagehide", onHide);
    document.addEventListener("visibilitychange", onHide);
    return () => {
      alive = false;
      window.removeEventListener("pagehide", onHide);
      document.removeEventListener("visibilitychange", onHide);
    };
  }, []);

  if (state === "error") {
    return <Notice tone="err" title="Browser-Datenbank konnte nicht geladen werden">Bitte einen aktuellen Browser verwenden (WebAssembly und IndexedDB erforderlich).</Notice>;
  }
  if (state === "loading") return <p className="py-10 text-sm text-muted" role="status">Lokale Datenbank wird geladen …</p>;
  return (
    <>
      {children}
      <p className="mt-10 rounded-md border border-line bg-white px-3 py-2 text-xs text-muted" data-testid="static-banner">
        <strong className="text-graphite">Browser-Version:</strong> Alle Daten liegen nur in diesem Browser (Anfragen, eigene Preise, Vergleiche). Kein Konto, kein Server –
        Anfragen gehen über Ihr E-Mail-Programm direkt an die Lieferanten. Sichern über Einstellungen → Export.
      </p>
    </>
  );
}
