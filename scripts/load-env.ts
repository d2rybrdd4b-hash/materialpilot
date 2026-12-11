/** Lädt .env.local und .env wie Next.js (bereits gesetzte Umgebungsvariablen haben Vorrang). */
for (const f of [".env.local", ".env"]) {
  try {
    process.loadEnvFile(f);
  } catch {
    // Datei fehlt – Standardwerte verwenden.
  }
}
