# Überarbeitung der gesamten Suite in fünf Durchgängen · 22.12.2026

Agentengestützte Prüfung der echten Anwendung in Chromium und gegen PostgreSQL 16, mit synthetischen Testkonten und Testdaten. Kein Test mit menschlichen Versuchspersonen, kein Test der Produktion.

## Was dabei nicht geprüft wurde

- **Antworten echter KI-Modelle.** Lokal lief ein Ersatzdienst, der das Protokoll und die Fehlerfälle nachbildet. Antwortqualität, Dauer und Kosten von Sonnet 5.6 und Opus 5.6 sind nicht gemessen.
- **Dateispeicher, Virenprüfung und E-Mail-Versand der Produktion.** Speicher und Virenprüfung waren lokale Ersatzdienste, ein Mailserver war nicht verbunden.
- **Rechnungsoriginale.** Das geänderte Layout wurde mit WeasyPrint erzeugt und angesehen. PDF/A-3b und Factur-X wurden nicht mit veraPDF oder einem Validator geprüft. Der Dokumentdienst braucht eine neue Auslieferung.
- **Freigaben.** Dieser Bericht ersetzt keine steuerliche, rechtliche oder technische Freigabe.
- **Andere Browser und echte Geräte.** Handy und Tablet wurden in Chromium nachgestellt.

## Die fünf Durchgänge

| Durchgang | Schwerpunkt | Wichtigste Ergebnisse |
| --- | --- | --- |
| 1 | Oberfläche und Fachlogik neu geprüft | Ruhige Arbeitsoberfläche statt Glasoptik, neue Navigation, Startseite, Einstellungen und Studio. 45 Logikfehler in Planung, Verkauf, Finanzen, Lager, Zeit und Zugriff mit Regressionstests behoben. |
| 2 | Büroablauf und Planungsstudio | Kunde direkt im Formular anlegen, Netto je Position, Raummaße im Plan ändern, Türen und Fenster durch Antippen der Wand, durchscheinende Wände in 3D. |
| 3 | Assistent, Hilfe und Arbeit je Rolle | Aufgabenbezogene Modellwahl und neue deutsche Anweisungen, Hilfe und Einführung je Rolle, Rechnung bis Zahlung und Mahnung, Wareneingang, Zuschnitt, Kundenportal, einheitliche Briefe, abgeleiteter Auftragsstand. |
| 4 | Unabhängige Durchsicht des Codes, Ersteinrichtung, leerer Betrieb | Die Ersteinrichtung über die Oberfläche war nicht durchführbar und ist repariert. Eine ersetzte Schlussrechnung rechnet bezahlte Anzahlungen wieder an. Fünf Schritte führen neue Betriebe durch den ersten Tag. |
| 5 | Usability-Test mit allen Rollen | Siehe unten. |

## Durchgang 5: Rollen

| Rolle | Ablauf | Ansicht |
| --- | --- | --- |
| Büro | Anfrage, Angebot, Prüfung, Freigabe, Veröffentlichung, Annahme, Auftrag, Rechnungsentwurf | Desktop |
| Einkauf (als Büro) | Bestellung, Freigabe, Wareneingang | Desktop |
| Disposition | Einsatz aus dem Auftrag anlegen und bestätigen | Desktop |
| Mitarbeiter | Tagesansicht, Einsatz, Stoppuhr, Pause, Feierabend | Handy |
| Planung | Grabmal mit Inschrift, Bad mit Tür und Arbeitsplatte, 3D, Präsentation | Desktop, Handy |
| Mitarbeiter im Studio | Planung öffnen, Ansichten und 3D | Tablet |
| Finanzen | Zahlung anlegen und zuordnen | Desktop |
| Kundin im Portal | Anmeldung, Angebot, Nachricht, Änderungswunsch öffnen, Antwort lesen | Handy |
| Personal, Geschäftsführung, Superadmin, Werkstatt, Technik, Steuerberatung | Startseite und die wichtigsten Seiten der Rolle angesehen, kein vollständiger Ablauf | Handy, Tablet oder Desktop |

### Funde und Änderungen

| ID | Schwere | Beobachtung | Änderung |
| --- | --- | --- | --- |
| R01 | Blockierend | „Einsatz anlegen“ im Auftrag endete auf einer Fehlerseite, weil der Kunde als unbekannter Filter mitgegeben wurde. | Links geben nur Bezüge weiter, die das Ziel kennt. Unit-Test über alle Folgeseiten eines Auftrags. |
| R02 | Hoch | Die Personalabteilung sah alle Kundenaufgaben, entgegen der Rollenbeschreibung. | Sie sieht nur eigene und selbst angelegte Aufgaben. PostgreSQL-Prüfung ergänzt. |
| R03 | Hoch | Zu einem vollständig berechneten Auftrag ließ sich ohne Hinweis eine zweite Rechnung vorbereiten. | Das Formular nennt vorhandene Rechnungen und Entwürfe. Vollständig stornierte zählen nicht. PostgreSQL-Prüfung ergänzt. |
| R04 | Mittel | Ein Auftrag blieb „In Klärung“, obwohl die strittige Rechnung bezahlt war. | Nur offene strittige Forderungen zählen. |
| R05 | Mittel | Unbestätigte Einsätze standen beim Mitarbeiter wie feste Termine. | Kennzeichnung auf der Startseite und im Einsatz. |
| R06 | Mittel | Der Auftrag nannte trotz geplantem Einsatz keinen passenden nächsten Schritt. | „Einsatz bestätigen“ mit direktem Link. |
| R07 | Mittel | Administration auf dem Tablet zu schmal, Knopf außerhalb des Bildes. | Bereichsauswahl als Liste bis 1000 px, Kopfzeilen brechen um. |
| R08 | Niedrig | Nachweisprotokoll auf dem Handy mit Status „Entwurf“ und doppeltem Titel. | Beides entfernt. |
| R09 | Niedrig | Fehlende Leerzeichen, doppelter Filterhinweis, keine Rückmeldung nach Sammelaktionen, technische Texte in der Zeiterfassung. | Bereinigt. |

## Prüfungen auf dem Endstand

Stand `15e02b3`:

| Prüfung | Ergebnis |
| --- | --- |
| `pnpm check` | 0 Fehler, 0 Warnungen |
| `pnpm test` (Vitest) | 728 von 728 bestanden |
| PostgreSQL-Integration | 180 von 180 bestanden |
| Browsertests (Playwright, Chromium) | 99 bestanden, 0 fehlgeschlagen, 7 übersprungen |
| Übersprungene Assistententests, einzeln mit lokalem Ersatzdienst | 4 von 4 bestanden |
| `pnpm build`, `pnpm security:check` | erfolgreich |
| axe (WCAG A/AA) für 7 Rollen, 51 Seitenaufrufe auf Desktop, Tablet und Handy, teils dunkel | keine Verstöße; ein Überlauf (R07) behoben |

Nicht ausgeführt: zwei Tests mit dem echten Dokumentdienst und ein Test mit Live-Abruf der Herstellerkataloge.

## Bewusst offen

- Früher hängen gebliebene Kontoauszug-Importe werden nicht automatisch repariert. Seit dem Nachtrag vom selben Tag lassen sie sich mit „Erneut einlesen“ neu starten.
- Zugeordnete Zahlungen haben keinen Weg, nur die Notiz zu ändern.
- Ein Angebot mit offenen Wahlpositionen lässt sich nur aus der Akte annehmen, nicht aus der Liste.
- Die Auswahlkarte im Studio kann Maßzahlen verdecken. Sie lässt sich schließen.
