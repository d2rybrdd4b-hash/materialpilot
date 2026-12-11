import type { Metadata } from "next";
import { StaticCompare } from "@/static/pages";

export const metadata: Metadata = { title: "Vergleich" };

export default function Page() {
  return <StaticCompare />;
}
