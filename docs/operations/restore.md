# Sicherung und Wiederanlauf

## Aufbau

Der getrennte Backup-Dienst besitzt eine nur lesende PostgreSQL-Rolle sowie eine eigene private Blob-Ablage. Die Hauptanwendung kennt ausschließlich den Auslöser und öffentlichen Prüfschlüssel. Entschlüsselungsschlüssel, private Signatur und Schreibzugang zur Backup-Ablage gehören nicht in den Hauptserver. Snapshots sind per AES-256-GCM mit Zusatzdaten verschlüsselt, signiert und nach dem Schreiben privat zurückgelesen. Dateiübernahmen vergleichen SHA256 und vermeiden erneuten Transfer unveränderter Inhalte. Die aktuelle Konfiguration hält sieben Tage Sicherungen und begrenzt Ablage-/Transferbudgets.

Fachliche Änderungen markieren den Sicherungsstand als offen; gebündelte Jobs vermeiden eine Vollsicherung bei jedem Tastendruck. Der tägliche Abgleich ergänzt diese Auslösung. Auch ohne fachliche Änderung entsteht spätestens nach einer Woche eine neue Sicherung, damit die jüngste zum aktuellen Datenbankschema passt. Unter **Administration → System & Dienste** steht der letzte geprüfte Snapshot mit Datum und Umfang und ob es seitdem Änderungen gibt; dort lässt sich eine Sicherung auch von Hand anstoßen. Fehlt acht Tage lang ein neuer Snapshot, erhalten Superadmin, Inhaber und Technik-Admin einmal eine Mitteilung und Aufgabe. Bis zum 23.12.2026 fehlten Anzeige und Warnung, obwohl sie hier beschrieben waren. Ein noch offener Sicherungsstand ist kein erfolgreicher Restorepunkt.

Zulässige Löschungen werden zusätzlich als separat verschlüsseltes Journal gesichert. Bei einem Restore ist immer der **aktuellste** Journalstand anzuwenden, auch wenn der gewählte Snapshot älter ist. Identitäten werden über konkrete Dokument-/Personenbezüge entfernt; gleiche Bytes einer anderen zulässigen Akte dürfen dadurch nicht versehentlich gelöscht werden.

## Isolierter Probelauf

`scripts/restore-exercise.ts` darf nur mit eigens bereitgestellter Restore-Konfiguration laufen. Die Datei enthält einen Schutz gegen einen produktiven App-Modus. Sie erstellt ein isoliertes Schema und temporäre private Dateikopien. Sie prüft Snapshot-Signatur, Entschlüsselung, Tabellen, Referenzen und alle konkreten Datei-Hashes; anschließend werden aktuelles Löschjournal sowie Zugangs- und Ausgabesperren angewendet. Probelaufpfade und sichere Prüfergebnisse werden lokal protokolliert. Personenbezogene Klartextdaten und Schlüssel sind keine öffentlichen Testartefakte.

### Letzte Probe: 23.12.2026, lokal mit Testdaten

Stand der Datenbank: 56 Migrationen. Gesichert und in ein isoliertes Schema zurückgespielt wurden 216 Tabellen, 11.666 Zeilen, 447 Fremdschlüssel und 38 Dateien; alle Dateien wurden zurückgelesen und ihre Hashes verglichen. Das nach der Sicherung entstandene Löschjournal wurde eingespielt. Dienst, Verschlüsselung, Signatur und Leserolle waren die echten Programmteile. Datenbank und Dateiablage liefen lokal, die Schlüssel wurden nur für die Probe erzeugt. **Es war keine Wiederherstellung der echten Sicherung.** Dafür sind die Betreiberschlüssel nötig.

Die Probe hat Fehler gefunden, die behoben sind:

- Das Zurückspielen brach bei den Benutzerkonten ab, weil deren Spaltennamen Großbuchstaben enthalten. Eine Wiederherstellung wäre damit seit Ende Oktober gescheitert. Die Sicherungen selbst waren davon nicht betroffen.
- Der Lesezugang der Sicherung sah den Einführungsstand der Personen nicht (`user_onboarding`, Migration 0056).
- Die Sicherung behandelte die Ansicht `effective_payment_allocations` wie eine Tabelle.
- Zeitstempel von Mandant, Konten und Portalzugängen verloren die Mikrosekunden.
- Die Grenze lag bei 50.000 Zeilen je Tabelle und 250.000 insgesamt. Das Änderungsprotokoll hätte sie nach einigen Betriebsjahren erreicht und die Sicherung angehalten. Jetzt gelten 150.000 und 600.000.

