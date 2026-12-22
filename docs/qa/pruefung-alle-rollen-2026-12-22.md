# Prüfung mit allen Rollen, 22.12.2026

Geprüft wurden Code, Abläufe und Bedienung. Grundlage: lokaler Produktionsbau mit Testdaten, Rechner 1440 × 900 und Handy 390 × 844. Dokumentdienst, Mailversand, Virenprüfung und KI-Anbieter sind lokal Ersatzdienste; ihr echter Betrieb ist damit nicht belegt.

## Umfang

- Alle erreichbaren Seiten für 11 Rollen in beiden Größen: keine Serverfehler, keine Skriptfehler, kein seitliches Überlaufen.
- Durchgespielt: Kunde → Anfrage → Planung → Angebot → Annahme → Auftrag; Absage; Storno-Fenster; Zahlung lösen; Urlaub beantragen und zurückziehen; Einsatz absagen, während die Zeit läuft; Datenwechsel; Planung und Werkstatt ohne Kundenrechte.

## Funde und Änderungen

| Gewicht | Fund | Änderung |
| --- | --- | --- |
| Hoch | Von der Anfrage führte kein Weg ins Studio; neue Kunden ohne Auftrag ließen sich gar nicht planen. | Planung hängt an Kunde und Anfrage. Kunde, Vorhaben und Herkunft gehen bis in den Auftrag mit (Migration 0053). |
| Hoch | Der Stand einer Anfrage blieb stehen, auch wenn das Angebot längst angenommen war. | In Planung, Angeboten und Gewonnen folgen der Arbeit. |
| Hoch | Falsch zugeordnete Zahlungen und Rücklastschriften ließen sich nicht berichtigen. | Zuordnung lösen, Ein- und Ausgang verbinden (Migration 0052). |
| Hoch | Angebote konnten nicht abgesagt, Aufträge nicht storniert werden. | Beides mit Grund; Termine, Reservierungen und Arbeitspakete folgen. |
| Mittel | „Planung beginnen“ in der Anfrage änderte nur den Status. | Klar benannt; „Planung beginnen“ öffnet jetzt das Studio. |
| Mittel | Name und Auftrag einer Planung waren nach dem Anlegen fest. | „Name & Zuordnung“ im Projektmenü. |
| Mittel | Beim Lösen einer Zahlung fehlte, um welchen Beleg es geht. | Beleg und Betrag stehen im Fenster. |
| Mittel | Eine laufende Zeit ließ sich nach Absage des Einsatzes nicht beenden. | Pause und Feierabend gehen weiter. |
| Niedrig | Kopfzeile im Studio sprang beim Speichern um eine Zeile. | Bleibt einzeilig; ein KI-Hinweis bekommt eine eigene Zeile. Die erste Fassung verdeckte dabei Schritte, gefunden im Browsertest und behoben. |
| Niedrig | Eingabefelder im Datenwechsel ohne Gestaltung; Beträge im Storno-Fenster am Handy abgeschnitten. | Behoben. |
| Niedrig | Abgesagtes Angebot bot weiter „Per E-Mail senden“ an. | Entfällt. |

Fehlalarme: „null“ in der Auswertung ist das Zahlwort („Balken beginnen bei null“); Kennungen in Dateinamen stammen aus älteren Testdaten.

## Prüfungen

| Prüfung | Ergebnis |
| --- | --- |
| `pnpm check` | 0 Fehler, 0 Warnungen |
| `pnpm test` (Vitest) | 884 von 884 bestanden |
| PostgreSQL-Integration | 207 von 207 bestanden |
| Browsertests (Playwright, Chromium), vollständig | 125 bestanden, 2 fehlgeschlagen, 3 übersprungen |
| Betroffene Browsertests nach der Korrektur wiederholt | 20 von 20 bestanden, darunter beide zuvor roten |
| `pnpm build`, `pnpm security:check`, `pnpm requirements` | erfolgreich |

Die zwei roten Tests: Der eine zeigte den Fehler in der Studio-Kopfzeile. Der andere wartete unter hoher Rechnerlast zu kurz auf das 3D-Bild; die Inschrift stand im Fehlerbild richtig. Nach der Korrektur lief nicht noch einmal der ganze Browserlauf, sondern die drei betroffenen Testdateien.

Nicht geprüft: Safari und iPhone, echter Mailversand, echter Dokumentdienst, echte KI-Antworten in diesem Durchgang. Kauf mit Wareneingang, Urlaubsentscheidung durch die Personalstelle und das Kundenportal wurden diesmal nicht von Hand durchgespielt; dafür liefen die automatischen Tests.
