# MaterialPilot kostenlos betreiben (GitHub)

Stand 11.12.2026. Drei kostenlose Wege, alle ohne Kreditkarte und ohne kostenpflichtige Dienste.

| Weg | Adresse | Repository | Was läuft | Daten |
| --- | --- | --- | --- | --- |
| **A · GitHub Pages** (Browser-Version) | `https://<github-name>.github.io/materialpilot/` – dauerhaft, auch am Handy | muss **öffentlich** sein (GitHub Free) | Suche, Sammelbestellung, Demo-Suchlauf, eigene Angebote, Vergleich, Lieferradar, Export | nur im jeweiligen Browser (IndexedDB) |
| **B · GitHub Codespaces** (volle Server-Version) | `https://<codespace>-3000.app.github.dev` – nur solange der Codespace läuft | **privat** möglich | alles inkl. SQLite-Datei auf dem Server | im Codespace |
| **C · Cloudflare Pages** (Browser-Version) | `https://materialpilot.pages.dev` o. ä. | **privat** möglich | wie A | wie A |

Empfehlung: **A** zum Anschauen und Testen, sofern das Repository öffentlich sein darf. Sonst **C**, oder **B** für die volle
Version.

## 0. Einmalig: Repository anlegen und die lokalen Commits hochladen

1. Auf GitHub **New repository** öffnen: Name `materialpilot`, **ohne** README, .gitignore oder Lizenz (das Repository muss leer sein).
   Sichtbarkeit: *Public* für Weg A, sonst *Private*.
2. Der Claude-GitHub-App Zugriff auf das neue Repository geben: über https://claude.ai/connect-github
   (GitHub verbinden bzw. App installieren), dort bei *Repository access* `materialpilot` auswählen oder
   „All repositories“ wählen.
3. Im Chat Bescheid geben. Dann verbindet Claude das Repository mit dieser Sitzung und pusht `main`.
   Klappt das Verbinden in dieser Sitzung nicht, eine neue Claude-Code-Sitzung mit dem Repository `materialpilot`
   starten – der Stand liegt dann als Bundle-Datei bereit (siehe unten).

**Alternative ohne Claude-Zugriff:** Claude stellt eine Datei `materialpilot.bundle` mit allen Commits bereit
(Git-Bundle). Auf dem eigenen Rechner (Git installiert):

```bash
git clone materialpilot.bundle materialpilot
cd materialpilot
git remote set-url origin https://github.com/<github-name>/materialpilot.git
git push -u origin main
```

Alte Repositories müssen **nicht** gelöscht werden: GitHub Free erlaubt beliebig viele Repositories.

### Vor einem öffentlichen Repository prüfen

Öffentlich sichtbar werden dann auch `MASTER_PROMPT.md`, `START_HERE.md`, `design-reference/`, die Fotos und Icons in
`public/assets` sowie die Recherche-Notizen. Zugangsdaten sind keine enthalten (`.env*` ist ausgeschlossen, nur
`.env.example`). Wenn Briefing und Designvorlagen nicht öffentlich sein sollen, kann Claude sie vor dem Push aus dem
Repository nehmen. Die App braucht sie nicht.

## A · GitHub Pages

Bei jedem Push auf `main` baut `.github/workflows/pages.yml` die Browser-Version und veröffentlicht sie.
Adresse: **https://d2rybrdd4b-hash.github.io/materialpilot/**

Einmalig: Repository → **Settings → Pages → Build and deployment → Source: „GitHub Actions“**.
Die Einstellung „Deploy from a branch“ mit `gh-pages` / root funktioniert ebenfalls, der Workflow bedient beide.
Neu veröffentlichen geht auch per Hand: Actions → „GitHub Pages (Browser-Version)“ → Run workflow.

**Handy, iPad, Laptop:** Die Oberfläche passt sich an (Handy mit Leiste unten, ab Tablet mit Seitenleiste).
Als App-Symbol: iPhone/iPad Safari → Teilen → **Zum Home-Bildschirm**; Android Chrome → ⋮ → **App installieren**.

**Shop-Preise:** `.github/workflows/prices.yml` läuft kostenlos in GitHub Actions (öffentliches Repository) um 04:17 und
13:17 UTC, schreibt `public/prices/latest.json` und baut die Seite neu. Manuell: Actions → „Shop-Preise einsammeln“ →
Run workflow. Regeln und Shop-Liste: `docs/PREISE.md`.

**Wichtig:** Die Adresse ist öffentlich erreichbar. Es gibt dort aber keine gemeinsamen Daten: Jedes Gerät sieht nur,
was im eigenen Browser gespeichert ist. Beim ersten Öffnen legt die App zwei Demo-Vergleiche an.

## B · GitHub Codespaces (volle Version, privat)

1. Repository → **Code → Codespaces → Create codespace on main**, Maschinentyp **2-core**.
2. Die Einrichtung läuft automatisch (`.devcontainer/devcontainer.json`): Abhängigkeiten installieren, Datenbank anlegen,
   Demo-Daten einspielen, `npm run dev` starten. Danach öffnet sich Port 3000 im Browser.
3. Fertig? Codespace **stoppen** (Codespaces-Liste → … → Stop), damit das Freikontingent nicht verbraucht wird.

Kosten: Für persönliche Konten enthält GitHub Free ein monatliches Codespaces-Kontingent. Eine 2-Kern-Maschine reicht für
die App, und ein gestoppter Codespace verbraucht nur Speicher. Wie viel noch frei ist, steht unter Settings → Billing.
Ist das Kontingent aufgebraucht, stoppt GitHub die Codespaces. Kosten entstehen erst, wenn du selbst ein Ausgabenlimit
über 0 € setzt.

Den Port nur auf *Private* lassen (Standard). Nur dein angemeldetes GitHub-Konto kann ihn öffnen.

## C · Cloudflare Pages (Browser-Version, privates Repository)

1. Kostenloses Cloudflare-Konto → Workers & Pages → Create → Pages → **Connect to Git** → Repository `materialpilot`.
2. Build-Einstellungen:
   - Build command: `npm ci && ./scripts/build-static.sh`
   - Output directory: `out`
   - Umgebungsvariable `NODE_VERSION` = `22`
   - `MP_BASE_PATH` **nicht** setzen, denn die App liegt dort im Root.
3. Deploy. Die Adresse lautet `https://<projekt>.pages.dev`. Optional lässt sich der Zugang mit Cloudflare Access
   beschränken (im Free-Plan enthalten).

Netlify funktioniert genauso (Build command wie oben, Publish directory `out`).

## Lokal ausprobieren

```bash
npm ci
MP_BASE_PATH=/materialpilot npm run build:static   # baut ./out
npm run preview:static                             # http://localhost:3300/materialpilot/
```

## Was die Browser-Version nicht kann

- **Keine Händlerabfragen.** Der Recherche-Modus zeigt den Status, ruft aber nichts ab. Auch in der Server-Version ist
  bisher kein Händler freigegeben, inhaltlich fehlt also nichts.
- **Daten nur lokal.** Kein Abgleich zwischen Geräten. Sichern und übertragen geht über Einstellungen → „Alle Daten
  exportieren (JSON)“. Browserdaten löschen entfernt auch die App-Daten.
- **Sicherheits-Header nur eingeschränkt.** Auf GitHub Pages gilt die CSP per Meta-Tag; `frame-ancestors` und
  `X-Frame-Options` lassen sich dort nicht setzen.
