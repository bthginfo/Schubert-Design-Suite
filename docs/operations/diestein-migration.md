# Datenübernahme aus DIESTEIN – Konzept

Stand: 09.12.2026. Grundlage: die Datenübernahme der Suite (Code, Tests, Oberfläche im Testbetrieb) und öffentliche Angaben des Herstellers. Es lag **keine** echte Exportdatei aus DIESTEIN und kein Zugang zu Schuberts Installation vor. Was sich nicht belegen ließ, ist als „zu klären“ markiert.

„DIESTEIN“ ist der Produktname, unter dem Schubert die Software kennt. Hersteller ist die **DIETRICH Software GmbH** in Volkach; auf ihrer Website heißt die Lösung heute „DIETRICH ERP“.

## Kurzfassung

- **Stammdaten und offene Vorgänge** werden in der Suite als bearbeitbare Datensätze angelegt. **Die Historie** (alte Angebote, Aufträge, Rechnungen) kommt als unveränderte PDF-Originale in die Kundenakte und wird nicht neu erfasst.
- Jeder Datensatz behält seine DIESTEIN-Nummer. Daran erkennt die Suite ihn wieder; dieselbe Liste zweimal einzulesen erzeugt keine Dubletten.
- Umgestellt wird an einem **Stichtag**: In DIESTEIN wird nichts mehr gebucht, die letzten Änderungen werden nachgeladen, Anzahlen und Summen werden verglichen. Danach bleibt DIESTEIN nur noch zum Nachschlagen.
- Die Datenübernahme der Suite liest jetzt deutsche Excel- und CSV-Listen, schlägt die Spaltenzuordnung vor und führt in vier Schritten durch den Ablauf. Die beiden Fehler aus der ersten Prüfung sind behoben. Offen sind vor allem Grabstätten, Ansprechpartner und die Zuordnung vieler PDFs auf einmal (Abschnitt 5).

## 1. Was über DIESTEIN belegt ist

