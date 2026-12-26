---
name: "SCHUBERT Design Suite"
description: "Ruhig, geräumig, aus Glas nur, was schwebt. Weiße Gruppen auf neutralem Grund, ein Akzent für das, was man tun kann."
colors:
  canvas: "light-dark(#f3f3f7,#0b0b0d)"
  paper: "light-dark(#ffffff,#1a1a1d)"
  surface-raised: "light-dark(#ffffff,#1f1f23)"
  input-surface: "light-dark(#ffffff,#141417)"
  wash: "light-dark(#e9e9ee,#2e2e33)"
  well: "light-dark(#e9e9ee,#060607)"
  ink: "light-dark(#1c1c1e,#f3f3f5)"
  muted: "light-dark(#5c5c63,#aeaeb5)"
  line: "light-dark(#d8d8dd,#3c3c42)"
  line-soft: "light-dark(#e8e8ec,#2f2f34)"
  field-edge: "light-dark(#86868d,#7e7e86)"
  danger: "light-dark(#9f2d25,#ffb4ab)"
  warning: "light-dark(#7a4f00,#f1c878)"
  success: "light-dark(#1d6344,#98d8b4)"
  info: "light-dark(#22578a,#a6ccf0)"
  rail: "light-dark(#fbfbfd,#1a1a1d)"
  rail-ink: "light-dark(#1c1c1e,#f3f3f5)"
  rail-muted: "light-dark(#515158,#b6b6bd)"
typography:
  display:
    fontFamily: "Inter, sans-serif"
    fontWeight: 700
  body:
    fontFamily: "Inter, sans-serif"
    fontSize: "1rem"
rounded:
  mark: "6px"
  control: "13px"
  button: "22px"
  panel: "22px"
  dialog: "28px"
  sheet: "34px"
---

# Gestaltung der SCHUBERT Design Suite

Stand: Dezember 2026. Maßgeblich sind die Werte im Code: [appearance.ts](packages/contracts/src/appearance.ts) für Farben, [app.css](apps/web/src/app.css) für Schrift, Formulare und Flächen, [shell.css](apps/web/src/lib/styles/shell.css) für den Rahmen. Weicht dieses Dokument davon ab, gilt der Code, und das Dokument wird berichtigt. Produktkontext: [PRODUCT.md](PRODUCT.md).

## Leitbild

**Ruhig und geräumig.** Die Oberfläche tritt hinter die Arbeit zurück, so wie man es von iPhone und iPad kennt. Drei Regeln tragen alles:

- **Weiße Gruppen auf neutralem Grund.** Was zusammengehört, steht in einer Gruppe mit großzügigem Rand. Gruppen liegen nie ineinander.
- **Glas nur, was schwebt.** Navigation, Kopf, Werkzeuge und Menüs liegen über der Seite und lassen sie durchscheinen. Inhalt ist nie aus Glas.
- **Ein Akzent.** Er zeigt, was man tun kann oder gewählt hat, sonst nichts.

**Weißraum ist Inhalt.** Lieber eine Angabe weniger als eine Zeile enger. Was gerade nicht gebraucht wird, steht einen Tipp weiter; was fehlt, steht in einer Zeile statt als leerer Kasten.

Die Menschen am Gerät haben sehr unterschiedliche digitale Erfahrung und oft wenig Zeit. Jede Seite beantwortet zuerst: Was ist meine Arbeit, wie steht es, was ist als Nächstes zu tun?

Bewusst nicht verwendet werden: Stein oder andere Werkstoffe als Hintergrund, Fasen und Prägungen, Beige, Lichtkränze, Verläufe als Schmuck, gesperrte Großbuchstaben, Vorzeilen über Überschriften, ornamentale Symbolkacheln, Kapseln um Zustände, Eigenlob im Text. Stein ist zu sehen, wo er gemeint ist: im Plan, im Plattenlager und in der Kundenansicht.

## Farbe

