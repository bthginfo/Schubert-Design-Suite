# Prüfung mit allen Rollen, 22.12.2026

Geprüft wurden Code, Abläufe und Bedienung. Grundlage: lokaler Produktionsbau mit Testdaten, Rechner 1440 × 900 und Handy 390 × 844. Dokumentdienst, Mailversand, Virenprüfung und KI-Anbieter sind lokal Ersatzdienste; ihr echter Betrieb ist damit nicht belegt.

## Umfang

- Alle erreichbaren Seiten für 11 Rollen in beiden Größen: keine Serverfehler, keine Skriptfehler, kein seitliches Überlaufen.
- Durchgespielt: Kunde → Anfrage → Planung → Angebot → Annahme → Auftrag; Absage; Storno-Fenster; Zahlung lösen; Urlaub beantragen, zurückziehen und genehmigen, mit allen Personalgrundlagen; Einsatz absagen, während die Zeit läuft; Wareneingang; Plan teilen und als Gast am Handy ansehen; Datenwechsel; Planung und Werkstatt ohne Kundenrechte.

## Funde und Änderungen

| Gewicht | Fund | Änderung |
| --- | --- | --- |
| Hoch | Von der Anfrage führte kein Weg ins Studio; neue Kunden ohne Auftrag ließen sich gar nicht planen. | Planung hängt an Kunde und Anfrage. Kunde, Vorhaben und Herkunft gehen bis in den Auftrag mit (Migration 0053). |
| Hoch | Der Stand einer Anfrage blieb stehen, auch wenn das Angebot längst angenommen war. | In Planung, Angeboten und Gewonnen folgen der Arbeit. |
| Hoch | Falsch zugeordnete Zahlungen und Rücklastschriften ließen sich nicht berichtigen. | Zuordnung lösen, Ein- und Ausgang verbinden (Migration 0052). |
| Hoch | Angebote konnten nicht abgesagt, Aufträge nicht storniert werden. | Beides mit Grund; Termine, Reservierungen und Arbeitspakete folgen. |
| Hoch | Feiertagskalender, Zeitkonto-Eröffnungen und Zeitkonto-Gutschriften ließen sich nicht bestätigen (Serverfehler). Ohne Kalender war kein bezahlter Urlaub genehmigbar. | Eigene Schutzfunktion in der Datenbank (Migration 0054). Eine Prüfung gleicht jetzt alle Trigger mit ihren Tabellen ab. |
| Mittel | Was einer Urlaubsgenehmigung fehlt, erfuhr man erst nach dem Passwort und nur Stück für Stück. | Das Fenster nennt es vorher und führt hin. |
| Mittel | Feiertage waren von Hand als JJJJ-MM-TT zu tippen; beim Bestätigen von Personalgrundlagen fehlten die Werte im Fenster. | „Gesetzliche Feiertage einsetzen“ je Bundesland, deutsches Datum, Werte sichtbar. |
| Mittel | „Planung beginnen“ in der Anfrage änderte nur den Status. | Klar benannt; „Planung beginnen“ öffnet jetzt das Studio. |
| Mittel | Name und Auftrag einer Planung waren nach dem Anlegen fest. | „Name & Zuordnung“ im Projektmenü. |
| Mittel | Beim Lösen einer Zahlung fehlte, um welchen Beleg es geht. | Beleg und Betrag stehen im Fenster. |
| Mittel | Eine laufende Zeit ließ sich nach Absage des Einsatzes nicht beenden. | Pause und Feierabend gehen weiter. |
| Niedrig | Kopfzeile im Studio sprang beim Speichern um eine Zeile. | Bleibt einzeilig; ein KI-Hinweis bekommt eine eigene Zeile. Die erste Fassung verdeckte dabei Schritte, gefunden im Browsertest und behoben. |
| Niedrig | Eingabefelder im Datenwechsel ohne Gestaltung; Beträge im Storno-Fenster am Handy abgeschnitten. | Behoben. |
| Niedrig | Abgesagtes Angebot bot weiter „Per E-Mail senden“ an. | Entfällt. |

Fehlalarme: „null“ in der Auswertung ist das Zahlwort („Balken beginnen bei null“); Kennungen in Dateinamen stammen aus älteren Testdaten.

## Prüfungen auf dem Endstand

| Prüfung | Ergebnis |
| --- | --- |
| `pnpm check` | 0 Fehler, 0 Warnungen |
| `pnpm test` (Vitest) | 890 von 890 bestanden |
| PostgreSQL-Integration | 208 von 208 bestanden |
| Browsertests (Playwright, Chromium), vollständig | 127 bestanden, 0 fehlgeschlagen, 3 übersprungen |
| `pnpm build`, `pnpm security:check`, `pnpm requirements` | erfolgreich |

Ein früherer Lauf hatte zwei rote Tests: die Studio-Kopfzeile (Fehler, behoben) und eine zu kurze Wartezeit auf das 3D-Bild unter hoher Rechnerlast (kein Fehler der Suite).

Nicht geprüft: Safari und iPhone, echter Mailversand, echter Dokumentdienst, echte KI-Antworten in diesem Durchgang. Übersprungen sind zwei Tests mit dem echten Dokumentdienst und einer mit Live-Abruf der Herstellerkataloge.

Nachtrag 23.12.: Die Werkstatt bucht Wareneingänge jetzt selbst, ohne Preise, Entwürfe und Lieferantenstamm. Dabei gefunden und behoben: Nettobetrag und Rabatt einzelner Positionen wurden an Rollen ohne Preisrecht mitgeliefert, obwohl der Einzelpreis ausgeblendet war.

Nachtrag 23.12., zweiter Teil: Der Produktionsbuild bricht jetzt ab, wenn der Datenbank eine Migration des Stands fehlt (geprüft mit fehlender und mit geänderter Migration). Der Wareneingang schlägt Artikel und offene Menge vor. Die Feiertagsregion ist eine Auswahl der Bundesländer; „RLP“, „DE-RP“ und „Rheinland-Pfalz“ gelten als dieselbe Region. „Heute“ zeigt erwartete und überfällige Lieferungen. Dabei gefunden und behoben: Eine Platte, die schon vollständig im Bestand ist, wurde beim Wareneingang angeboten und dann abgelehnt.

Nachtrag 23.12., dritter Teil: Die Wiederherstellung wurde lokal mit Testdaten geprobt und war defekt; Funde und Behebung stehen in [Sicherung und Wiederanlauf](../operations/restore.md). Im Wareneingang lässt sich der Lieferschein direkt fotografieren. Nach dem Anlegen einer neuen Platte geht die Buchung an derselben Stelle weiter. Überfällige Lieferungen melden sich einmal je zugesagtem Termin. Dabei gefunden und behoben: Beim Wareneingang ließ sich ein Dokument angeben, das die buchende Person nicht lesen darf; das wird jetzt abgewiesen. Lokal läuft kein Dokumentdienst: Die Verknüpfung nach der Sicherheitsprüfung wurde mit einem von Hand freigegebenen Testfoto geprüft.

Nachtrag 23.12., vierter Teil: Der Stand der Datensicherung war in der Suite nirgends sichtbar, die letzte Live-Sicherung stammte vom 28.10. (seitdem keine fachlichen Änderungen). Neu: Anzeige unter System & Dienste, auch für Inhaber, „Jetzt sichern“, Mitteilung mit Aufgabe nach acht Tagen ohne Sicherung und mindestens eine Sicherung pro Woche.
