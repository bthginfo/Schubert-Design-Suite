---
name: "SCHUBERT Design Suite"
description: "Werkbank statt Glaskarten: dunkle Granitleiste, ruhige deckende Arbeitsflächen, klare Handlungen."
colors:
  canvas: "light-dark(#eef0ef,#121716)"
  paper: "light-dark(#ffffff,#1b2120)"
  surface-raised: "light-dark(#ffffff,#242c2a)"
  input-surface: "light-dark(#ffffff,#161c1b)"
  wash: "light-dark(#e6eae8,#252d2b)"
  ink: "light-dark(#1a2221,#ecf1ef)"
  muted: "light-dark(#55615f,#a9b6b2)"
  line: "light-dark(#d5dbd9,#38423f)"
  line-soft: "light-dark(#e4e8e7,#2a3331)"
  danger: "light-dark(#a12f27,#ffb5af)"
  warning: "light-dark(#7d5200,#f0c97d)"
  success: "light-dark(#1f6547,#9bd9b7)"
  info: "light-dark(#235a8c,#a8cdf0)"
  rail-ink: "#f3f6f4"
  rail-muted: "#c3cdc8"
typography:
  display:
    fontFamily: "Archivo Variable, Inter, sans-serif"
    fontStretch: "108%"
  body:
    fontFamily: "Inter, sans-serif"
rounded:
  control: "8px"
  panel: "10px"
  dialog: "14px"
---

# Gestaltung der SCHUBERT Design Suite

Stand: Dezember 2026. Maßgeblich sind die Werte im Code: [appearance.ts](packages/contracts/src/appearance.ts) für Farben, [app.css](apps/web/src/app.css) für Schrift, Formulare und Panels, [shell.css](apps/web/src/lib/styles/shell.css) für den Rahmen. Weicht dieses Dokument davon ab, gilt der Code, und das Dokument wird berichtigt. Produktkontext: [PRODUCT.md](PRODUCT.md).

## Leitbild

**Werkbank statt Glaskarten.** Die Suite ist das Arbeitsgerät eines Steinmetzbetriebs. Die Navigation ist eine dunkle Platte mit feiner Steinstruktur. Daneben liegt eine ruhige, deckende Arbeitsfläche, auf der nur die Arbeit auffällt. Es gibt genau ein prägendes Element, die Granitleiste. Alles andere hält sich zurück.

Die Menschen am Gerät haben sehr unterschiedliche digitale Erfahrung und oft wenig Zeit. Jede Seite beantwortet zuerst: Wo bin ich, wie steht es, was ist als Nächstes zu tun?

Bewusst nicht verwendet werden: Transparenz und Hintergrundunschärfe, Farbverläufe, Lichtkränze, Schatten unter jedem Panel, Beschriftungen in gesperrten Großbuchstaben, Vorzeilen über Überschriften, ornamentale Symbolkacheln, Eigenlob im Text.

## Farbe

- **canvas** ist der Grund, **paper** trägt Inhalte, **surface-raised** nur Überlagerungen. **wash** gruppiert, **line** begrenzt außen, **line-soft** trennt innen.
- **Akzent:** Sechs persönliche Familien (Waldgrün, Ozean, Violett, Beere, Terrakotta, Graphit). Technisch heißen sie immer `--forest` und `--forest-dark`. Der Akzent kennzeichnet Primäraktion, Auswahl und aktuelle Position und tönt die Granitleiste.
- **Bedeutung:** `danger`, `warning`, `success` und `info` behalten ihre Farbe bei jedem Akzent. Ein Zustand wird nie allein durch Farbe ausgedrückt, sondern immer mit Text.
- **Original bleibt Original:** Zeichenpapier, Schriftbilder, Materialien, 3D-Inhalte und PDFs folgen nicht dem Farbschema.
- `appearanceStyle()` setzt alle Werte an der Grenze des Arbeitsrahmens. Komponenten lesen ausschließlich Variablen. Hell ist der Standard, Dunkel und „Wie mein Gerät“ sind gleichwertig zu prüfen.

