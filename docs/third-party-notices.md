# Abhängigkeiten und Quellen

Direkte installierte JavaScript-Versionen und Lizenzangaben stehen in `dependencies.json`, der vollständige aufgelöste Abhängigkeitsbaum in `pnpm-lock.yaml`. Der Paket-Audit am17.10.2026 meldete keine bekannten Schwachstellen (0kritisch/hoch/mittel/niedrig). Das ist eine datierte Registerabfrage und ersetzt keine spätere Aktualisierung.

Die Anwendung verteilt keine zugekauften Herstellerkonturen oder Bohrdaten. Schubert-Marken-/Strassacker-Referenzen sind mit beobachteter Quelle und Datum gespeichert. Eine öffentliche Vorschau gewährt keine automatische Nutzungs- oder Weitergabeberechtigung. Konkrete Assets benötigen den jeweiligen Rechte- und Genauigkeitsnachweis.

## Isolierte Dokumentverarbeitung

- factur-x7.7: [Projekt und Lizenz](https://github.com/akretion/factur-x); EN16931-XML, Hybrid-PDF und festgelegte Validatorpakete.
- WeasyPrint70.0: [Projekt](https://github.com/Kozea/WeasyPrint), BSD-Lizenz; Drucklayout und PDF/A-Erzeugung.
- pdfplumber0.11.10, pypdf6.21.1, pypdfium2 5.14.0, Pillow13.0.0: Paketlizenzen werden in der Python-Installation mitgeführt.
- SaxonC-HE13.1.0: [Saxonica](https://www.saxonica.com/), Mozilla Public License2.0 für die verwendete HE-Verteilung; offizielle XSLT-Regelprüfung.
- KoSIT XRechnung-Konfiguration2026-08-31 / CII+UBL / EN16931 CEN1.3.16 / DE2.6.0: [offizielles Release](https://github.com/itplr-kosit/validator-configuration-xrechnung/releases/tag/v2026-08-31). Downloadarchiv SHA256 `2530cd107c414511c5d0462ec10f886910395abfca820db82e83d70bf01221a8`; Lizenz-/Hinweisdateien bleiben im installierten Paket erhalten.
- veraPDF1.30.3: [Projekt](https://verapdf.org/), unabhängige PDF/A-Prüfung; Lizenzdateien der Distribution bleiben erhalten.
- ClamAV1.4.3 mit datierten Virensignaturen sowie Tesseract/ffmpeg aus dem Containerpaketbestand. [ClamAV](https://www.clamav.net/), [Tesseract](https://github.com/tesseract-ocr/tesseract), [FFmpeg](https://ffmpeg.org/). Es wird kein Erfolg bei nicht verfügbarer Signatur-/Dateiprüfung vorgetäuscht.

## Renderer und Schriften

Die Gestaltungsvorschau verwendet Noto Serif, Cinzel, Lora, Cormorant Garamond, Great Vibes und Montserrat unter SIL Open Font License 1.1. Vollständige OFL-Texte stehen in `apps/web/static/planning-fonts/*-OFL.txt`; das Manifest enthält feste Quellen und SHA-256. Diese Entwurfsschriften werden nicht als Herstelleroriginale ausgegeben.

### Bibliothek der 3D-Darstellung

`apps/web/src/lib/studio3d/library.json` führt zu jeder ausgelieferten Datei Quelle, Lizenz, Änderungen, Größe und SHA-256. `scripts/prepare-planning-assets.mjs` prüft alle Einträge vor jedem Build; eine fehlende oder veränderte Datei bricht den Build ab. Nichts davon wird zur Laufzeit von fremden Servern geladen.

- **Gesteinsstrukturen:** Aufnahmen von [ambientCG](https://ambientcg.com/) unter [CC0 1.0](https://docs.ambientcg.com/license/) (Granite001A, 002A, 003A, 005A, 007A; Marble001, 006, 012, 014, 016, 020, 024, 026; Travertine004, 007, 009; Onyx001, 009, 012). Sie wurden zu farblosen Strukturkarten umgerechnet. Alle übrigen Strukturen und die Reliefs der Oberflächenbearbeitung (geflammt, gestockt, gespitzt, scharriert, bossiert und weitere) sind eigene Arbeit und entstehen mit `scripts/assets/build_stone_structures.py`; die kleinen Musterbilder mit `build_stone_swatches.py`.
- **Umgebungslicht:** [Poly Haven](https://polyhaven.com/) unter [CC0 1.0](https://polyhaven.com/license): studio_small_09, symmetrical_garden_02, modern_bathroom.
- **Boden:** Grass004 und Gravel023 von ambientCG, farm_soil von Poly Haven, jeweils CC0 1.0.
- **Pflanzen:** Poly Haven, CC0 1.0: shrub_sorrel_01, periwinkle_plant, fern_02, flower_gazania, potted_plant_02. Dreieckszahl und Bildgröße verringert mit `scripts/assets/pack_plants.mjs`. Rasenhalme und Heckenblätter sind eigene Geometrie.
- **Ausstattung** (Wannen, Becken, Armaturen, Grablaternen, Vasen und weitere): eigene, neutrale Geometrie nach veröffentlichten Maßen, immer mit dem Hinweis „Darstellung vereinfacht“. Es werden keine CAD-Daten, Fotos oder Texturen von Herstellern verwendet. Marken und Designs gehören den jeweiligen Herstellern; der Link zum Produkt führt zur Herstellerseite.

Die Farbe einer Steinsorte ist eine eigene, typische Farbreihe zur Handelsbezeichnung. Struktur und Farbe zeigen die Art des Steins, nicht eine bestimmte Lieferplatte. Für eine bestimmte Platte gibt es das eigene Plattenfoto; es bleibt eine private Datei des Betriebs.

Handelsnamen, Gesteinsbezeichnungen und Herkunftsangaben aus dem ROSSITTIS-Steinlexikon werden als Fakten mit Quellenhash, Datum und Link geführt. Lieferantenfotos, Marketingtexte und technische Freigaben werden nicht übernommen.

Blender4.5.14 wird als isolierter Prozess aus der offiziellen Distribution verwendet, SHA256 `9ba871ff2ecd36526b77432745980b7e6664ecd0c7ca11c48849073dcfe06da3`. Die Distribution enthält ihre Lizenzdateien. Blender steht unter GPL; korrespondierende Quellen und Lizenzinformationen: [Blender-Lizenz](https://www.blender.org/about/license/), [offizielle Releases](https://download.blender.org/release/Blender4.5/), [Quellcode](https://projects.blender.org/blender/blender). Die eigenständige Prozessanbindung macht kein Hersteller-CAD-Modell zu einem frei lizenzierten Asset.

Die eingebetteten Planungsschriften führen ihre Lizenz in `packages/documents/src/planning-fonts.LICENSE`. Die Weboberfläche verwendet die installierten Pakete Inter und Archivo (beide SIL Open Font License 1.1); deren OFL-Dateien werden mit den Paketen bereitgestellt. Die Granitstruktur der Navigation ist aus dem oben genannten ambientCG-Bestand (Granite006B, CC0 1.0) abgeleitet. Bei einer Weitergabe des vollständigen Quellbestands oder der Container sind diese Lizenzhinweise und die jeweiligen mitgelieferten Texte zu erhalten.
