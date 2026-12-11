// Ersetzt "@/server/db/client" in der Browser-Version.
import { browserDb } from "./browser-db";

export function db() {
  return browserDb();
}
