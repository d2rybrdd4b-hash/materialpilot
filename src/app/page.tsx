import { SearchHome } from "@/components/search-home";
import { getSettings } from "@/server/repo";

export const dynamic = "force-dynamic";

export default function Page() {
  return <SearchHome settings={getSettings()} />;
}
