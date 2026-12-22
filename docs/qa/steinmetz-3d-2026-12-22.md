# Planungsstudio aus Sicht der Werkstatt: 3D, Naturstein, Zeigen und Ausgeben · 22.12.2026

Agentengestützte Prüfung der echten Anwendung in Chromium und gegen PostgreSQL 16, mit synthetischen Testkonten und Testdaten. Kein Test mit einer Steinmetzin oder einem Steinmetz, kein Test der Produktion.

## Was dabei nicht geprüft wurde

- **Echte KI-Modelle.** Texte, Pläne und Bilder aus Sonnet 5.6, Opus 5.6 und dem Bildmodell wurden nicht erzeugt, weil das Geld kostet und noch nicht freigegeben ist. Geprüft sind Anweisungen, Übergabe, Vorschau und Übernahme gegen einen lokalen Ersatzdienst. Wie echt ein KI-Bild am Ende aussieht, ist damit nicht belegt.
- **AR auf dem iPhone.** Die USDZ-Datei wird erzeugt und auf Aufbau und Maße geprüft. Das Aufstellen im Raum mit einem echten Gerät fehlt.
- **Geschwindigkeit auf echten Handys.** Handys wurden in Chromium nachgestellt, ohne deren Grafikleistung.
- **Maschinen und CAD-Programme.** Die DXF-Datei (R12, Millimeter) wurde eingelesen und nachgemessen, aber nicht an einer Säge oder in einem CAD-Programm des Betriebs geöffnet.
- **Virenprüfung und Rendering-Dienst der Produktion.** Hochgeladene Plattenfotos wurden lokal von Hand freigegeben. Der getrennte Blender-Dienst ist nicht eingerichtet.
- **Rechte an Herstellerdaten.** Eine Erlaubnis von Herstellern liegt nicht vor und wurde noch nicht angefragt. Dieser Bericht ist keine rechtliche Bewertung.

## Weg der Werkstatt

| Schritt | Was geht | Beleg |
| --- | --- | --- |
| Baugruppe setzen | Treppe, Fensterbank, Arbeitsplatte mit Ausschnitt und Hahnloch, Mauerabdeckung, Sockelleisten, Grababdeckung mit üblichen Vorgaben | `stonemason.spec.ts`, Geometrietests |
| Stein bearbeiten | Oberfläche je Seite, Kantenprofil je Kante, Tropfnut, Gehrung, Bohrung, Ausschnitt | `stonemason.spec.ts` |
| Beläge | Verlegemuster, Fuge und Plattenmaß in Grundriss, PDF und SVG | Geometrietests |
| Ausstattung | Antippen, was es ist. Becken, Armatur und Kochfeld landen auf der Platte, Wanne und WC im Raum. Ein Herstellerprodukt ist ein zweiter, freiwilliger Schritt | `stonemason.spec.ts` |
| Eigene Platte | Foto der echten Platte auf die Steine legen und den Zuschnitt darauf planen | Im Browser durchgespielt |
| Werkliste | Stücke, Maße, Kanten, Fläche und Gewicht als Tabelle | CSV und PDF gelesen |
| Zeigen | Nur-Lesen-Link mit 3D, Ablaufdatum, Passwort und Widerruf. Preise und interne Angaben fehlen darin | `planning-share.spec.ts` |

## Ausgaben

Alle Dateien wurden im Browser heruntergeladen und geöffnet oder ausgelesen.

| Zweck | Format |
| --- | --- |
| Kunde | PDF, 3D-Foto als JPG, Link |
| Werkstatt | Internes PDF mit Werkliste, CSV |
| Maschine und CAD | DXF 1:1 |
| Zeichnung | SVG |
| 3D | GLB, USDZ, OBJ, STL |
| Weiterverarbeitung | JSON |

## Funde und Änderungen

| Beobachtung | Änderung |
| --- | --- |
| „3D-Modell“ und „Foto aus 3D“ unter „Präsentieren“ zeigten „3D-Ansicht nicht verfügbar“ | Die 3D-Ansicht wird jetzt vorher geladen |
| Der Produktdialog begann mit „Eingefrorene Produktvariante“ und „Hüllmodell“ | Zuerst antippen, was es ist, mit üblicher Größe |
| Neue Ausstattung lag außerhalb des Raums oder im Bezugssystem der ausgewählten Baugruppe | Lage folgt Ausschnitt, Hahnloch und freier Wand |
| Bilder wirkten einfach: harte Schatten, kahle Umgebung, matter Stein | Tageslicht aus HDR-Aufnahmen, sichtbare Politur, Garten und Innenraum, ruhiger Bildausschnitt |
| Im Raumüberblick lagen streifige Schatten neben dem Raum, und Spiegelrückseiten verdeckten den Waschplatz | Ruhiger Bodenschatten, Spiegel und Heizkörper werden mit ihrer Wand durchsichtig |
| KI-Bilder kannten den Plan nur als Text | Das 3D-Foto des Plans ist die Grundlage, Steine und Kanten werden genau beschrieben |

## Herstellerprodukte

