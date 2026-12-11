import { notFound } from "next/navigation";
import { CompareView } from "@/components/compare/compare-view";
import { getRequest, getSettings, latestRun, listManualOffers, listQuotes, listSuppliers } from "@/server/repo";

export const dynamic = "force-dynamic";

export async function generateMetadata({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return { title: getRequest(id)?.name ?? "Vergleich" };
}

export default async function Page({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ start?: string }> }) {
  const { id } = await params;
  const { start } = await searchParams;
  const request = getRequest(id);
  if (!request) notFound();
  return (
    <CompareView
      request={request}
      manualOffers={listManualOffers(id)}
      quotes={listQuotes(id)}
      suppliers={listSuppliers()}
      runs={{ DEMO: latestRun(id, "DEMO"), RESEARCH: latestRun(id, "RESEARCH") }}
      settings={getSettings()}
      autoStart={start === "1"}
    />
  );
}