- **canvas** ist der Grund, ein neutrales helles Grau. **surface-raised** trägt die Gruppen, **paper** Blätter und Überlagerungen, **wash** ruhige Knöpfe und Gewähltes. **line** begrenzt, **line-soft** trennt Zeilen in einer Gruppe.
- **Glas** besteht aus `--glass`, `--glass-rim` und `--glass-blur` (Klasse `.glass`): durchscheinend, mit einem Lichtsaum am Rand. Wer im Gerät „Transparenz reduzieren“ oder mehr Kontrast eingestellt hat, sieht deckende Flächen.
- **Akzent:** Sechs persönliche Familien (Waldgrün, Ozeanblau, Violett, Beere, Terrakotta, Graphit). Technisch heißen sie immer `--forest` und `--forest-dark`. Der Akzent kennzeichnet Hauptaktion, Auswahl und die eigene nächste Handlung. Die Navigation bleibt neutral.
- **Bedeutung:** `danger`, `warning`, `success` und `info` behalten ihre Farbe bei jedem Akzent. Ein Zustand ist ein Punkt und ein Wort, nie Farbe allein.
- **Original bleibt Original:** Zeichenpapier, Schriftbilder, Steine, 3D-Inhalte und PDFs folgen nicht dem Farbschema. Das Blatt im Formular bleibt auch im Dunkeln Papier.
- `appearanceStyle()` setzt alle Werte an der Grenze des Arbeitsrahmens. Komponenten lesen ausschließlich Variablen. Hell ist der Standard. Dunkel oder „wie mein Gerät“ wählt jede Person selbst unter **Meine Einstellungen**; beide Fassungen werden gleichwertig geprüft.

## Schrift

Inter für alles, lokal eingebunden; Überschriften in 700, Zeilentitel in 600. Archivo schreibt nur den Namen des Hauses. Alle Größen stehen in `rem`, damit eine größere Schrift im Browser die ganze Suite vergrößert. Unter 15 px gibt es nur Zeichnungen. Zahlen in Tabellen, Zeiten und Beträgen stehen tabellarisch, Beträge rechtsbündig.

| Rolle | Variable | Schreibtisch | Handy |
| --- | --- | --- | --- |
| Heute, Hilfe | `--type-stage` | 44 px | 32 px |
| Liste, Formular | `--type-list` | 34 px | 30 px |
| Akte | `--type-record` | 32 px | 26 px |
| Abschnitt | `--type-section` | 20 px | 20 px |
| Zeile, Karte | `--type-card` | 17 px | 17 px |
| Text, Tabellen, Eingaben | `--type-body` | 16 px | 16 px |
| Nebenangaben | `--type-note` | 15 px | 15 px |

## Raum und Form

- Radien: Marken 6 px, Bedienelemente 13 px, Gruppen 22 px, Dialoge 28 px, Blätter von unten 34 px. Knöpfe sind Kapseln.
- Der freie Rand der Seite heißt `--gutter`. Zwischen Gruppen liegt mindestens so viel Luft wie in ihnen.
- Kein Kasten im Kasten. `.panel` in einer Gruppe oder einem Dialog verliert Fläche und Schatten von selbst.
- Bedienhöhe: mindestens 44 px, für Hauptwege im Einsatz 58 px. Mit der Maus dürfen Nebenknöpfe 40 px hoch sein.
- Reiter sind eine Umschaltleiste, am Handy über die ganze Breite.
- Umbruchstellen: 1360 px (engere Ränder), 1180 px (Tablet mit schmaler Leiste), 1000 px (eine Spalte im Formular), 760 px (Handy mit unterer Leiste). 320 px Breite muss ohne waagerechtes Scrollen der Seite funktionieren. Bausteine, die an verschiedenen Stellen stehen, richten sich nach ihrem Platz statt nach dem Fenster (Container Queries).

## Bausteine

**Rahmen.** Eine schwebende Leiste links zeigt die Arbeitsbereiche, im geöffneten Bereich höchstens vier tägliche Punkte der Rolle und den Rest unter **Weitere**. Eingeklappt bleiben Symbole mit Hinweis. Darunter stehen Testbetrieb, Person und Abmelden. Am Handy liegen vier Ziele je Rolle in einer Glasleiste unten im Daumenbereich, alles andere öffnet **Mehr** als Blatt von unten. Der Kopf der Seite blendet beim Scrollen weich aus, statt eine Kante zu ziehen. **Suchen** (Strg K) findet Vorgänge, Seiten und Tätigkeiten und führt sie aus.

**Heute.** Ein Satz sagt, was ansteht. Darunter steht je Rolle das Wichtigste: im Büro, was auf eine Entscheidung wartet, in der Werkstatt das nächste Werkstück mit Stein und Maß, unterwegs der nächste Einsatz mit Weg und Telefonnummer. Gleiche Hinweise werden eine Zeile, die sich aufklappen lässt. Zahlen ohne Handlung stehen nicht hier.

**Liste.** Zeilen in einer weißen Gruppe, von einer feinen Linie getrennt, Filter als Marken darüber. Ein Klick öffnet die Akte, Leertaste oder Auge zeigt die Vorschau daneben. Aufträge gibt es als Tabelle, Bilder oder Felder nach Schritt. Am Handy trägt eine Zeile Bild, Name und nächsten Schritt.

