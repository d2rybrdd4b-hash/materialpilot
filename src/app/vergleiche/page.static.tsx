import type { Metadata } from "next";
import { StaticVergleiche } from "@/static/pages";

export const metadata: Metadata = { title: "Vergleiche" };

export default function Page() {
  return <StaticVergleiche />;
}
