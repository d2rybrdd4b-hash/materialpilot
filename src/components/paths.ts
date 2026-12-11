/** Pfade, die in Server- und Browser-Version (GitHub Pages unter /<repo>) gleich funktionieren. */
export const IS_STATIC = process.env.NEXT_PUBLIC_STATIC === "1";
export const BASE_PATH = process.env.NEXT_PUBLIC_BASE_PATH ?? "";

/** Dateien aus public/ (Bilder, Icons) – mit basePath, da next/image und CSS ihn nicht ergänzen. */
export const asset = (p: string) => `${BASE_PATH}${p}`;

/** Link auf einen Vergleich. Die Browser-Version kennt keine dynamischen Routen und nutzt ?id=. */
export function compareHref(id: string, start = false): string {
  const q = start ? "start=1" : "";
  return IS_STATIC ? `/vergleiche/ansicht?id=${encodeURIComponent(id)}${q ? `&${q}` : ""}` : `/vergleiche/${id}${q ? `?${q}` : ""}`;
}