**Akte.** Kopf mit Planbild, Titel, Kunde und **einer** Haupthandlung; alles Seltene und alles Endgültige steht im Menü. Darunter sagt eine Gruppe den nächsten Schritt. Ein Auftrag hat sechs Felder statt eines Stufenwegs: Angebot, Planung, Material, Ausführung, Abnahme, Rechnung. Ring heißt „bei uns zu tun“, Quadrat „liegt bei anderen“, halb „läuft“, voll „fertig“. Der Verlauf erzählt Ereignisse in Sätzen, nicht Feldnamen. Fehlendes steht in einer Zeile statt als leere Kästen.

**Planbild.** Ein gezeichnetes Bild des echten Plans, nur bei Aufträgen, Planungen, Angeboten, Lager und Einsätzen. Fehlt der Plan, stehen dort Umriss oder Anfangsbuchstaben, nie ein erfundenes Beispiel. Montage und Werkstatt sehen neben ihrer Arbeit immer die freigegebene Fassung; den laufenden Entwurf zeigt nur das Studio selbst.

**Formular.** Ein Arbeitsplatz, kein Fenster: Lange Formulare nehmen die ganze Seite, links läuft die Zusammenfassung mit, rechts entsteht das Blatt (Angebot, Auftrag, Rechnung, Bestellung, Nachtrag). Kurze schieben sich von der Seite herein, am Handy von unten. Das Blatt dient der Orientierung, verbindlich ist die Datei vom Server. Ein leeres Formular beginnt ohne Vorwurf: Der Fuß nennt, was noch offen ist, ein Abschnitt erst nach dem Verlassen eines Pflichtfelds. Nach **Speichern** führt jede Zeile der Fehlerübersicht zu ihrem Feld. Zahlen werden tolerant gelesen, Entwürfe speichern sich selbst, die letzte Änderung lässt sich zurücknehmen.

**Auswahl.** Durchsuchbare Liste über dem nativen Feld. Tippen filtert lokal, übernommen wird nur ein gewählter Eintrag. Pfeile, Pos1/Ende, Enter und Escape funktionieren. Fällt die Erweiterung aus, bleibt das native Feld bedienbar.

**Dialog.** Nur für kurze Bestätigungen. Er sagt, was passiert, und trägt im Knopf denselben Namen wie die Aktion. Häufiges braucht keinen Dialog: Es geschieht sofort und lässt sich einige Sekunden zurücknehmen. Bei einem Versionskonflikt bleiben eigene Eingaben stehen.

**Leerer Zustand.** Ein Satz, was hier stehen wird, und die passende Aktion. Ein neuer Betrieb sieht auf **Heute** die ersten drei Schritte statt einer Seite voller Nullen.

**Fehlerseite.** Was auch ohne Programm erscheinen muss, steht in [error.html](apps/web/src/error.html): Name, ein ruhiger Satz, zwei Wege, kein Skript, keine Schriftdatei.

**Einsatzplanung.** Eine Bahn je Person, ein Einsatz ist ein Block mit Planbild. Ziehen ist der schnelle Weg, **Zuweisen** der gleichwertige mit Tastatur und Finger. Prüfungen und Überschneidungen kommen vom Server; lehnt er ab, liegt der Block wieder am alten Platz und der Grund steht dabei.

**Arbeitszeit.** Die laufende Zeit steht groß, die Tagesstrecke darunter. Ziehen an einer Kante füllt nur die Korrektur vor, gespeichert wird erst dort. Ohne Netz läuft die Zeit weiter, und eine Zeile sagt, was noch übertragen wird. Zeiten und Fotos, die noch auf dem Gerät liegen, stehen im Kopf jeder Seite und werden von selbst gesendet; nur was eine Entscheidung braucht, heißt dort **Zeit klären**. Beginnen, Pause, Fertig und Foto sind am Handy 96 px hoch und bleiben im Daumenbereich.

**Plattenlager.** Alle Platten einer Ansicht stehen im selben Maßstab, die Maße als Text darunter. Ohne Foto trägt die Platte das **Musterbild** ihrer Steinsorte und sagt das. Mengenartikel bilden eine eigene Gruppe. Es gibt keine erfundenen Konturen.

**Geld.** Fünf Summen statt eines Flusses: angeboten, beauftragt, berechnet, bezahlt, überfällig, jeweils mit „netto“ oder „brutto“. Darunter stehen die Belege, aus denen die gewählte Summe besteht. Jede Summe wird mit demselben Filter gerechnet, den ihre Liste öffnet.