Produkte sind nach veröffentlichten Außenmaßen neutral nachgebildet und tragen „Darstellung vereinfacht“ sowie den Hinweis, dass Marken und Designs den jeweiligen Herstellern gehören und die Darstellung unverbindlich ist. Es werden keine CAD-Dateien oder Fotos der Hersteller verwendet. Ein Hinweis ersetzt keine Erlaubnis: Für Originalmodelle und Plattenfotos ist eine schriftliche Freigabe nötig.

## Nachtrag: Fotoregie, Suche und eigene Einträge

| Bereich | Was geht | Beleg |
| --- | --- | --- |
| Foto | Licht, Blickwinkel und Format mit einem Tipp, ohne KI und ohne Kosten | `stonemason.spec.ts`, `shot.test.ts` |
| Fotoregie | Wunsch in eigenen Worten; Claude wählt nur Licht und Kamera. Namen und Inschriften werden nicht übertragen, das Foto nur nach Ankreuzen | `stonemason.spec.ts`, `ai-tools-integration.ts` |
| Produktsuche | Alltagswörter, Maße, Artikelnummern und Tippfehler. Fehlendes wird im selben Fenster angelegt | `stonemason.spec.ts`, `ux-flow-integration.ts` |
| Steinsuche | Name, Gesteinsart, Herkunft, Farbe und Tippfehler. Eigene Steine mit Name, Gesteinsart und Farbe | `stonemason.spec.ts`, `stone-search.test.ts` |
| Hersteller | 2.096 Produkte, 98 Plattenformate und 7 Wandbeläge in Bahnen von 35 der 40 Marken, siehe [Übersicht](../research/manufacturer-coverage-2026-12-22.md) | `ux-workflows.test.ts` |

Die Fotoregie wurde nur gegen einen lokalen Ersatz für Claude geprüft. Wie gut Claude Wünsche tatsächlich trifft, ist nicht belegt.

| Beobachtung | Änderung |
| --- | --- |
| Reservierungen im KI-Budget mit mehr als sechs Nachkommastellen führten nach einer bezahlten Anfrage zu einem Fehler; die Reservierung blieb stehen | Beträge werden auf sechs Stellen aufgerundet gespeichert |
| Beim Anlegen eines Produkts erschienen Name und Maße doppelt | Während Suche und Anlegen steht nur das im Fenster |
| Zwei Suchfelder für Steine; ein Teil der Bibliothek war nicht durchsuchbar, neue Steine blieben bis zum Neuladen grau | Ein Suchfeld über die ganze Bibliothek, neue Steine erscheinen sofort im Plan |
| Beim Öffnen der 3D-Ansicht wurde für jede eintreffende Datei ein ganzes Bild gerechnet | Zwischenbilder werden zusammengefasst; ohne Grafikkarte sinkt der Start von rund 19 auf 14 Sekunden |
| Im Abendfoto eines Raums fiel Himmelslicht als harte Schräge auf die Wand | Abends beleuchten nur die Lampen den Raum. Nach dieser letzten Änderung liefen Typprüfung, Unit-Tests, Build und `stonemason.spec.ts` erneut, nicht die übrigen Browsertests |
| Drei Schaltflächen im Foto-Fenster liefen am Handy ineinander | Zweizeilige Anordnung |

## Abschließende Prüfläufe

| Prüfung | Ergebnis |
| --- | --- |
| `pnpm check` | 0 Fehler, 0 Warnungen |
| Unit-Tests | 783 bestanden |
| Integrationstests gegen PostgreSQL | 187 bestanden |
| Browsertests | 113 bestanden, 3 übersprungen |
| `pnpm build`, `pnpm security:check` | bestanden |

Übersprungen sind die Tests, die den echten Dokumentdienst mit Virenprüfung oder die Live-Suche bei Herstellern brauchen.

### Nach der Ergänzung weiterer Marken

Fliesen und Wandbeläge in Bahnen lassen sich direkt an der Wand wählen, Türen, Fenster und Nischen bleiben ausgespart. Deckenleuchten sitzen unter der Raumdecke und ersetzen im Bild die neutralen Lampen. Danach liefen Typprüfung, 788 Unit-Tests, 187 PostgreSQL-Prüfungen, Build und alle Browsertests erneut: 114 bestanden, 3 übersprungen. Maße aus Händlerquellen sind nicht mit den Herstellern abgeglichen.

### Nach der Erweiterung auf 2.096 Produkte

Hinterlegt sind jetzt Serien von zwölf Marken nach den Außenmaßen ihrer Produktseiten. Dazu kamen sieben Grundformen (Wandleuchte, Doppelwaschtisch, Waschtisch mit Ablage, Urinal, bodenstehendes WC und Bidet, runder Spiegel) und passendere breite Armaturen. Die Suche zeigt das gefragte Maß zuerst, mischt Serien und lässt sich nach Marke, Art und Serie eingrenzen. Danach liefen Typprüfung, 797 Unit-Tests, 187 PostgreSQL-Prüfungen, Build, Sicherheitsprüfung und alle Browsertests: 116 bestanden, 3 übersprungen. Zwei PDF-Tests überschritten bei gleichzeitig laufenden Browsertests ihre Zeitgrenze und bestanden in der Wiederholung ohne Nebenlast. Die Maße wurden maschinell ausgelesen und auf Plausibilität geprüft, nicht einzeln von Hand verglichen.