## Schrift

Archivo (Breite 108 %) für `h1` und `h2`, Inter für alles andere. Beide sind lokal eingebunden. Zahlen in Tabellen, Zeiten und Beträgen stehen tabellarisch, Beträge rechtsbündig.

| Rolle | Desktop | Handy |
| --- | --- | --- |
| Seitenüberschrift | 28 px | 24 px |
| Abschnitt | 19 px | 19 px |
| Panelkopf | 17 px | 17 px |
| Text und Tabellen | 15 bis 16 px | 15 bis 16 px |
| Eingabe | 15 px | 16 px, damit das Gerät nicht hineinzoomt |
| Hilfe und Nebenangaben | mindestens 14 px | mindestens 14 px |

## Raum und Form

- Radien: Bedienelemente 8 px, Panels 10 px, Dialoge 14 px. Neue Zwischenwerte brauchen einen Grund.
- Panels haben eine Kontur und keinen Schatten. Schatten gibt es nur bei Menüs, Dialogen und dem Assistenten.
- Kein Kasten im Kasten. Liegt eine Aufklappzeile allein oder als Reihe im Panel, verliert sie ihre eigene Kontur.
- Bedienhöhe: Buttons 42 px, Felder 44 px, am Handy mindestens 44 bis 48 px.
- Umbruchstellen: 1200 px (schmalere Leiste), 1100 px (Studio mit Schubladen), 1050 px (eine Spalte), 760 px (Handy mit unterer Leiste). 375 px Breite muss ohne waagerechtes Scrollen der Seite funktionieren.

## Bausteine

**Navigation.** Granitleiste mit den Arbeitsbereichen, einklappbar auf Symbole mit sichtbarem Hinweis. Die Kopfzeile zeigt die Bereiche der aktuellen Gruppe, **Alle Bereiche** öffnet das durchsuchbare Verzeichnis. Am Handy: vier feste Ziele unten, der Rest unter **Mehr**. **Suchen** findet Vorgänge, Seiten und Tätigkeiten.

**Akte.** Titel mit Status, darunter der **nächste Schritt** als einzige hervorgehobene Aktion. Ist er gesperrt, steht der Grund dabei und wer weiterhilft. Rechts **Aktueller Stand** und **Weitere Schritte**. Leere Angaben werden in einer Zeile zusammengefasst, statt Felder mit Strichen zu zeigen. Stände, die sich aus anderen Einträgen ergeben, werden abgeleitet und nie doppelt gepflegt.

**Liste.** Filter und Tabelle in einem Panel. **Filter** legt Statusauswahl und gespeicherte Ansichten frei, **Auswählen** die Mehrfachauswahl. Am Handy werden Zeilen zu Karten mit den zwei bis drei Angaben, an denen man den Eintrag erkennt.

**Formular.** Beschriftung über dem Feld, Hilfe darunter, nie nur als Platzhalter. Pflicht mit Stern. Lange Formulare haben eine Abschnittsleiste. Fehler nennen Feld und Abhilfe, der Fokus springt dorthin. Bezüge aus dem vorherigen Schritt sind ausgefüllt und benannt.

**Auswahl.** Durchsuchbare Liste über dem nativen Feld. Tippen filtert lokal, übernommen wird nur ein gewählter Eintrag. Pfeile, Pos1/Ende, Enter und Escape funktionieren. Fällt die Erweiterung aus, bleibt das native Feld bedienbar.

**Dialog einer Aktion.** Sagt, was passiert, zeigt den betroffenen Stand und trägt im Knopf denselben Namen wie die Aktion. Danach bestätigt eine kurze Meldung, was gespeichert ist. Bei einem Versionskonflikt bleiben eigene Eingaben stehen.