**Auswertung.** Die Überschrift ist die Antwort, das Diagramm ihr Beleg. Balken beginnen an einer sichtbaren Nullachse, vergleichbare Reihen wie die Wochen je Team teilen einen Maßstab, jeder Balken führt zu seinen Belegen, dieselben Werte stehen als Tabelle bereit. Fehlende Werte sind als offen gekennzeichnet, nie als null.

**Kundenansicht.** Das einzige, was Kunden sehen: der Entwurf groß und drehbar, daneben ein klarer Schritt. Zuerst steht ein gezeichnetes Bild da, die drehbare Ansicht kommt nach. Eine Inschrift wird Zeile für Zeile bestätigt. Grün ist nur die Freigabe. Der Kundenlink zeigt, der Projektbereich mit Anmeldung nimmt Freigaben an.

**Einführung.** Zwei Umfänge: **Das Wichtigste** nach Rolle und **Alle Bereiche**. Sie hebt echte Stellen der Seite hervor, zeigt, wie weit man ist, und lässt sich jederzeit schließen und fortsetzen. Am Handy ist sie eine kleine Karte, die nie auf der hervorgehobenen Stelle liegt; die Seite bleibt scharf und lesbar.

**Hilfe.** Das Suchfeld ist das Größte auf der Seite. Danach kommt die Anleitung zur geöffneten Seite oder häufige Aufgaben der Rolle, dann alle Themen als eigene Seiten. Eine Anleitung beschreibt eine Aufgabe in drei bis fünf Schritten. Jeder Schritt zeigt ein Bild der echten Seite, auf dem die Stelle hervorgehoben ist, am Handy zum Wischen, am Rechner neben dem Text ([Bilder in der Hilfe](docs/help-pictures.md)). Zitierte Beschriftungen müssen in der Oberfläche vorkommen; ein Test prüft das.

## Planungsstudio

- **Der Stein hat die Fläche.** Eine Kopfzeile, ein Werkzeugblock unten in der Mitte, sonst nichts. Eigenschaften erscheinen als Blatt, wenn etwas gewählt ist. Ein Blatt liegt auf der Fläche und verändert die Größe der Zeichnung nie; der Plan rückt nur so weit, wie es ihn verdecken würde.
- **Kopfzeile:** zurück, voller Name und volle Variante (lange in zwei Zeilen, nie mit Punkten abgeschnitten), in der Mitte vier Schritte als Text, rechts Rückgängig, Wiederholen, Teilen, Projekt und eine einzige Stelle fürs Speichern: der Knopf, solange etwas offen ist, sonst das Wort „Gespeichert“. Am Handy bleiben Name, Variante und ein Menü, darunter die vier Schritte; dort steht der Speicherstand nur oben, solange etwas offen ist, „Gespeichert“ steht im Menü. Der Wechsel zwischen den Schritten ist jederzeit frei und keine fachliche Freigabe.
- **Werkzeuge:** Auswählen, Hinzufügen, Inschrift oder Material, Maß, Ansichten, Zoom. Seltenes steht in **Mehr**. Der Kurzhinweis am Werkzeug nennt die Taste. Neben einem Teil stehen höchstens fünf Werkzeuge, und nur solange sein Blatt geschlossen ist. Am Handy liegen zwei Zeilen am Daumen, Ansichten und Werkzeuge; ein gewähltes Teil ersetzt die Werkzeugzeile durch seine eigene, **Fertig** bringt sie zurück.
- **Stein und Licht:** Ein Fenster oben links. Der Umriss vorn ist maßgenau; Stärke, Schatten und Licht liegen darunter oder darauf und stehen in keiner Datei. Ein Teil ohne gewählten Stein erscheint als heller Naturstein mit dem Vermerk „Stein noch offen“. Im Dunkeln liegt das Blatt hell auf dunklem Grund. 3D beginnt im Werkstattlicht, fünf weitere Lichter sind Stimmungsbilder und keine Sonnenberechnung.
- **Zeichnung und 3D** sind eine Bewegung von 640 ms aus der Zeichnung heraus und zurück, bei reduzierter Bewegung eine Überblendung. 3D zeigt genau den Plan, einschließlich Türen und Fenster.
- **Am Teil arbeiten:** Maß antippen, Zahl tippen, Enter. Tab geht zum nächsten Maß, Escape verwirft. Abgeleitete, gesperrte und aufgemessene Maße nennen den Grund, warum sie hier keine Zahl annehmen. Eine Inschrift wird auf dem Stein geschrieben und wirkt vertieft oder aufgesetzt, je nach Ausführung. Einrasten zeigt Hilfslinie und Abstand.
- Ein Finger arbeitet am Teil, zwei Finger bewegen und vergrößern. Pfeiltasten bewegen um 1 mm, mit Umschalt um 10 mm, Alt setzt das Einrasten aus. Auswählen und Ziehen verschiebt den Ausschnitt nicht.
- Maße nennen Einheit und Bezug (Innenmaß oder Wandachse). Eingetragene, unbekannte und bestätigte Maße bleiben unterscheidbar. Beschriftungen überdecken einander nicht.
- **Projekt** ordnet nach Absicht: Weitergeben, Prüfen, Varianten, Projekt. Seltenes liegt eine Ebene tiefer unter **Mehr**; das Menü passt ohne Rollen auf 1366 × 700.
- **Prüfen** sagt zuerst, was schon geht: zeigen, fertigen. Darunter steht jeder Punkt bei seinem Bauteil und führt zu seiner Stelle im Plan. Eingetragene Maße warten gemeinsam auf ein Ja. Ein gesperrter Knopf nennt daneben in Worten, was fehlt.
- **Varianten vergleichen** stellt zwei Varianten auf dieselbe Fläche: gleicher Maßstab, gleiche Bodenlinie, gleiches Licht, nebeneinander oder übereinander mit einem Regler. Unterschiede stehen in Sätzen unter ihrem Bauteil, Zahlen mit Differenz; was gleich blieb, steht in einem Satz.
- **Präsentieren** nimmt den ganzen Bildschirm: Ansichten, Inschrift, Stein und Maße nacheinander, mit Pfeiltasten, Wischen oder Antippen. Die Bedienung verschwindet nach drei Sekunden. Prüfpunkte und interne Hinweise erscheinen dort nie. Kundenbilder sind als KI-Bild gekennzeichnet.
- Ungespeicherte Änderungen werden vor jedem Verlassen geklärt: weiter bearbeiten, speichern oder verwerfen.

