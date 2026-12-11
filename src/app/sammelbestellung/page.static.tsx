import type { Metadata } from "next";
import { StaticSammel } from "@/static/pages";

export const metadata: Metadata = { title: "Sammelbestellung" };

export default function Page() {
  return <StaticSammel />;
}
