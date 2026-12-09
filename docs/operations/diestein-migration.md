# Datenübernahme aus DIESTEIN – Konzept

Stand: 09.12.2026. Grundlage: Prüfung der vorhandenen Importwerkbank der Suite (Code und Oberfläche im Testbetrieb) und öffentliche Herstellerangaben. Es lag **keine** echte DIESTEIN-Exportdatei und kein Zugang zu Schuberts Installation vor. Alles, was sich nicht belegen ließ, ist als „zu klären“ markiert.

## Kurzfassung

- **Stammdaten und offene Vorgänge** kommen als lebende Datensätze in die Suite. **Die Historie** (alte Angebote, Aufträge, Rechnungen) kommt als unveränderte PDF-Originale in die Kundenakte und wird nicht neu angelegt.
- Jeder Datensatz behält seine DIESTEIN-Nummer als „Alt-ID“. Dadurch erzeugt ein zweiter Import derselben Datei keine Dubletten.
- Umgestellt wird an einem **Stichtag** mit Schreibstopp in DIESTEIN, letztem Nachimport und Abgleich von Anzahlen und Summen. DIESTEIN bleibt danach nur noch lesend als Archiv bestehen.
- Die Importwerkbank ist im Kern vorhanden, hat aber **zwei Fehler, die vor dem ersten echten Import behoben sein müssen**, und mehrere Lücken (Abschnitt 5). Realistisch sind rund 2–3 Wochen Entwicklungsarbeit vor dem Probelauf.

## 1. Was über DIESTEIN belegt ist

