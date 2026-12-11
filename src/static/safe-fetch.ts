/**
 * Browser-Version: Kein serverseitiger Abruf von Händlerseiten (kein SSRF-geschützter Proxy vorhanden,
 * CORS verhindert ihn ohnehin). Echte Händlerabfragen gibt es nur in der Server-Version.
 */
export class SafeFetchError extends Error {
  constructor(public code: string, message: string) {
    super(message);
  }
}
export async function safeFetch(): Promise<never> {
  throw new SafeFetchError("STATIC_BUILD", "In der Browser-Version werden keine Händlerseiten abgerufen.");
}
