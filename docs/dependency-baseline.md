# Abhängigkeitsstand

Prüfstand:24.12.2026. [Maschinenlesbare genaue direkte Versionen und Lizenzen](dependencies.json), [Lizenz-/Quellenhinweise](third-party-notices.md), vollständig aufgelöste transitive Versionen in pnpm-lock.yaml. packageManager ist pnpm11.25.0; lokale und CI-Nodebasis24.15.0. Direkte Abhängigkeiten sind exakt gepinnt; CI und Vercel installieren mit eingefrorener Lockdatei.

Das tatsächlich installierte System wurde mit TypeScript6.0.3, Svelte5/SvelteKit3, dem dokumentierten PostgreSQL-Treiber sowie den versionierten Python-/Blender-/Rechnungsvalidatoren geprüft. Ein pnpm-Sicherheitsaudit des aufgelösten Standes meldete keine bekannten Schwachstellen aller Schweregrade. Das beschreibt den Prüfzeitpunkt; spätere Updates werden vor Übernahme erneut getestet.

## Sicherheitsupdate vom 24.12.2026

Angehoben wurde innerhalb derselben Hauptversion auf Fassungen ohne bekannte Lücke, die mindestens 14 Tage veröffentlicht waren: better-auth1.7.16, SvelteKit3.1.1 mit adapter-node6.0.1 und adapter-vercel7.0.2, Vite8.3.8, nodemailer10.1.7 und fast-xml-parser5.12.1. Das Datenbankschema bleibt gleich.

Verlangt ein Paket selbst noch eine verwundbare Unterfassung, greift ein Bereichs-Override in `pnpm-workspace.yaml` (css-what, domutils, glob, minimatch, parse5, tar, zod). Er wirkt nur auf die verwundbaren Fassungen und entfällt von selbst, sobald das Paket eine neuere verlangt.

`patches/domutils@4.1.2.patch` gehört zu cheerio1.2.0: domutils4 reicht sechs Funktionen von domhandler nicht mehr durch, die cheerio über css-select5 dort liest. Ohne den Patch bricht die Herstellersuche ab. Beim nächsten cheerio-Update Overrides und Patch entfernen und `tests/manufacturer-lookup.test.ts` sowie `tests/manufacturer-catalog.test.ts` ausführen.
