import { Suspense } from "react";
import { SupplierProfile } from "@/components/platform/supplier-profile";

export const metadata = { title: "Lieferant" };

export default function Page() {
  return (
    <Suspense fallback={<p className="text-muted">Lade …</p>}>
      <SupplierProfile />
    </Suspense>
  );
}
