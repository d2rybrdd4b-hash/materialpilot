import type { Metadata } from "next";
import { StaticEinstellungen } from "@/static/pages";

export const metadata: Metadata = { title: "Einstellungen" };

export default function Page() {
  return <StaticEinstellungen />;
}
