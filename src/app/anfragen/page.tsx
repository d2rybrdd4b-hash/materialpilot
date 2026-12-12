import { Suspense } from "react";
import { RfqPage } from "@/components/platform/rfq";

export const metadata = { title: "Anfragen" };

export default function Page() {
  return (
    <Suspense fallback={<p className="text-muted">Lade …</p>}>
      <RfqPage />
    </Suspense>
  );
}