| Thema | Stand | Quelle |
|---|---|---|
| Hersteller | DIETRICH Software GmbH, Sonnenstraße 14, 97332 Volkach. Support: 09381 84699-0, support@dietrich-software.de, Mo–Do 8:30–16:00, Fr bis 14:00. | [Kontakt](https://www.dietrich-software.de/kontakt), [Fachpresse 2020](https://www.natursteinonline.de/portal/news/neuheiten-2020-von-dietrich-software) |
| Bereiche | Adressen (Kunden, Interessenten, Lieferanten, Ansprechpartner), Artikel und Preisgruppen, Angebote, Aufträge, Werklisten, Lieferscheine, Abschlags- und Lieferrechnungen, Gutschriften, offene Posten mit Mahnwesen, Kasse, Kalender, Dokumentenablage am Beleg | [ERP](https://www.dietrich-software.de/buerosoftware_fuer_Steinmetze_und_Natursteinbetriebe-Naturstein_Software-EDV_Steinmetz) |
| Grabmal | Friedhofs- und Gebührenverwaltung, Friedhofssatzung, Genehmigungsanträge aus dem Auftrag, Dokumentensuche nach Friedhof, Name des Verstorbenen und Grabnummer, Unikatlager mit Lagernummer | [Grabmal](https://www.dietrich-software.de/grabmale_verkaufen-Software_Steinmetz-Programm_Steinmetze) |
| Lager | Rohplatten mit Blocknummer und Lagerort, Reststücke, Fotos, Inventur | [MaWi](https://www.dietrich-software.de/Lagerverwaltung_Naturstein-Grabmallager-Natursteinlager_mit_Barcode_Verschnittoptimierung) |
| Belegte Schnittstellen | GAEB/ONLV, X-Rechnung, „Schnittstellen zur Finanzbuchhaltung“ (Produkt nicht genannt), Import von Zahlungseingängen, Archivierung beim Belegversand, Schnittstellen zu Drittsoftware als Individualprogrammierung | [ERP](https://www.dietrich-software.de/buerosoftware_fuer_Steinmetze_und_Natursteinbetriebe-Naturstein_Software-EDV_Steinmetz), [Dienstleistungen](https://www.dietrich-software.de/Steinmetz_Software-Naturstein_Warenwirtschaft) |
| **Nicht belegt – zu klären** | Datenbank, direkter Lesezugriff, Excel-/CSV-Ausgabe der Listen, DATEV-Format, Ausgabe aller Beleg-PDFs auf einmal, ein Datenexport durch den Hersteller, Versionsbezeichnungen | – |

Der Exportweg steht deshalb erst nach Phase 1 fest. Das Konzept trägt jeden Weg, weil die Suite in allen Fällen Tabellen (Excel oder CSV) und PDF-Dateien entgegennimmt.

## 2. Vorgehen in sechs Phasen

| Phase | Inhalt | Wer | Aufwand (grob) |
|---|---|---|---|
| **1 Bestandsaufnahme & Export** | Fragen aus Abschnitt 6 klären. Je Bereich eine Musterliste mit 20–50 Zeilen ziehen. Exportweg wählen: **A)** Lesezugriff oder Sicherung der Datenbank (vollständig und wiederholbar, bevorzugt, wenn DIETRICH ihn zulässt), **B)** Listen aus der Oberfläche nach Excel (ohne Hersteller möglich, oft unvollständig bei Ansprechpartnern und Grabstellen), **C)** Export durch DIETRICH gegen Rechnung. | Inhaber, Büro, Entwicklung, DIETRICH-Support | 2–3 Tage im Betrieb, dazu Wartezeit auf den Hersteller |
| **2 Stammdaten** | Reihenfolge: Kunden → Lieferanten → Artikel → Friedhöfe, Grabstätten, Objekte. Vorher bereinigen (Abschnitt 4). Erst Probelauf im Testbetrieb, dann echt. | Büro bereinigt und prüft, Entwicklung begleitet | 3–5 Tage |
| **3 Laufende Vorgänge** | Nur was am Stichtag offen ist: laufende Aufträge als Entwurf mit Originalnummer; offene Angebote von Hand neu anlegen (es sind wenige, Positionen lassen sich nicht einlesen); offene Rechnungen als Altrechnung mit offenem Betrag. | Büro, Buchhaltung | 2–3 Tage |
| **4 Historie als Archiv** | Abgeschlossene Belege als PDF an Kunde oder Auftrag hängen, jüngste Jahre zuerst. Keine Neuerfassung. | Entwicklung, Büro prüft Stichproben | 2–5 Tage, je nach Exportweg der PDFs |
| **5 Parallelbetrieb & Stichtag** | 2–4 Wochen: Neues entsteht in der Suite, DIESTEIN nur noch für Altvorgänge. Stichtag am besten ein Monatsende: Buchungsstopp in DIESTEIN, Summenlisten ausdrucken, letzte Nachlieferung einlesen, Wechsel in der Suite abschließen. | Inhaber entscheidet, Buchhaltung bestätigt | 1 Tag |
| **6 Abgleich & Kontrolle** | Anzahl Kunden, Lieferanten, Artikel, Aufträge; Summe der Rechnungen netto und brutto; Summe der offenen Posten. Dazu 20 Stichproben ganzer Akten (Kunde → Grab → Auftrag → Rechnung → PDF). Die Suite gibt den Wechsel nur frei, wenn die eingetragenen Sollzahlen genau stimmen. | Buchhaltung, Steuerberater bei offenen Posten | 1–2 Tage |

**Warum alte Belege nicht neu angelegt werden.** Eine ausgestellte Rechnung darf nicht verändert werden (GoBD). Beim Neuanlegen entstünde ein zweites Dokument mit neuem Datum, anderem Aussehen und möglicherweise anderer Rundung – eine andere Rechnung als die, die der Kunde hat. Die Suite übernimmt Altrechnungen deshalb mit Originalnummer, Originaldatum, Beträgen und der unveränderten PDF-Datei, ohne sie neu auszustellen. Für die Zeit vor dem Stichtag bleibt DIESTEIN das maßgebliche Archiv; der Lesezugang muss für die Dauer der Aufbewahrungsfrist erhalten bleiben.

**Wichtig für den Zeitplan.** Sobald Altrechnungen oder Zahlungen eingelesen sind, sperrt die Suite Rechnungsausstellung, Zahlungsbuchungen, Mahnläufe und den E-Mail-Versand nach außen, bis der Wechsel freigegeben ist. Stammdaten deshalb vorher übernehmen, Finanzdaten erst am Stichtag.

## 3. Zuordnung DIESTEIN → Suite

Die Spaltennamen aus DIESTEIN stehen erst mit den Musterlisten fest. Die Zielfelder sind die tatsächlichen Feldnamen der Suite.

| DIESTEIN-Bereich | Suite-Modul | Felder | Einlesen heute |
|---|---|---|---|
| Kunden, Interessenten | `customers` | `legacy_id` und `number` = Kundennummer, `name`, `email`, `phone`, `street`, `postal_code`, `city`, `country` | Ja. `party_type`, `vat_id`, `payment_days`, `notes` noch nicht. |
| Lieferanten | `suppliers` | wie Kunden, `number` = Lieferantennummer | Ja, gleiche Einschränkung |
| Ansprechpartner | – (Tabelle `contacts` ohne Oberfläche) | Name, `email`, `phone`, `purpose` | Nein |
| Artikel, Leistungen | `products` | `legacy_id`, `sku` = Artikelnummer, `name`, `unit`, `kind`, `description` | Ja, ohne Maße und Preise. Einkaufspreise getrennt über „Preislisten“ je Lieferant. |
| Friedhöfe | `cemeteries` | `name`, `city`, `administration`, `source_url`, `rules_valid_until` | Nein – wenige Einträge, von Hand |
| Grabstellen | `graves` | `name`, `cemetery_id`, `grave_number`, `grave_type`, `customer_id`, `usage_until`, `permit_required` | Nein |
| Baustellen, Objekte | `sites` | `name`, `customer_id`, `street`, `postal_code`, `city` | Nein |
| Laufende Aufträge | `orders` | `number` = Auftragsnummer, `title`, `customer_legacy_id`, `due_date`, `budget_net` | Ja, als Entwurf ohne Positionen. `site_id`, `grave_plot_id`, `business_unit` danach von Hand. |
| Offene Angebote | `quotes` | – | Nein – von Hand neu anlegen, altes PDF anhängen |
| Rechnungen, Gutschriften | `invoices` (Altrechnung) | `number`, `issued_at`, `service_date`, `due_date`, `net_total`, `tax_total`, `gross_total`, `currency`, `customer_legacy_id`, `order_legacy_id`, `document_id` (PDF Pflicht) | Ja. Das PDF muss je Zeile einzeln gewählt werden. |
| Offene Posten | Forderung an der Rechnung | `open_amount` | Ja, zusammen mit der Rechnung |
| Zahlungen | `payments` | `direction`, `amount`, `currency`, `booking_date`, `reference` | Ja, unverrechnet. Meist unnötig, wenn `open_amount` stimmt. |
| Offene Eingangsrechnungen | `supplier-invoices` | – | Nein – von Hand |
| Lager, Rohplatten, Unikate | `stock` | `name`, `product_id`, `kind`, `lot_number`, `quantity`, `unit`, `width_mm`, `height_mm`, `thickness_mm`, `cost_total` | Nein – Empfehlung: Inventur am Stichtag in der Suite |
| Beleg-PDFs, Zeichnungen, Fotos | `documents` | Verknüpfung über `customer_legacy_id` oder `order_legacy_id` | Ja per ZIP-Ordner, in Schritten von 20 Dateien |
| Mitarbeitende | `team` | `name`, `email`, `team_name` | Ja, als Entwurf |

**Originalnummern.** Kunden-, Auftrags- und Rechnungsnummern werden unverändert in `number` übernommen und zusätzlich als Nummer des bisherigen Systems gespeichert (`legacy_id_map`). Kunden und Lieferanten teilen sich in der Suite einen Nummernraum: Gibt es die Nummer 10001 in DIESTEIN als Kunde und als Lieferant, braucht eine Seite ein Präfix (zum Beispiel `L-10001`). Eine doppelte Nummer bricht die ganze Übernahme ab; es wird nichts halb gespeichert. Die neuen Nummernkreise müssen am Stichtag **oberhalb** der höchsten DIESTEIN-Nummer beginnen. Automatisch geschieht das nur bei Nummern der Form `…-2026-0123`; sonst den Startwert in den Nummernkreis-Einstellungen von Hand setzen.

**Dubletten.** Dieselbe Nummer mit gleichem Inhalt wird als Dublette erkannt und nicht doppelt angelegt. Dieselbe Nummer mit geändertem Inhalt wird als Konflikt abgewiesen. Zeilen ohne Nummer werden nicht angenommen. Eine Erkennung „gleicher Name, gleiche Adresse, andere Nummer“ gibt es nicht; solche Fälle vor dem Einlesen in der Liste bereinigen.

## 4. Datenqualität vor dem Einlesen

1. **Nur Daten mit Grund übernehmen (DSGVO).** Aktive Kunden, Kunden mit offenem Vorgang, Kunden mit Belegen innerhalb der Aufbewahrungsfrist, Grabstellen mit laufendem Nutzungsrecht oder Gewährleistung. Interessenten ohne Auftrag und ohne Kontakt seit mehreren Jahren bleiben in DIESTEIN und werden dort gelöscht. Die Grenze (Vorschlag: 3 Jahre) legt der Inhaber fest.
2. **Aufbewahrung.** Rechnungen und Buchungsbelege 8 Jahre, Bücher und Abschlüsse 10 Jahre, Geschäftsbriefe wie Angebote und Auftragsbestätigungen 6 Jahre, jeweils ab Ende des Kalenderjahres. Mit dem Steuerberater bestätigen. Die Frist beginnt durch den Wechsel nicht neu; das Originaldatum wird mit übernommen.
3. **Dubletten** in DIESTEIN oder in der Liste zusammenführen: nach Name und PLZ sowie nach E-Mail sortieren, Zweifelsfälle entscheidet das Büro.
4. **Pflichtangaben.** Jede Zeile braucht Nummer und Name. Kunden ohne Namen oder Sammelkunden wie „Barverkauf“ entfallen.
5. **Adressen.** Straße und Hausnummer in einer Spalte, PLZ als Text (führende Null), Land als Kürzel (`DE`), eine E-Mail-Adresse je Feld. Offensichtlich ungültige E-Mail-Adressen legt die Suite zur Korrektur vor.
6. **Listenformat.** Excel (erstes Blatt) oder CSV mit einer Zeile Überschriften, höchstens 5.000 Zeilen je Datei. Umlaute aus Windows-Programmen, Trennzeichen (Semikolon, Komma, Tabulator), Datumsangaben wie `31.12.2025` und Beträge wie `1.234,56 €` liest die Suite selbst richtig. Ein Betrag wie `1.234` ohne Komma ist nicht eindeutig und wird zur Prüfung vorgelegt.
7. **Verstorbene und Inschriften** stehen in DIESTEIN vermutlich am Auftrag oder an der Grabstelle (zu klären). Sie gehören in die Notiz der Grabstätte, nicht in den Kundenstamm.

## 5. Stand der Suite

**Im Dezember 2026 behoben und getestet** (Einzeltests, Prüfung gegen PostgreSQL, Durchlauf im Browser):

| Was | Wirkung |
|---|---|
| Spaltenzuordnung wurde verkehrt herum ausgewertet | Die Zuordnung aus der Oberfläche kommt jetzt bei den Zeilen an. Früher gespeicherte Zuordnungen werden erkannt und weiter richtig gelesen. |
| Im Abschluss des Wechsels ließ sich keine eingelesene Datei auswählen | Die Auswahl funktioniert für alle, die die Datenübernahme bedienen dürfen, und nur für diese. |
| Herkunft und Inhalt waren je nach Einstieg fest vorgegeben | Beide Einstiege fragen jetzt „Woher stammt die Datei?“ und „Was enthält die Datei?“. Die Herkunft ist bewusst nicht vorbelegt: Eine falsch als DIESTEIN gekennzeichnete Liste würde ihre Kunden später nicht wiederfinden. |
| Windows-Listen wurden falsch gelesen | Zeichensatz, Trennzeichen, deutsches Datum, deutsche Beträge und gängige Einheiten (Stk, m², lfm) werden erkannt. Zeilen ohne DIESTEIN-Nummer werden mit einem klaren Satz abgewiesen. |
| Bedienung für das Büro | Vier Schritte am Kopf jeder Seite (Datei wählen · Spalten zuordnen · Prüfen · Übernehmen), deutsche Feldnamen, Vorschlag der Zuordnung aus den Überschriften der Datei (KdNr, Name1, Straße, PLZ …), „alle Zeilen ohne Hinweis auswählen“, verständliche Texte beim Abschluss des Wechsels. |

Unverändert gilt: Das Original wird mit Prüfsumme abgelegt und vor der Nutzung geprüft. Übernommen wird nur, was ausgewählt und bestätigt ist, ganz oder gar nicht. Eine Übernahme lässt sich zurücknehmen, solange die Datensätze unbenutzt sind; Altrechnungen und Zahlungen bewusst nicht.

**Nicht geprüft:** der Weg einer echten Datei vom Hochladen bis zur Prüfliste im Testbetrieb, weil dessen Dateispeicher nicht erreichbar ist. Das Einlesen selbst ist gegen die Datenbank getestet. Vor dem ersten echten Lauf einmal mit einer Musterliste im Produktivsystem durchspielen.

**Offene Lücken, nach Priorität** (S = bis 1 Tag, M = 2–4 Tage, L = mehr als 1 Woche):

| # | Was | Warum | Größe |
|---|---|---|---|
| 1 | Friedhöfe, Grabstätten und Objekte einlesen, mit Bezug auf die Kundennummer | Kern des Grabmalgeschäfts: Nachschriften und Folgeaufträge brauchen die Grabstelle. | M |
| 2 | Kundenangaben vervollständigen (`party_type`, `vat_id`, `payment_days`, `notes`) und Ansprechpartner einlesen | Sonst gehen Zahlungsziel, USt-ID und Bemerkungen verloren. | M |
| 3 | Viele Dokumente auf einmal zuordnen: Kunden- oder Belegnummer aus dem Dateinamen oder einer Begleitliste lesen; Rechnungs-PDF automatisch zur Rechnungszeile | Heute je ZIP höchstens 40 MB und 2.000 Dateien, je Schritt 20 Dateien von Hand. Für ein Belegarchiv über Jahre nicht machbar. | M–L |
| 4 | Erneutes Einlesen mit Aktualisierung; Rücknahme gibt die Nummer wieder frei | Heute wird jede Änderung als Konflikt abgewiesen. Die letzte Nachlieferung am Stichtag braucht das für geänderte Kunden. | M |
| 5 | Ähnlichkeitsprüfung gegen vorhandene Kunden (Name und PLZ, E-Mail) | Verhindert Dubletten zu Kunden, die schon in der Suite angelegt wurden. | M |
| 6 | Bericht vor der Übernahme (neu, Dublette, Konflikt, Summen) zum Ausdrucken | Grundlage für den Abgleich in Phase 6. | S–M |
| 7 | Nummernkreise beim Abschluss auch für das tatsächliche DIESTEIN-Nummernformat anheben | Sonst droht eine doppelte Nummer nach dem Stichtag. | S |
| 8 | Feste DIESTEIN-Vorlage je Liste | Erst sinnvoll, wenn Musterlisten vorliegen; bis dahin greift der Vorschlag aus den Überschriften. | S |
| 9 | Direktes Lesen der DIESTEIN-Datenbank | Nur wenn DIETRICH den Lesezugriff bestätigt; ersetzt viele Einzellisten. | L |

Nicht empfohlen: alte Angebots- und Auftragspositionen sowie alte Lagerbestände einzulesen. Der Aufwand ist hoch, der Nutzen gering; PDF-Archiv und Stichtagsinventur decken den Bedarf.

## 6. Offene Fragen

**An DIETRICH Software (Support):**

1. Welche Version und welche Module sind bei Schubert lizenziert?
2. Welche Datenbank liegt darunter, in welcher Version, auf welchem Rechner?
3. Bekommen wir einen Nur-Lese-Zugang oder eine vollständige Sicherung samt Tabellenbeschreibung? Erlaubt der Lizenzvertrag das?
4. Welche Listen lassen sich nach Excel oder CSV ausgeben (Adressen, Ansprechpartner, Artikel, Friedhöfe und Grabstellen, Aufträge, Rechnungsausgangsbuch, offene Posten, Lager)?
5. Wo liegen die archivierten Beleg-PDFs und verknüpften Dateien, und wie sind sie benannt? Lassen sie sich gesammelt mit Kunden- und Belegnummer ausgeben?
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
