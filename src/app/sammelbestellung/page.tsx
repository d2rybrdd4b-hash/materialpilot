import type { Metadata } from "next";
import { BulkOrder } from "@/components/bulk-order";
import { getSettings } from "@/server/repo";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Sammelbestellung" };

export default async function Page({ searchParams }: { searchParams: Promise<{ id?: string }> }) {
  const { id } = await searchParams;
  return <BulkOrder settings={getSettings()} editId={id && /^[0-9a-f-]{36}$/.test(id) ? id : null} />;
}
