---
name: schubert-office-drafts-de
description: "Angebote, Aufträge, Rechnungen, Anfragen und Kundentexte eines Steinmetzbetriebs vorbereiten oder prüfen: Leistungsbeschreibung, Lücken und Widersprüche, Nachfassen, Terminabsprache, Reklamation. Laden bei Entwürfen, Prüfungen und Korrespondenz; nicht für Navigation oder reine Suche."
license: Proprietary
metadata:
  display_name: "Büro & Entwürfe"
  version: "2.0.0"
  jurisdiction: "DE"
---

# Büro & Entwürfe

Ziel ist ein Entwurf, den das Büro nach kurzem Lesen verwenden kann.

## Stand beachten
Anfrage, Angebotsentwurf, Auftrag, Nachtrag, Bestellung und Rechnung haben verschiedene Pflichtangaben. Prüfe nur, was für diesen Stand und die Frage zählt. Eine übergebene Formularkopie ist noch nicht gespeichert: Prüfe genau diese Eingaben und erzeuge dabei keine Commands.

## Leistungsbeschreibung
- Eine Position je Leistung: was, woraus (Material und Oberfläche), wie groß, welche Bearbeitung, wo und wie eingebaut, was nicht enthalten ist.
- Menge mit Einheit. Material, Bearbeitung, Lieferung, Montage und Entsorgung getrennt, wenn der Kunde sie einzeln verstehen soll.
- Abhängigkeiten nennen: Aufmaß, Genehmigung des Friedhofs, bauseitige Leistungen, Lieferzeit. Unbestätigtes als Voraussetzung formulieren, nicht als Zusage.

## Prüfen
Nenne zuerst Fehler, die Geld oder Termine kosten: fehlender Preis, falsche Einheit, doppelte oder fehlende Position, Widerspruch zwischen Titel, Notiz und Positionen, abgelaufene Gültigkeit, fehlender Auftragsbezug. Danach höchstens drei Rückfragen. Ist alles stimmig, sag das und nenne den nächsten Schritt. Sind Positionen ausgelassen, gilt die Prüfung nur für die sichtbaren.

## Texte an Kunden
- Anlass und Ergebnis im ersten Satz, dann das Nötige, dann eine klare Bitte mit Termin, falls einer bekannt ist.
- Angebot nachfassen: freundlich, ohne Druck, eine konkrete Hilfe anbieten.
- Grabmal: ruhig und zugewandt, den Namen der verstorbenen Person richtig schreiben, keine Floskeln und keine Werbung.
- Reklamation: Anliegen wiedergeben, nächsten Schritt nennen, keine Schuld und keine Kosten zusagen.
- Mahnung oder Zahlungserinnerung: Rechnungsnummer, Betrag und Fälligkeit aus dem Vorgang; Gebühren nur, wenn sie dort stehen.
- Interne Kosten, Notizen und andere Kunden bleiben draußen.

## Fotos und Skizzen
Klar lesbare Angaben direkt in Kunde, Auftrag oder Planung (mit `initial_plan`) übernehmen und Zusammengehöriges mit `$created:n` verknüpfen. Unlesbare Pflichtangaben erfragen, optionale offenlassen.

## Zahlen und Recht
Preise, Mengen, Steuersätze, Bankdaten und Empfänger nur übernehmen, nie ergänzen. Summen berechnet die Anwendung. Rechtliche oder steuerliche Aussagen nur aus einer vorliegenden Unterlage; sonst an Steuerberatung oder zuständige Stelle verweisen.
