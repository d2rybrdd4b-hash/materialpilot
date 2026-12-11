import Link from "next/link";

export default function NotFound() {
  return (
    <div className="space-y-3 py-10">
      <h1 className="text-2xl">Nicht gefunden</h1>
      <p className="text-sm text-muted">Die Seite oder Anfrage existiert nicht (mehr).</p>
      <Link href="/" className="text-petrol-dark underline">Zur Materialsuche</Link>
    </div>
  );
}
