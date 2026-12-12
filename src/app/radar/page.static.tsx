import { Suspense } from "react";
import { RadarPage } from "@/components/platform/radar-page";

export const metadata = { title: "Lieferanten-Radar" };

export default function Page() {
  return (
    <Suspense fallback={<p className="text-muted">Lade …</p>}>
      <RadarPage />
    </Suspense>
  );
}