## Assistent

- Ein fester Einstieg oben rechts, am Handy nur als Zeichen. Ab 1360 px öffnet der Assistent als Spalte neben der Arbeit und verdeckt nichts, darunter als Fenster, am Handy über die ganze Fläche.
- Vor dem Senden ist sichtbar, welche Seite, Auswahl und Bearbeitungsgrenzen gelten. Nichts startet ohne **Senden**.
- Eine Antwort beginnt mit dem Ergebnis. Rückfragen, Annahmen und verwendete Daten stehen getrennt darunter.
- Vorschläge zeigen beim geöffneten Vorgang den bisherigen Wert neben dem neuen, nennen Unverändertes in einer Zeile und werden erst durch eine ausdrückliche Übernahme gespeichert. Die KI gibt nichts frei, versendet nichts und bucht nichts.
- Fehlt der Zugang oder ist das Budget erreicht, steht der Grund da. Es gibt keine vorgetäuschte Antwort.

## Sprache

- Deutsch, Sie-Form, vollständige Wörter. Verben auf Knöpfen: **Rechnung ausstellen**, nicht „Absenden“.
- Begriffe der Werkstatt und des Büros, keine der Datenbank: Auftrag, Aufmaß, Reststück; nicht Datensatz, Snapshot, Payload. „PDF wurde nicht erstellt: Auftragsbestätigung“, nicht „Hintergrundverarbeitung benötigt Prüfung“.
- Fehler sagen, was geschehen ist, warum und was hilft. Hilft ein Knopf gerade nicht, führt er dorthin, wo es geregelt wird, oder er fehlt und der Satz nennt, auf wen gewartet wird.
- Bei Grabmalen ruhig und genau. Keine erfundenen Grenzmaße, keine Ausrufezeichen.
- Keine internen Kennungen, Zeitstempelreste oder englischen Statuswerte in der Oberfläche, in PDFs oder im Export.

## Zugänglichkeit und Bewegung

- Kontrast mindestens 4,5 : 1 für Text in beiden Modi und bei allen sechs Akzenten.
- Jede Funktion ist mit der Tastatur erreichbar, der Fokus ist sichtbar und kehrt nach dem Schließen eines Dialogs oder der Rückkehr in eine Liste an seinen Platz zurück. Ziehen ist nie der einzige Weg.
- Bewegung zeigt nur, was sich geändert hat, und nur mit `transform`, `opacity`, `clip-path` oder `filter`. Was man täglich oft tut, wird nicht animiert. `prefers-reduced-motion` schaltet sie ab.
- Geprüft wird mit axe in den Browsertests und zusätzlich von Hand auf 1440, 1100, 768, 390 und 320 px, hell und dunkel.
