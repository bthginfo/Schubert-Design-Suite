# Bilder in der Hilfe

Jede Anleitung unter „Hilfe & Einführung“ zeigt zu jedem Schritt ein Bild der Seite. Hervorgehoben ist, was man dort antippt. Am Handy erscheint ein Bild der Handy-Ansicht, am Rechner eines der breiten Ansicht.

Die Bilder sind Aufnahmen der echten Oberfläche mit Beispieldaten, keine Zeichnungen. Darum müssen sie neu aufgenommen werden, wenn sich eine Seite oder der Text eines Schritts ändert.

## Was wo liegt

| Datei | Inhalt |
| --- | --- |
| `apps/web/src/lib/client/help-content.ts` | Texte der Anleitungen |
| `scripts/help-pictures/recipes.mjs` | Je Anleitung und Schritt: was vorher geschieht und was hervorgehoben wird |
| `scripts/help-pictures/words.mjs` | Ersetzt Testnamen durch erfundene Namen |
| `scripts/help-pictures/capture.mjs` | Nimmt die Bilder auf |
| `apps/web/static/help/*.webp` | Die Bilder, benannt nach ihrem Inhalt |
| `apps/web/src/lib/client/help-pictures.json` | Welches Bild zu welchem Schritt gehört und wo die Hervorhebung liegt |
| `apps/web/src/lib/components/help/GuideSteps.svelte` | Zeigt Schritte und Bilder |

Die Hervorhebung ist nicht Teil des Bildes. Sie wird darübergelegt und bleibt dadurch scharf.

## Bilder neu aufnehmen

Nötig ist eine lokale Suite mit Testdaten, nie der echte Betrieb. Das Skript legt fehlende Beispiele selbst an, zum Beispiel eine freigegebene Bestellung.

```sh
pnpm db:seed && pnpm tsx scripts/demo-data.ts   # Grunddaten und Beispieldaten
node scripts/prepare-planning-assets.mjs   # Schriften für die 3D-Ansicht
pnpm dev
node scripts/help-pictures/capture.mjs                    # alle
node scripts/help-pictures/capture.mjs customer sales     # einzelne Anleitungen
node scripts/help-pictures/capture.mjs customer --phone   # nur ein Gerät
```

- `HELP_BASE_URL` nennt eine andere Adresse als `http://127.0.0.1:5173`.
- `HELP_WORKERS` legt fest, wie viele Seiten gleichzeitig geöffnet sind (vorgegeben: 4).
- `HELP_DEBUG=<Ordner>` speichert ein Bild der Seite, wenn ein Schritt nicht gelingt.
- `UAT_BROWSER_EXECUTABLE` nennt einen bereits vorhandenen Chromium.

Am Ende steht „OFFEN“ vor jedem Schritt, der nicht aufgenommen werden konnte. Das alte Bild bleibt dann erhalten. Nicht mehr gebrauchte Dateien entfernt nur der Lauf über alle Anleitungen.

## Einen Schritt beschreiben

Ein Schritt ist eine Funktion. Sie bereitet die Seite vor und gibt zurück, was hervorgehoben wird:

```js
async t=>{await t.open('quotes','Hartmann');return t.button('Entwurf prüfen');}
```

- Die Schritte einer Anleitung teilen sich die Seite. Ein in Schritt 1 geöffnetes Formular ist in Schritt 2 noch offen.
- Verbindliches wird nicht bestätigt. Die Aufnahme endet vor dem letzten Klick.
- `prepare` legt einmalig an, was den Testdaten fehlt.
- `t.pretend(...)` ändert nur die Antwort an den Browser der Aufnahme. So entstehen Bilder von Zuständen, die lokal nicht erreichbar sind, etwa eine ausgestellte Rechnung oder ein Gespräch mit dem Assistenten. In der Suite selbst ändert sich dadurch nichts, und es entstehen keine KI-Kosten.

Unter den Bildern steht „Die Bilder zeigen Beispieldaten.“

## Was geprüft wird

`tests/help-pictures.test.ts` schlägt fehl, wenn ein Bild fehlt, wenn ein Schritt nach der Aufnahme umformuliert wurde, wenn eine Hervorhebung außerhalb des Bildes liegt oder wenn überzählige Dateien liegen bleiben. Ob ein Bild noch zur aktuellen Seite passt, erkennt der Test nicht. Nach Änderungen an der Oberfläche die betroffenen Anleitungen neu aufnehmen und ansehen.
