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

## Abschließende Prüfläufe

| Prüfung | Ergebnis |
| --- | --- |
| `pnpm check` | 0 Fehler, 0 Warnungen |
| Unit-Tests | 766 bestanden |
| Integrationstests gegen PostgreSQL | 184 bestanden. Danach änderte sich nur noch die 3D-Anzeige im Browser |
| Browsertests | 110 bestanden, 3 übersprungen |
| `pnpm build`, `pnpm security:check` | bestanden |

Übersprungen sind die Tests, die den echten Dokumentdienst mit Virenprüfung oder die Live-Suche bei Herstellern brauchen.
