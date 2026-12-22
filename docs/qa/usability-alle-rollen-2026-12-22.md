# Usability-Test über alle Rollen und neue Abläufe · 22.12.2026

Geprüft wurde ein Produktions-Build mit synthetischen Daten in Chromium, Desktop (1440 × 900) und Handy (390 × 844).

## Was dabei nicht geprüft wurde

- Kein Test mit echten Mitarbeitenden oder Kunden. Die Abläufe wurden durch Skripte gespielt und anhand der Bilder beurteilt.
- Kein echter KI-Dienst, kein echter Mailversand, kein echter Dokumentdienst. Diese laufen lokal als Ersatz oder zeigen, dass sie nicht eingerichtet sind.
- Keine echten Preislisten und keine eigenen Plattenfotos.
- Kein Safari und kein Firefox.

## Neu gebaut

| Ablauf | Ergebnis |
| --- | --- |
| Aus der Planung ein Angebot machen | Steine, Beläge, Inschriften und Produkte werden als Positionen übernommen. Preis nur bei genau einem bestätigten, gültigen Verkaufspreis. Gespeichert wird erst durch den Nutzer. |
| Bad einrichten | Vier Einrichtungen werden im eigenen Raum gezeigt und mit einem Tipp gesetzt. Türen bleiben frei. |
| Zuletzt geplant | Die Produkte der jüngsten Planungen stehen vor der Suche, passend zur Planungsart. |
| Wandleuchten | Geben in der 3D-Ansicht Licht ab. |

## Durchlauf aller Rollen

Elf Rollen, je Desktop und Handy, insgesamt 1.220 Seitenaufrufe. Je Seite geprüft: axe (WCAG 2.2 A/AA), seitliches Verrutschen, Konsolen- und Serverfehler, technische Kennungen im Text, Ladezeit.

Geschäftsführung, Büro, Finanzen, Planung, Disposition, Werkstatt, Mitarbeitende, Personal, Steuerberatung, Technik, Superadmin. Dazu die Kundensicht über den Link zum Ansehen (Grab und Bad, Desktop und Handy).

Kein seitliches Verrutschen, keine Konsolenfehler, keine Serverfehler im gebauten Stand.

Durchgespielte Aufgaben: Anfrage bis Auftrag (Büro), Einsatz mit Zeiterfassung bis Feierabend (Mitarbeitende, Handy), Raum mit Tür und Waschtisch planen (Planung, Handy), Bad einrichten und als Angebot speichern (Büro). Das Ausstellen und Bezahlen von Rechnungen decken die Browsertests ab; der zusätzliche Durchgang von Hand fand nur eine bereits bezahlte Beispielrechnung vor.

## Funde und Änderungen

| Nr. | Gewicht | Fund | Änderung |
| --- | --- | --- | --- |
| U01 | Hoch | Am Handy blieb für die 3D-Ansicht nur etwa ein Fünftel des Bildschirms (175 px mit gewähltem Bauteil). | Name und Knöpfe in einer Zeile, Bedienung der Ansicht in einer statt drei Zeilen. Ohne Auswahl jetzt 379 px. |
| U02 | Hoch | Neben dem offenen Eigenschaften-Feld waren „Foto erstellen“ und „3D-Datei“ abgeschnitten, bei 1100 px gar nicht erreichbar. | Die Leiste richtet sich nach der Breite der Ansicht. |
| U03 | Mittel | Der Steuerberatung wurde „Diese Schritte bringen Sie zum ersten Auftrag“ mit „Arbeitszeit erfassen“ gezeigt. | Einstieg erscheint nur noch, wo er passt. |
| U04 | Mittel | Regeln verlangten im Fachbereich technische Wörter wie `invoice_format`. | Auswahl mit deutschen Namen. |
| U05 | Mittel | 14 breite Tabellen ließen sich am Handy nicht mit der Tastatur verschieben (axe). | Alle mit der vorhandenen Bedienhilfe ausgestattet. |
| U06 | Niedrig | Ein aus der Planung angelegtes Angebot zeigte in der Notiz eine rohe Adresse. | „Planung öffnen“ und „Anfrage öffnen“ als Link. |
| U07 | Niedrig | Unter „Zuletzt geplant“ standen im Bad auch Grabartikel. | Nur passende Arten, höchstens vier. |
| U08 | Niedrig | „Spiegel, WC, wandhängend“ las sich in Aufzählungen falsch. | „WC wandhängend“, geprüft gegen die Produktsuche. |
| U09 | Niedrig | Im Angebots-PDF brach „140 mm“ zwischen Zahl und Einheit um. | Maße bleiben in allen Geschäftsdokumenten zusammen. |

Fehlalarme nach Prüfung: Kennungen in Kundennamen und alten PDF-Dateinamen stammen aus Testdaten; die Zahl der offenen Aufgaben ist keine Obergrenze.

## Prüfungen auf dem Endstand

| Prüfung | Ergebnis |
| --- | --- |
| `pnpm check` | 0 Fehler, 0 Warnungen |
| `pnpm test` (Vitest) | 814 von 814 bestanden |
| PostgreSQL-Integration | 188 von 188 bestanden |
| Browsertests (Playwright, Chromium), vollständig | 118 bestanden, 0 fehlgeschlagen, 3 übersprungen |
| Nach den letzten Änderungen wiederholt: Studio, Naturstein, Auftragsübergabe, Teilen | 22 bestanden, davon ein neuer Test |
| `pnpm build`, `pnpm security:check` | erfolgreich |
| Angebots-PDF mit Positionen aus einer Planung | angesehen, Umbruch korrigiert (U09) |

Der vollständige Browserlauf lief vor drei kleinen Schlussänderungen: Bezeichnung „WC wandhängend“, Umbruch von Maßen im PDF und der neue Test zur 3D-Ansicht. Übersprungen sind zwei Tests mit dem echten Dokumentdienst und einer mit Live-Abruf der Herstellerkataloge.