| Thema | Stand | Quelle |
|---|---|---|
| Hersteller | DIETRICH Software GmbH, Sonnenstraße 14, 97332 Volkach. Support: 09381 84699-0, support@dietrich-software.de, Mo–Do 8:30–16:00, Fr bis 14:00. Eine „DIESTEIN Software GmbH“ gibt es nicht; DIESTEIN ist der Produktname, die Website nennt die Lösung heute „DIETRICH ERP“. | [Kontakt](https://www.dietrich-software.de/kontakt), [Fachpresse 2020](https://www.natursteinonline.de/portal/news/neuheiten-2020-von-dietrich-software) |
| Bereiche | Adressen (Kunden, Interessenten, Lieferanten, Ansprechpartner), Artikelstamm und Preisgruppen, Angebote, Aufträge, Werklisten, Lieferscheine, Abschlags- und Lieferrechnungen, Gutschriften, offene Posten mit Mahnwesen, Kasse, Nachkalkulation, Kalender, Dokumentenablage am Beleg | [ERP](https://www.dietrich-software.de/buerosoftware_fuer_Steinmetze_und_Natursteinbetriebe-Naturstein_Software-EDV_Steinmetz) |
| Grabmal | Friedhofs- und Gebührenverwaltung, Überwachung der Friedhofssatzung, Genehmigungsanträge aus dem Auftrag, Dokumentensuche nach Friedhof, Name des Verstorbenen und Grabnummer, Unikatlager mit Lagernummer | [Grabmal](https://www.dietrich-software.de/grabmale_verkaufen-Software_Steinmetz-Programm_Steinmetze) |
| Lager | Rohplatten mit Blocknummer und Lagerort, Reststücke, Fotos, Inventur, mobile Erfassung | [MaWi](https://www.dietrich-software.de/Lagerverwaltung_Naturstein-Grabmallager-Natursteinlager_mit_Barcode_Verschnittoptimierung) |
| Belegte Schnittstellen | GAEB/ONLV, X-Rechnung, „Schnittstellen zur Finanzbuchhaltung“ (Produkt nicht genannt), Import von Zahlungseingängen, automatische Archivierung beim Belegversand, Schnittstellen zu Drittsoftware als Individualprogrammierung | [ERP](https://www.dietrich-software.de/buerosoftware_fuer_Steinmetze_und_Natursteinbetriebe-Naturstein_Software-EDV_Steinmetz), [Dienstleistungen](https://www.dietrich-software.de/Steinmetz_Software-Naturstein_Warenwirtschaft) |
| **Nicht belegt – zu klären** | Datenbank (SQL Server oder anderes), direkter Lesezugriff, Excel-/CSV-Export aus Listen, DATEV-Format, Massenexport der Beleg-PDFs, API, ein Datenexport-Service des Herstellers, Versionsbezeichnungen | – |

Folge: Der Exportweg kann erst nach der Bestandsaufnahme (Phase 1) festgelegt werden. Das Konzept funktioniert mit beiden Wegen, weil die Suite in jedem Fall Tabellen (CSV/XLSX) und PDF-Dateien entgegennimmt.

## 2. Vorgehen in sechs Phasen

| Phase | Inhalt | Wer | Aufwand (grob) |
|---|---|---|---|
| **1 Bestandsaufnahme & Export** | Fragen aus Abschnitt 6 klären. Je Bereich eine Musterdatei mit 20–50 Zeilen ziehen. Exportweg wählen: **A)** Lesezugriff oder Sicherung der Datenbank – vollständig, wiederholbar, bevorzugt, wenn der Hersteller ihn zulässt; **B)** Listenexporte aus der Oberfläche – ohne Hersteller möglich, aber oft unvollständig (Ansprechpartner, Grabstellen); **C)** kostenpflichtiger Export durch den Hersteller. Parallel: Fehler und Lücken der Prioritäten 1–2 beheben. | Inhaber, Büro, Entwicklung, DIETRICH-Support | 2–3 Tage Betrieb, Wartezeit Hersteller; 2–3 Wochen Entwicklung |
| **2 Stammdaten** | Reihenfolge: Kunden → Lieferanten → Ansprechpartner → Friedhöfe → Grabstätten/Objekte → Artikel. Vorher bereinigen (Abschnitt 4). Erst Probelauf im Testbetrieb, dann echt. | Büro bereinigt, Entwicklung importiert, Büro prüft Stichprobe | 3–5 Tage |
| **3 Laufende Vorgänge** | Nur was am Stichtag offen ist: laufende Aufträge als Entwurf mit Originalnummer; offene Angebote von Hand neu anlegen (wenige, und Positionen sind nicht importierbar); offene Rechnungen als historische Originale mit offenem Betrag. | Büro, Buchhaltung | 2–3 Tage |
| **4 Historie als Archiv** | Abgeschlossene Belege als PDF an Kunde bzw. Auftrag hängen, in Blöcken, jüngste Jahre zuerst. Keine Neuerfassung. | Entwicklung, Büro Stichprobe | 2–5 Tage, abhängig vom Exportweg der PDFs |
| **5 Parallelbetrieb & Stichtag** | 2–4 Wochen: Neues entsteht in der Suite, DIESTEIN wird nur noch für Altvorgänge benutzt. Stichtag am besten Monatsende: Schreibstopp in DIESTEIN, Summenlisten ausdrucken, letzter Nachimport („finales Delta“), Datenwechsel in der Suite abschließen. | Inhaber entscheidet, Buchhaltung bestätigt | 1 Tag am Stichtag |
| **6 Abgleich & Kontrolle** | Anzahl Kunden, Lieferanten, Artikel, Aufträge; Summe Rechnungen netto/brutto; Summe offene Posten; Zahlungen. Dazu 20 Stichproben vollständiger Akten (Kunde → Grab → Auftrag → Rechnung → PDF). Die Suite gibt den Datenwechsel nur frei, wenn die eingetragenen Sollzahlen exakt stimmen. | Buchhaltung, Steuerberater bei offenen Posten | 1–2 Tage |

**Warum alte Belege nicht als lebende Datensätze?** Eine ausgestellte Rechnung darf nicht verändert werden (GoBD). Würde man sie „neu anlegen“, entstünde ein zweites Dokument mit neuem Datum, anderem Layout und möglicherweise anderer Rundung – also eine andere Rechnung als die, die der Kunde hat. Die Suite übernimmt Altrechnungen deshalb als `historical_imported`: Originalnummer, Originaldatum, Beträge und die unveränderte PDF-Datei, ohne Neuausstellung. Für die Zeit vor dem Stichtag bleibt DIESTEIN das führende Archiv; der Lesezugang muss über die Aufbewahrungsfrist erhalten bleiben.

**Wichtig für den Zeitplan:** Sobald Rechnungen oder Zahlungen importiert werden, sperrt die Suite Rechnungsausstellung, Zahlungsbuchungen, Mahnläufe und den E-Mail-Versand nach außen, bis der Datenwechsel freigegeben ist. Finanzdaten deshalb erst im Stichtagsfenster übernehmen, Stammdaten vorher.

## 3. Zuordnung DIESTEIN → Suite

Die DIESTEIN-Spaltennamen stehen erst mit den Musterdateien fest. Die Zielfelder sind die tatsächlichen Feldnamen der Suite.

| DIESTEIN-Bereich | Suite-Modul | Felder | Import heute |
|---|---|---|---|
| Kunden, Interessenten | `customers` | `legacy_id` und `number` = Kundennummer, `name`, `email`, `phone`, `street`, `postal_code`, `city`, `country` | Ja. `party_type`, `vat_id`, `payment_days`, `notes` werden noch nicht gefüllt. |
| Lieferanten | `suppliers` | wie Kunden, `number` = Lieferantennummer | Ja, gleiche Einschränkung |
| Ansprechpartner | – (Tabelle `contacts` ohne Oberfläche) | Name, `email`, `phone`, `purpose` | Nein |
| Artikel, Leistungen | `products` | `name`, `sku` = Artikelnummer, `unit` (piece, m, m2, m3, mm, kg, h, day, package), `kind`, `description` | Ja, ohne Maße und ohne Preise. Einkaufspreise getrennt über „Preislisten“ je Lieferant. |
| Friedhöfe | `cemeteries` | `name`, `city`, `administration`, `source_url`, `rules_valid_until` | Nein – wenige Einträge, von Hand |
| Grabstellen | `graves` | `name`, `cemetery_id`, `grave_number`, `grave_type`, `customer_id`, `usage_until`, `permit_required` | Nein |
| Baustellen, Objekte | `sites` | `name`, `customer_id`, `street`, `postal_code`, `city` | Nein |
| Laufende Aufträge | `orders` | `number` = Auftragsnummer, `title`, `customer_legacy_id`, `due_date`, `budget_net` | Ja, als Entwurf ohne Positionen. `site_id`, `grave_plot_id`, `business_unit` danach von Hand. |
| Offene Angebote | `quotes` | – | Nein – von Hand neu anlegen, Alt-PDF anhängen |
| Rechnungen, Gutschriften | `invoices` (historisch) | `number`, `issued_at`, `service_date`, `due_date`, `net_total`, `tax_total`, `gross_total`, `currency`, `customer_legacy_id`, `order_legacy_id`, `document_id` (PDF Pflicht) | Ja, aber die PDF-Zuordnung je Zeile ist heute nur technisch möglich |
| Offene Posten | Forderung an der Rechnung | `open_amount` | Ja, zusammen mit der Rechnung |
| Zahlungen | `payments` | `direction`, `amount`, `currency`, `booking_date`, `reference`, `bank_reference` | Ja, unverrechnet; in der Regel unnötig, wenn `open_amount` stimmt |
| Offene Eingangsrechnungen | `supplier-invoices` | – | Nein – von Hand |
| Lager, Rohplatten, Unikate | `stock` | `name`, `product_id`, `kind` (slab, remnant, quantity), `lot_number`, `quantity`, `unit`, `width_mm`, `height_mm`, `thickness_mm`, `cost_total` | Nein – Empfehlung: Stichtagsinventur in der Suite statt Übernahme alter Bestände |
| Beleg-PDFs, Zeichnungen, Fotos | `documents` | Verknüpfung über `customer_legacy_id` oder `order_legacy_id` | Ja per ZIP, aber in kleinen Schritten von Hand |
| Mitarbeiter | `team` | `name`, `email`, `team_name` | Ja, als Entwurf |

**Originalnummern.** Kunden-, Auftrags- und Rechnungsnummern werden 1:1 in `number` übernommen und zusätzlich als Alt-ID gespeichert (`legacy_id_map`: Quelle + Art + Alt-ID → Suite-Datensatz). Kunden und Lieferanten teilen sich in der Suite einen Nummernraum: Gibt es die Nummer 10001 in DIESTEIN als Kunde und als Lieferant, braucht eine Seite ein Präfix (zum Beispiel `L-10001`). Eine doppelte Nummer bricht die ganze Übernahme ab, es wird nichts halb gespeichert. Die neuen Nummernkreise der Suite müssen am Stichtag **oberhalb** der höchsten DIESTEIN-Nummer beginnen. Die automatische Anpassung beim Abschluss greift nur bei Nummern der Form `…-2026-0123`; bei anderem DIESTEIN-Format den Startwert in den Nummernkreis-Einstellungen von Hand setzen.

**Dubletten.** Dieselbe Alt-ID mit gleichem Inhalt wird als Dublette übersprungen. Dieselbe Alt-ID mit geändertem Inhalt wird als Konflikt abgewiesen. Eine Erkennung „gleicher Name, gleiche Adresse, andere Nummer“ gibt es nicht – solche Fälle müssen vor dem Import in der Quelldatei bereinigt werden. Zeilen ohne Alt-ID dürfen nicht importiert werden: Die Werkbank ersetzt sie durch die Zeilennummer, und das kollidiert spätestens bei der zweiten Datei.

## 4. Datenqualität vor dem Import

1. **Nur Daten mit Grund übernehmen (DSGVO).** Aktive Kunden, Kunden mit offenem Vorgang, Kunden mit Belegen innerhalb der Aufbewahrungsfrist, Grabstellen mit laufendem Nutzungsrecht oder Gewährleistung. Interessenten ohne Auftrag und ohne Kontakt seit mehreren Jahren bleiben in DIESTEIN und werden dort gelöscht. Die Grenze (Vorschlag: 3 Jahre) legt der Inhaber fest.
2. **Aufbewahrung.** Rechnungen und Buchungsbelege 8 Jahre, Bücher und Abschlüsse 10 Jahre, Geschäftsbriefe (Angebote, Auftragsbestätigungen) 6 Jahre, jeweils ab Ende des Kalenderjahres. Mit dem Steuerberater bestätigen. Die Frist beginnt durch die Migration nicht neu; das Originaldatum wird mit übernommen.
3. **Dubletten** in DIESTEIN oder in der Exporttabelle zusammenführen. Sortieren nach Name + PLZ und nach E-Mail, Zweifelsfälle markiert das Büro.
4. **Pflichtfelder.** Jede Zeile braucht Nummer und Name. Kunden ohne Namen oder nur mit „Barverkauf“ entfallen.
5. **Adressformat.** Straße und Hausnummer in einer Spalte, PLZ als Text (führende Null), Land als Code (`DE`), eine E-Mail je Feld. Ungültige E-Mail-Adressen leeren – sonst scheitert die ganze Übernahme.
6. **Technisches Format, derzeit zwingend:** CSV in UTF-8 mit Kopfzeile oder XLSX (erstes Blatt), höchstens 5.000 Zeilen je Datei, Datum als `2026-12-31`, Beträge als `1234.56`, Einheiten in der Suite-Schreibweise. Ein Windows-Export mit „ä“ als ANSI oder Beträge wie `1.234,56` werden heute falsch gelesen oder abgewiesen.
7. **Verstorbene und Inschriften** stehen in DIESTEIN vermutlich am Auftrag oder an der Grabstelle (zu klären). Sie gehören in die Notiz der Grabstätte und nicht in den Kundenstamm.

## 5. Stand der Suite und Lückenliste

**Funktioniert heute (geprüft im Code; Abnahmeskripte `scripts/import-acceptance.ts` und `scripts/historical-import-acceptance.ts`):**

- Dateien CSV, XLSX, XML und ZIP; das Original wird unverändert mit Prüfsumme abgelegt und vor der Nutzung geprüft.
- Importarten: Kunden, Lieferanten, Artikel, Aufträge, historische Rechnungen mit offenem Betrag, Zahlungen, Mitarbeiter, Dokumentzuordnungen.
- Prüfkorb mit Fehlern je Zeile, Korrektur einzelner Zeilen und ausdrücklicher Bestätigung. Übernommen wird nur, was angehakt ist.
- Die Übernahme läuft in einer Transaktion – ganz oder gar nicht – und ist über die Alt-ID wiederholbar.
- Rücknahme einer Charge: Unbenutzte Kunden und Artikel werden deaktiviert, Auftragsentwürfe storniert. Rechnungen und Zahlungen lassen sich bewusst nicht zurücknehmen.
- Datenwechsel („Datenschnitt“): Schreibstopp bestätigen, Sollzahlen eintragen, Abgleich, Freigabe mit Passwort.

**Im Browser geprüft (Testbetrieb, Rolle Geschäftsführung, Bildschirmfotos in `work/diestein/`):** Die Texte sind deutsch und verständlich, das Vorgehen „hochladen → zuordnen → prüfen → übernehmen“ ist erkennbar. Für eine Bürokraft ohne Begleitung ist es trotzdem nicht geeignet: Spaltennamen müssen exakt eingetippt werden, bei Rechnungen werden interne Dokument-IDs verlangt, und der Datenwechsel benutzt Begriffe wie „Watermark“ und „Schreibstrecke“. Ein vollständiger Durchlauf mit Datei war nicht möglich, weil der Dateispeicher des Testbetriebs nicht erreichbar ist (Upload endet mit Fehler 500). Die Migration sollte ein begleitetes Projekt sein: Entwicklung bedient die Werkbank, das Büro prüft Inhalte.

**Lücken, nach Priorität** (S = bis 1 Tag, M = 2–4 Tage, L = mehr als 1 Woche):

| # | Was | Warum | Größe |
|---|---|---|---|
| 1 | **Fehler: Spaltenzuordnung wird verkehrt herum ausgewertet.** Die Oberfläche speichert `{"KdNr":"legacy_id"}`, das Staging erwartet `{"legacy_id":"KdNr"}`. | Mit jeder in der Oberfläche erstellten Zuordnung bleiben alle Zeilen leer und landen als „Name zuordnen“ im Fehlerkorb. Die Abnahmeskripte bemerken das nicht, weil sie gleichnamige Spalten verwenden. | S |
| 2 | **Fehler: Im Datenwechsel lässt sich keine Importcharge auswählen** („Diese Auswahl ist nicht freigegeben“, Suche `imports` ist nicht freigeschaltet). | Der Stichtag lässt sich in der Oberfläche nicht abschließen. | S |
| 3 | Herkunft und Inhalt einheitlich wählbar machen. Der Schnellweg nach dem Hochladen speichert immer Herkunft „CSV“, der Dialog „Importcharge anlegen“ kennt keinen Inhalt und nimmt immer „Kunden“. | Alt-IDs gelten je Herkunft. Ohne einheitliche Herkunft „DIESTEIN“ finden Aufträge ihre Kunden nicht und Chargen passen nicht zum Datenwechsel. | S |
| 4 | Zeichensatz, deutsches Datum und deutsche Beträge beim Einlesen erkennen und umwandeln; Zeilen ohne Alt-ID abweisen. | Windows-Exporte kommen selten als UTF-8 mit ISO-Datum. | S–M |
| 5 | DIESTEIN-Vorlage für die Zuordnung je Bereich; Spalten aus der Datei zur Auswahl anbieten statt eintippen. | Wiederholbar, weniger Tippfehler. Erst mit Musterdateien möglich. | S |
| 6 | Probelauf-Bericht (Anzahl neu, Dublette, Konflikt, Fehler; Summen) und „alle fehlerfreien Zeilen auswählen“. | Heute muss jede Zeile einzeln angehakt werden; bei 3.000 Kunden nicht zumutbar. Der Bericht ist die Grundlage für Phase 6. | M |
| 7 | Kundenimport um `party_type`, `vat_id`, `payment_days`, `notes` erweitern; Ansprechpartner importieren. | Sonst gehen Zahlungsziel, USt-ID und Bemerkungen verloren. | M |
| 8 | Import für Friedhöfe, Grabstätten und Objekte mit Bezug auf die Kunden-Alt-ID. | Kern des Grabmalgeschäfts: Nachschriften und Folgeaufträge brauchen die Grabstelle. | M |
| 9 | Dokumente in Menge zuordnen: Kunden- oder Belegnummer aus Dateiname oder Begleitliste lesen; Rechnungs-PDF automatisch der Rechnungszeile zuordnen. | Heute je ZIP höchstens 40 MB und 2.000 Dateien, je Schritt 20 Dateien von Hand. Für ein Belegarchiv über Jahre nicht machbar. | M–L |
| 10 | Ähnlichkeitsprüfung gegen vorhandene Kunden (Name + PLZ, E-Mail) im Prüfkorb. | Verhindert Dubletten zu Kunden, die schon in der Suite angelegt wurden. | M |
| 11 | Erneuter Import mit Aktualisierung freigegebener Felder; Rücknahme gibt die Alt-ID wieder frei. | Heute wird jede Änderung als Konflikt abgewiesen, und nach einer Rücknahme zeigt die Alt-ID weiter auf den deaktivierten Datensatz. Der Nachimport am Stichtag braucht das. | M |
| 12 | Nummernkreis-Abgleich für das tatsächliche DIESTEIN-Nummernformat. | Sonst droht eine doppelte Nummer nach dem Stichtag. | S |
| 13 | Direkter Leser für die DIESTEIN-Datenbank. | Nur wenn Lesezugriff bestätigt ist; ersetzt viele Einzelexporte. | L |

Nicht empfohlen: Import alter Angebots- und Auftragspositionen sowie alter Lagerbestände. Der Aufwand ist hoch und der Nutzen gering; PDF-Archiv und Stichtagsinventur decken den Bedarf.

## 6. Offene Fragen

**An DIETRICH Software (Support):**

1. Welche Version und welche Module sind bei Schubert lizenziert?
2. Welche Datenbank liegt darunter, in welcher Version, auf welchem Rechner?
3. Bekommen wir einen Nur-Lese-Zugang oder eine vollständige Sicherung samt Tabellenbeschreibung? Erlaubt der Lizenzvertrag das?
4. Welche Listen lassen sich nach Excel oder CSV ausgeben (Adressen, Ansprechpartner, Artikel, Friedhöfe und Grabstellen, Aufträge, Rechnungsausgangsbuch, offene Posten, Lager)? In welchem Zeichensatz?
5. Wo liegen die archivierten Beleg-PDFs und verknüpften Dateien, und nach welchem Schema sind sie benannt? Lassen sie sich in Menge mit Kunden- und Belegnummer ausgeben?
6. Gibt es einen Export für die Finanzbuchhaltung, und in welchem Format?
7. Bieten Sie einen Datenexport als Dienstleistung an, und zu welchem Preis?
8. Gibt es nach einer Kündigung eine Nur-Lese-Lizenz für die Aufbewahrungsfrist? Was kostet sie?

**An Schubert:**

1. Wer ist intern verantwortlich, und welcher Stichtag passt (Monats- oder Jahresende)?
2. Mengen: Wie viele Kunden, Lieferanten, Artikel, offene Angebote und Aufträge, offene Posten, Jahre an Belegen?
3. Ab welchem Jahr sollen Belege in die Suite, und was bleibt nur in DIESTEIN?
4. Welche Kunden gelten als inaktiv und werden nicht übernommen?
5. Wo werden Verstorbene, Inschriften, Grabnummern und Genehmigungen heute erfasst?
6. Welche Dateien liegen außerhalb von DIESTEIN im Drive und gehören zu denselben Kunden?
7. Was braucht der Steuerberater als Nachweis für die offenen Posten am Stichtag?
8. Wer hat Administratorzugang zum DIESTEIN-Server, und wer betreut ihn?
