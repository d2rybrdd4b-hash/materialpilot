import type { Metadata } from "next";
import { StaticLieferanten } from "@/static/pages";

export const metadata: Metadata = { title: "Lieferanten" };

export default function Page() {
  return <StaticLieferanten />;
}