Damit das nicht wieder unbemerkt bleibt, sichert und restauriert die PostgreSQL-Integration bei jedem Lauf das ganze aktuelle Schema und vergleicht jede Zeile (`scripts/restore-integration.ts`). Dateien, Verschlüsselung und Löschjournal prüft weiterhin nur der Probelauf oben. Ein Wartungslauf schreibt zusätzlich Zeitpunkt und Ergebnis der letzten Sicherungen in sein Protokoll.

Den Sicherungsdienst (`apps/backup-worker`) baut kein Push mit. Nach einer Änderung wird er eigens in das Vercel-Projekt `schubert-suite-backup` ausgeliefert, und die Adresse `schubert-suite-vault.vercel.app` muss danach ausdrücklich auf die neue Auslieferung gesetzt werden; sonst arbeitet die alte Fassung weiter. Zuletzt geschehen am 23.12.2026.

Für einen lokalen Lauf lassen sich `BACKUP_SECRETS_FILE`, `BACKUP_WORK_DIR`, `TEST_BACKUP_VAULT_URL` und `BACKUP_REHEARSAL_TARGET` setzen.

### Probe vom 17.10.2026

Ausgeführter Probelauf am17.10.2026:197Tabellen,2676Zeilen,375Fremdschlüssel und36physische Dateien; alle kopierten Dateien privat zurückgelesen. Das nach dem Snapshot entstandene Journal wurde erfolgreich eingespielt, einschließlich gelöschter OCR und unverändert erhaltener unabhängiger Dokumentidentität mit gleichen Bytes. Gemessenes RPO62Sekunden, RTO97Sekunden in dieser Entwicklungsprobe. Diese Werte sind ein tatsächlicher Einzeltest und keine garantierte Produktions-SLA.

## Tatsächliche Wiederaufnahme

1. Schreibzugriffe der betroffenen Gesellschaft und ausgehende Jobs sperren; beschädigten Bestand und Ereigniszeitpunkt dokumentieren.
2. Passenden signierten Snapshot in eine isolierte Ersatzdatenbank und getrennte private Zielablage wiederherstellen. Quell- und Zielidentität ausdrücklich prüfen.
3. Die neuesten separat gesicherten Lösch-/Sperrnachweise vor einer Benutzerfreigabe einspielen. Datei-Hashes und Dokumentversionen erneut prüfen.
4. Interne Sitzungen und Portalzugänge widerrufen. Externe Jobs/Outbox, E-Mail und Rechnungsausstellung bleiben gesperrt, bis deren tatsächlicher Ausgang geklärt ist.
5. Rechnungs- und andere Nummernkreise mit den neuesten unabhängigen Ausgabenachweisen und dem noch erreichbaren Bestand abgleichen. Bei Unsicherheit bleibt der Kreis gesperrt; historische Nummern nicht wiederverwenden.
6. Offene Forderungen, Zahlungen, Lieferantenverbindlichkeiten, Bestände und letzte Archivbelege abgleichen. Erst nach dokumentierter Freigabe neue Schreibstrecke und danach gezielt externe Zustellungen aktivieren.
7. Neue Basissicherung auslösen, Restoreprotokoll und tatsächliches RPO/RTO sichern. Temporäre Probeziele erst nach Abschluss kontrolliert entfernen.

Die Hauptanwendung kann den unabhängigen Sicherungsstore nicht selbst überschreiben. Ein Ausfall des gemeinsamen Vercel-Kontos ist dennoch ein Kontorisiko: Der Benutzer hat ausdrücklich ausschließlich Vercel-Dienste zugelassen. Organisatorische Kontowiederherstellung und eine etwaige spätere zusätzliche externe Sicherung bleiben eine separate Betriebsentscheidung.