**Leerer Zustand.** Ein Satz, was hier stehen wird, und die passende Aktion. Ein neuer Betrieb sieht auf **Heute** fünf Schritte statt einer Seite voller Nullen.

**Diagramm.** Balken ab einer sichtbaren Nullachse, jeder Balken führt zu seinen Belegen, dieselben Werte stehen als Tabelle bereit. Fehlende Werte sind als offen gekennzeichnet, nie als null.

**Einführung.** Zwei Umfänge: **Das Wichtigste** nach Rolle und **Alle Bereiche**. Sie hebt echte Seitenbereiche hervor, lässt sich jederzeit schließen und fortsetzen.

**Hilfe.** Suche, Anleitung zur geöffneten Seite, häufige Aufgaben der Rolle, danach alle Themen. Eine Anleitung beschreibt eine Aufgabe in drei bis fünf Schritten. Zitierte Beschriftungen müssen in der Oberfläche vorkommen; ein Test prüft das.

## Planungsstudio

- Die Zeichenfläche hat Vorrang und bekommt den gesamten freien Raum. Bauteile und Eigenschaften lassen sich einzeln ausblenden, bis 1100 px sind sie Schubladen.
- Vier Schritte führen durch beide Studios, der Wechsel ist jederzeit frei und keine fachliche Freigabe.
- Auswählen und Ziehen öffnet keine Schublade und verschiebt den Ausschnitt nicht. Pfeiltasten bewegen um 1 mm, mit Umschalt um 10 mm, Alt setzt das Einrasten aus.
- Maße nennen Einheit und Bezug (Innenmaß oder Wandachse). Eingetragene, unbekannte und bestätigte Maße bleiben unterscheidbar. Beschriftungen überdecken einander nicht.
- 3D zeigt genau den Plan, einschließlich Türen und Fenster. Kundenbilder sind als KI-Bild gekennzeichnet.
- Ungespeicherte Änderungen werden vor jedem Verlassen geklärt: weiter bearbeiten, speichern oder verwerfen.

## Assistent

- Ein fester Einstieg oben rechts, am Handy unten rechts über der Leiste. Der Assistent öffnet rechts neben der Arbeit und am Handy über die ganze Fläche.
- Vor dem Senden ist sichtbar, welche Seite, Auswahl und Bearbeitungsgrenzen gelten. Nichts startet ohne **Senden**.
- Eine Antwort beginnt mit dem Ergebnis. Rückfragen, Annahmen und verwendete Daten stehen getrennt darunter.
- Vorschläge zeigen Vorher und Nachher und werden erst durch eine ausdrückliche Übernahme gespeichert. Die KI gibt nichts frei, versendet nichts und bucht nichts.
- Fehlt der Zugang oder ist das Budget erreicht, steht der Grund da. Es gibt keine vorgetäuschte Antwort.

## Sprache

- Deutsch, Sie-Form, vollständige Wörter. Verben auf Knöpfen: **Rechnung ausstellen**, nicht „Absenden“.
- Begriffe der Werkstatt und des Büros, keine der Datenbank: Auftrag, Aufmaß, Reststück; nicht Datensatz, Snapshot, Payload.
- Fehler sagen, was geschehen ist und was hilft. Keine Entschuldigung, keine Fehlernummer ohne Erklärung.
- Keine internen Kennungen, Zeitstempelreste oder englischen Statuswerte in der Oberfläche, in PDFs oder im Export.

## Zugänglichkeit und Bewegung

- Kontrast mindestens 4,5 : 1 für Text in beiden Modi und bei allen sechs Akzenten.
- Jede Funktion ist mit der Tastatur erreichbar, der Fokus ist sichtbar und kehrt nach dem Schließen eines Dialogs zurück.
- Bewegung zeigt nur, was sich geändert hat. `prefers-reduced-motion` schaltet sie ab.
- Geprüft wird mit axe in den Browsertests und zusätzlich von Hand auf 1440, 768 und 390 px, hell und dunkel.
