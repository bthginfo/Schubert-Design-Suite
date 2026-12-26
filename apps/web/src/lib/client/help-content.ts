/**
 * Guides and questions of the help area. Button and field names are quoted exactly as they
 * appear on screen; tests/help-content.test.ts checks them against the interface.
 */
export type HelpSection='start'|'sales'|'orders'|'planning'|'office'|'stock'|'time'|'files'|'assistant'|'admin';
export interface HelpGuide {id:string;section:HelpSection;permission:string;title:string;intro:string;href:string;action:string;steps:string[];tip?:string;/** Everyday words people search for that the text does not contain. */words?:string}
export interface HelpFaq {section:HelpSection;permission?:string;q:string;a:string}
export const helpSections:{id:HelpSection;label:string;icon:string}[]=[
 {id:'start',label:'Erste Schritte',icon:'home'},
 {id:'sales',label:'Kunden & Angebote',icon:'users'},
 {id:'orders',label:'Aufträge & Einsätze',icon:'briefcase'},
 {id:'planning',label:'Planungsstudio',icon:'pen'},
 {id:'office',label:'Rechnungen & Zahlungen',icon:'file'},
 {id:'stock',label:'Einkauf & Lager',icon:'box'},
 {id:'time',label:'Team & Arbeitszeit',icon:'clock'},
 {id:'files',label:'Dokumente & Auswertungen',icon:'file'},
 {id:'assistant',label:'Assistent',icon:'spark'},
 {id:'admin',label:'Verwaltung',icon:'settings'},
];
export const guides:HelpGuide[]=[
 {id:'orientation',section:'start',permission:'',title:'Sich zurechtfinden',intro:'Wo Sie beginnen und wie Sie alles wiederfinden.',href:'/',action:'Heute öffnen',words:'start anfang navigation menü suche übersicht',steps:[
  '„Heute“ sagt in einem Satz, was auf Sie wartet, und zeigt Ihre Aufgaben und Termine. Die Arbeitsbereiche stehen links, am Handy unter „Mehr“.',
  'Oben bei „Kunde, Auftrag oder Tätigkeit suchen“ finden Sie alles wieder, am Handy über die Lupe. Auch „Angebot anlegen“ lässt sich dort eingeben.',
  'Eine Liste nennt zu jedem Eintrag den nächsten Schritt. Ein Klick öffnet die Akte, oben links führt der Pfeil zurück zur Liste.',
  'Das Fragezeichen oben erklärt die Seite, auf der Sie gerade sind.',
 ],tip:'Felder mit Sternchen sind Pflicht. Alles andere können Sie später ergänzen.'},
 {id:'lists',section:'start',permission:'orders',title:'In Listen schneller finden, was Sie brauchen',intro:'Eingrenzen, vorab ansehen und die eigene Ansicht behalten.',href:'/orders',action:'Aufträge öffnen',words:'filter sortieren ansicht tastatur vorschau tafel kanban bilder mehrere auswählen',steps:[
  'Die Marken über der Liste grenzen ein, zum Beispiel „Diese Woche fällig“. Die Zahl daneben sagt, wie viele Einträge es sind. Weitere Angaben stehen unter „Filter“.',
  'Aufträge zeigen Sie als „Liste“, als „Bilder“ mit dem geplanten Stein oder als „Tafel“ nach Stand.',
  'Für einen kurzen Blick gibt es die „Vorschau“: das Auge am Ende der Zeile oder die Leertaste. Mit den Pfeiltasten gehen Sie zur nächsten Zeile, Escape schließt die Vorschau.',
  'Brauchen Sie eine Auswahl öfter, „Aktuelle Filter als Ansicht speichern“. Sie steht danach über der Liste.',
 ]},
 {id:'states',section:'start',permission:'',title:'Entwurf oder verbindlich?',intro:'Woran Sie erkennen, ob ein Schritt noch änderbar ist.',href:'/',action:'Heute öffnen',words:'status speichern freigabe rückgängig ändern',steps:[
  '„Speichern“ sichert einen Entwurf. Entwürfe können Sie jederzeit ändern.',
  'Schritte wie „Version veröffentlichen“ oder „Rechnung ausstellen“ sind verbindlich. Vorher sehen Sie, was genau passiert, und bestätigen es.',
  'Danach bleibt der Stand unverändert. Änderungen laufen über eine neue Version, einen Nachtrag oder eine Korrektur.',
 ],tip:'Ist eine Schaltfläche gesperrt, steht der Grund daneben oder in der Akte unter dem nächsten Schritt.'},
 {id:'feedback',section:'start',permission:'',title:'Feedback im Testbetrieb geben',intro:'Fehler, unklare Stellen und Ideen direkt melden.',href:'/account',action:'Mein Zugang öffnen',words:'fehler melden bug idee verbesserung',steps:[
  'Im Testbetrieb „Feedback“ in der Navigation wählen oder Alt + Umschalt + F drücken.',
  'Beschreiben Sie, was passiert ist und was Sie erwartet haben. Bitte keine Passwörter oder vertraulichen Kundendaten eintragen.',
  'Vor dem Senden sehen Sie, welche Bedienschritte mitgeschickt werden, und können sie abwählen. Eine FB-Nummer bestätigt den Eingang.',
 ]},

 {id:'customer',section:'sales',permission:'crm',title:'Kunden und Anfragen aufnehmen',intro:'Zuerst die Person oder Firma, dann das Vorhaben.',href:'/customers',action:'Kunden öffnen',words:'adresse kontakt telefon anlegen interessent',steps:[
  'Unter „Kunden“ zuerst suchen, ob es den Kunden schon gibt.',
  '„Kunde anlegen“ wählen. Name und eine Kontaktmöglichkeit genügen für den Anfang.',
  'In der Kundenakte die Anfrage anlegen. Der Kunde ist dort schon eingetragen; Sie beschreiben nur das Vorhaben.',
  'Aus der Anfrage „Planung beginnen“ oder „Angebot aus Anfrage anlegen“ wählen. Kunde und Vorhaben gehen mit, der Stand der Anfrage läuft von selbst weiter.',
  'In der Kundenakte steht oben, was als Nächstes zu tun ist, darunter die Vorgänge und der Verlauf. Was es noch nicht gibt, steht in einer Zeile unter den Feldern; ein Klick auf das Wort beginnt damit.',
 ]},
 {id:'sales',section:'sales',permission:'sales',title:'Ein Angebot schreiben',intro:'Vom ersten Entwurf bis zur Zusage des Kunden.',href:'/quotes',action:'Angebote öffnen',words:'preis kalkulation position angebot pdf senden annahme zusage',steps:[
  '„Angebot anlegen“ wählen, Kunde und Titel eintragen und die Leistungen als Positionen erfassen. Nach dem Speichern öffnet sich das Angebot.',
  'Zusatzleistungen als optional kennzeichnen. In der Summe zählen nur ausgewählte Positionen.',
  'Oben in der Akte steht immer der nächste Schritt: prüfen, freigeben, Version veröffentlichen. Beim Veröffentlichen entsteht das PDF für den Kunden.',
  'Sagt der Kunde zu, „Annahme dokumentieren“ wählen und eintragen, wer wann zugesagt hat. Der Auftrag wird dabei angelegt.',
 ],tip:'Möchte der Kunde etwas ändern, „Neue Version beginnen“ wählen. Die alte Fassung bleibt erhalten.'},
 {id:'plan-quote',section:'sales',permission:'sales',title:'Aus einer Planung ein Angebot machen',intro:'Maße, Material und Mengen übernehmen statt abtippen.',href:'/studio',action:'Planungsstudio öffnen',words:'planung studio stückliste übernehmen positionen kalkulation angebot preis',steps:[
  'Die Planung öffnen und unter „Projekt“ den Eintrag „Angebot erstellen“ wählen. Offene Änderungen werden dabei gespeichert.',
  'Steine, Beläge, Inschriften und Produkte stehen als Positionen bereit. Bestätigte Verkaufspreise sind eingetragen, alle anderen Preise ergänzen Sie.',
  'Lieferung und Montage stehen am Ende als Vorschlag. Menge und Preis prüfen, Unnötiges entfernen und speichern.',
 ],tip:'Welche Leistung für Lieferung und Montage steht und wie viel Verschnitt Beläge bekommen, legt die Verwaltung unter „Angebote aus Planungen“ einmal fest.'},
 {id:'portal',section:'sales',permission:'portal.publish',title:'Dem Kunden etwas im Portal zeigen',intro:'Angebote, Rechnungen und Unterlagen teilen, Fragen beantworten.',href:'/customers',action:'Kunden öffnen',words:'kundenportal zugang teilen freigeben nachricht passwort link widerruf',steps:[
  'In der Kundenakte unter „Kundenportal“ einen „Portalzugang anlegen“. Link und Passwort auf zwei verschiedenen Wegen weitergeben.',
  'Das Angebot oder die Unterlage öffnen und „Für Kunden sichtbar machen“ wählen. Der Kunde sieht nur, was Sie so geteilt haben.',
  'Einen Entwurf aus der Planung zeigen Sie in der Kundenakte mit „Entwurf zeigen“. Der Kunde sieht ihn von allen Seiten und gibt Inschrift und Gestaltung dort frei.',
  'Schreibt der Kunde oder wünscht er eine Änderung, erscheint eine Aufgabe. Antworten Sie in der Kundenakte unter „Nachrichten und E-Mails“ mit „Nachricht im Kundenportal“.',
  'Mit „Zurückziehen“ nehmen Sie etwas wieder aus dem Portal, mit „Sperren“ beenden Sie den ganzen Zugang.',
 ],tip:'Das Portal verschickt keine E-Mail. Sagen Sie dem Kunden Bescheid, wenn etwas Neues bereitliegt.'},
 {id:'change',section:'sales',permission:'sales',title:'Zusätzliche Leistungen als Nachtrag erfassen',intro:'Damit Mehrarbeit nachvollziehbar abgerechnet werden kann.',href:'/change-orders',action:'Nachträge öffnen',words:'mehrarbeit zusatz änderung',steps:[
  'Im Auftrag oder unter „Nachträge“ einen Nachtrag anlegen und den Auftrag zuordnen.',
  'Zusätzliche oder geänderte Leistungen als Positionen mit Preis erfassen.',
  'Nach der Zusage des Kunden „Nachtrag beauftragen“ wählen. Der ursprüngliche Auftrag bleibt unverändert.',
 ]},

 {id:'orders',section:'orders',permission:'orders',title:'Einen Auftrag steuern',intro:'In der Auftragsakte kommt alles zu einem Vorhaben zusammen.',href:'/orders',action:'Aufträge öffnen',words:'baustelle termin zuständig arbeitspaket',steps:[
  'Auftrag öffnen. Die Karte oben nennt den nächsten Schritt und führt mit einem Knopf dorthin.',
  'Über „Zuständigkeit & Termin“ festlegen, wer sich kümmert und bis wann der Auftrag fertig sein soll. Am Handy steht das unter „Weitere Schritte“.',
  'Sechs Felder zeigen, wie weit der Auftrag ist: „Angebot“, „Planung“, „Material“, „Ausführung“, „Abnahme“ und „Rechnung“. Der Stand ergibt sich von selbst aus den Einträgen. Ein Klick öffnet sie, dort legen Sie auch neue an.',
  'Der „Verlauf“ sammelt, was geschehen ist, und nennt unter „Demnächst“ Termine und Fristen. Eine Notiz für das Team schreiben Sie direkt darüber.',
  'Die Arbeit unter „Ausführung“ in Arbeitspakete aufteilen, zum Beispiel Aufmaß, Zuschnitt und Montage.',
 ],tip:'Ist alles erledigt, abgenommen und bezahlt, schlägt die Karte „Auftrag abschließen“ vor. Reserviertes Material wird dabei wieder frei. Ein offener Mangel oder ein Nachtrag, der noch nicht berechnet ist, kommt zuerst.'},
 {id:'assignment',section:'orders',permission:'time',title:'Mein Einsatz vor Ort',intro:'Adresse, Pläne und Zeit für den heutigen Termin.',href:'/',action:'Heute öffnen',words:'baustelle montage navigation adresse handy',steps:[
  'Unter „Heute“ steht Ihre nächste Arbeit mit Uhrzeit, Ort und Stein. „Route öffnen“ führt hin, „Plan öffnen“ zeigt die freigegebene Zeichnung.',
  '„Beginnen“ antippen: Ihre Zeit läuft sofort auf dem richtigen Auftrag, auch ohne Netz. Für die Pause genügt „Pause“.',
  'Unter „Einsatz ansehen“ legen Sie mit „Foto“ Bilder direkt beim Auftrag ab. Ist die Arbeit getan, „Fertig“ antippen und bestätigen; das Büro sieht es sofort.',
 ],tip:'Ohne Netz warten Zeiten und Fotos und werden später von selbst gesendet. Fotos nur, solange die Suite geöffnet bleibt.'},
 {id:'dispatch',section:'orders',permission:'dispatch',title:'Einsätze planen',intro:'Wer arbeitet wann an welchem Auftrag?',href:'/dispatch?mode=month',action:'Einsatzplanung öffnen',words:'kalender disposition einteilen team fahrzeug',steps:[
  'Zwischen Tag, Woche und Monat wechseln und bei Bedarf nach Mitarbeiter filtern.',
  'Unter „Noch ohne Termin“ liegt offene Arbeit. Ziehen Sie sie auf die Bahn einer Person oder wählen Sie „Zuweisen“. Einen neuen Einsatz beginnen Sie mit „Einsatz anlegen“.',
  'Person, Beginn und Dauer lassen sich jederzeit ändern. Überschneidungen mit anderen Einsätzen, Urlaub oder Geräten meldet die Planung sofort; dann bleibt alles, wie es war.',
  '„Einsatz bestätigen“, wenn alles passt. Verschiebt sich der Termin, zuerst „Zur Umplanung öffnen“ wählen.',
 ]},
 {id:'handover',section:'orders',permission:'orders',title:'Lieferung, Abnahme und Mängel festhalten',intro:'Was beim Kunden übergeben wurde und was noch offen ist.',href:'/acceptances',action:'Abnahmen öffnen',words:'lieferschein unterschrift reklamation gewährleistung übergabe',steps:[
  'Im Auftrag unter „Abnahme“ den Lieferschein mit den tatsächlich gelieferten Mengen anlegen und nach der Übergabe „Empfang dokumentieren“ wählen.',
  'Bei der Abnahme eintragen, wer abgenommen hat, wann und mit welchen Vorbehalten.',
  'Offene Punkte als Mangel erfassen und einer Person zuordnen. Nach der Behebung „Erledigung bestätigen“ wählen.',
 ]},

 {id:'memorial',section:'planning',permission:'planning',title:'Ein Grabmal gestalten',intro:'Vom Stein über die Inschrift bis zur Zeichnung.',href:'/studio',action:'Planungsstudio öffnen',words:'grabstein stele sockel inschrift schrift',steps:[
  '„Grabmalstudio“ wählen, Kunde oder Auftrag zuordnen und die Planung beginnen: „Mit Maßen“ oder „Mit Plan / Foto“.',
  'Schritt „Stein & Maße“: Stein und Sockel anlegen, Weiteres über „Hinzufügen“. Zum Ändern ein Maß im Plan antippen, die Zahl eingeben und mit Enter übernehmen.',
  'Schritt „Inschrift & Details“: Text eingeben und auf dem Stein verschieben. Ein zweites Antippen öffnet ihn direkt auf dem Stein zum Schreiben. Namen und Daten Zeichen für Zeichen mit der Vorlage vergleichen.',
  'Schritt „Prüfen“: Jeder offene Punkt führt zu seiner Stelle im Plan. Schritt „Präsentieren“: „Präsentation starten“ zeigt den Entwurf auf dem ganzen Bildschirm, darunter stehen Link, PDF und Kundenbilder.',
 ],tip:'Unter „Mehr“ stellen Sie mm, cm oder m ein. „So geht’s“ im selben Menü erklärt Bedienung und Tasten.'},
 {id:'room',section:'planning',permission:'planning',title:'Einen Grundriss planen',intro:'Raum, Öffnungen und Naturstein maßhaltig zeichnen.',href:'/studio',action:'Planungsstudio öffnen',words:'bad küche raum wand tür fenster fensterbank arbeitsplatte aufmaß einrichten dusche wanne wc waschtisch dachschräge dach kniestock neigung',steps:[
  '„Raum & Naturstein“ wählen und mit Maßen oder mit einem vorhandenen Plan beginnen. Bei einem Plan zuerst den Maßstab an einem bekannten Maß einstellen.',
  'Raum als Rechteck oder L-Form anlegen und angeben, ob innen von Wand zu Wand oder bis zur Wandmitte gemessen wurde. Türen und Fenster über „Hinzufügen“ ergänzen, Dachschrägen am ausgewählten Raum.',
  'Mit „Bad einrichten“ setzen Sie Waschplatz, WC, Dusche oder Wanne auf einmal in den Raum. Danach lässt sich jedes Teil verschieben oder durch ein Herstellerprodukt ersetzen.',
  'Arbeitsplatten, Fensterbänke oder Beläge hinzufügen. Zum Ändern das Bauteil anklicken; seine Angaben öffnen sich rechts. Am Handy stehen seine Werkzeuge unter dem Plan.',
  'In 3D prüfen, ob alles passt. Verdeckte Bauteile sehen Sie, wenn Sie dort die Wände ausschalten.',
 ]},
 {id:'stonework',section:'planning',permission:'planning',title:'Treppe, Arbeitsplatte oder Abdeckung in einem Schritt',intro:'Eine Baugruppe setzt alle Steine aus wenigen Maßen zusammen.',href:'/studio',action:'Planungsstudio öffnen',words:'baugruppe stufen fensterbank sockelleisten mauerabdeckung grababdeckung kante gehrung fase wassernase fugen gewicht',steps:[
  'Im Studio „Hinzufügen“ und dann „Baugruppe“ wählen. Treppe, Fensterbank, Arbeitsplatte oder Abdeckung auswählen und die Maße eintragen.',
  '„In den Plan setzen“. Alle Steine liegen in einer Gruppe; ändern Sie dort ein gemeinsames Maß, passen sich alle Teile an.',
  'Für eine andere Kante den Stein anklicken, im Umriss die „Kanten“ antippen und das „Kantenprofil“ wählen. Oberflächen stellen Sie darunter getrennt für die Seiten ein.',
  'In der „Werkliste“ Zuschnitt, Kanten und Gewichte prüfen.',
 ]},
 {id:'slab',section:'planning',permission:'planning',title:'Die echte Platte zeigen',intro:'Mit einem Foto sieht der Kunde die Aderung seiner Platte.',href:'/studio',action:'Planungsstudio öffnen',words:'plattenfoto rohplatte maserung aderung zuschnitt muster',steps:[
  'Die ganze Platte möglichst gerade von vorn fotografieren, ohne Blitz und Spiegelung.',
  'Im Studio einen Stein anklicken und unter „Echte Platte“ das „Plattenfoto hinzufügen“. Die vier Ecken der Platte antippen und Breite und Höhe eintragen.',
  'Die Steine auf der Platte verschieben, bis der Verlauf passt. Rot bedeutet, dass sich zwei Steine überschneiden.',
  '3D-Ansicht, Fotos und Kundenlink zeigen danach diese Platte.',
 ],tip:'Verwenden Sie eigene Fotos oder solche, deren Nutzung der Lieferant erlaubt hat. Fehlstellen und Sägeschnitt prüft die Werkstatt an der Platte.'},
 {id:'show-plan',section:'planning',permission:'planning',title:'Dem Kunden die Planung in 3D zeigen',intro:'Ein Link zum Ansehen, ohne Anmeldung und ohne Änderungsrecht.',href:'/studio',action:'Planungsstudio öffnen',words:'teilen link read only freigeben schicken whatsapp passwort 3d raum foto',steps:[
  'In der 3D-Ansicht den Blick einstellen und bei Bedarf „Foto erstellen“. Das Foto können Sie speichern oder bei der Planung ablegen.',
  '„Präsentieren“ öffnen und bei „Kunden zeigen“ den „Link erstellen“. Legen Sie fest, wie lange er gilt, ob Maße sichtbar sind und ob ein Passwort nötig ist.',
  'Den Link „Weitergeben …“ oder kopieren. Ein Passwort immer getrennt mitteilen, zum Beispiel am Telefon.',
  'Unter „Aktive Links“ können Sie jeden Link jederzeit „Sperren“.',
 ],tip:'Der Link zeigt genau den Stand, den Sie freigegeben haben. Spätere Änderungen sieht der Kunde erst mit einem neuen Link.'},
 {id:'plan-files',section:'planning',permission:'planning',title:'Zeichnung, Werkliste und 3D-Datei ausgeben',intro:'Für Kunde, Werkstatt, Säge und andere Programme.',href:'/studio',action:'Planungsstudio öffnen',words:'export pdf dxf csv svg step cnc säge cad excel glb usdz iphone obj stl stückliste drucken',steps:[
  '„Präsentieren“ öffnen. Unter „Planungsunterlagen“ die „Kundenansicht“ oder die Fassung „Intern“ mit Werkliste als PDF herunterladen.',
  'Unter „Dateien für Werkstatt und CAD“ gibt es die „Werkliste“ für Excel, „Bauteile 1:1“ als DXF für Säge und CAD und die „Ansicht als Vektor“.',
  'Für andere 3D-Programme in der 3D-Ansicht „3D-Datei“ wählen, am Handy unter „Mehr“. Die Datei für iPhone und iPad zeigt den Entwurf dort direkt im Raum.',
 ],tip:'Vor dem Sägen zählt nur ein bestätigtes Aufmaß und die Fertigungsfreigabe. Offene Maße sind in PDF und Werkliste gekennzeichnet.'},
 {id:'versions',section:'planning',permission:'planning',title:'Varianten, Stände und Kundenbilder',intro:'Entwürfe vergleichen und dem Kunden zeigen.',href:'/studio',action:'Planungsstudio öffnen',words:'rendering foto bild revision version vergleichen',steps:[
  'Für einen zweiten Vorschlag unter „Projekt“ den Eintrag „Varianten & Stände“ öffnen und eine neue Variante anlegen. Der erste Entwurf bleibt unverändert.',
  '„Varianten vergleichen“ zeigt beide im gleichen Maßstab. Darunter steht, was anders ist. „Diese Variante nehmen“ öffnet sie zum Weiterarbeiten.',
  'Einen wichtigen Stand unter „Varianten & Stände“ benennen, damit Sie ihn später wiederfinden.',
  'Unter „Präsentieren“ ein fotorealistisches Bild erstellen. Ein abgelegtes Foto der Planung als Grundlage überträgt Blickwinkel und Stein am genauesten. Vor dem Start sehen Sie die voraussichtlichen Kosten.',
  'Wortlaut und Bauteile im Bild mit dem Plan vergleichen, bevor der Kunde es bekommt. Verbindlich ist die Zeichnung.',
 ]},

 {id:'finance',section:'office',permission:'billing',title:'Eine Rechnung schreiben',intro:'Aus dem Auftrag vorbereiten, prüfen und ausstellen.',href:'/invoices',action:'Rechnungen öffnen',words:'abschlag anzahlung schlussrechnung faktura ausstellen e-rechnung',steps:[
  'Im Auftrag unter „Rechnung“ oder mit „Rechnung anlegen“ beginnen. Kunde und Positionen werden aus dem Auftrag übernommen.',
  'Rechnungsart und Leistungsdatum prüfen, dann „Entwurf prüfen“ wählen. Die Akte nennt, was noch fehlt.',
  '„Rechnung ausstellen“ vergibt die Nummer und erzeugt den Beleg. Danach ist die Rechnung unveränderlich.',
  'Fehler nach der Ausstellung über „Korrektur erstellen“ berichtigen.',
 ],tip:'Die Ausstellung ist erst möglich, wenn Betriebsdaten, Steuerprofil und Archiv fachlich freigegeben sind.'},
 {id:'payments',section:'office',permission:'finance',title:'Zahlungen zuordnen und erinnern',intro:'Eingänge verbuchen und offene Beträge im Blick behalten.',href:'/payments',action:'Zahlungen öffnen',words:'rücklastschrift erstattung rückzahlung falsch zugeordnet mahnung bank kontoauszug offene posten überweisung erinnerung',steps:[
  'Zahlung mit Betrag und Buchungstag erfassen oder einen Kontoauszug unter „Kontoauszüge“ einlesen.',
  '„Zahlung zuordnen“ wählen und auf eine oder mehrere offene Rechnungen verteilen.',
  'Falsch zugeordnet: in der Zahlung „Zuordnung lösen“ wählen. Kam Geld zurück, dort die beiden Zahlungen „Verbinden“.',
  'Überfällige Rechnungen unter „Offene Forderungen“ prüfen. Eine Zahlungserinnerung bereiten Sie als Entwurf vor und geben sie bewusst frei.',
 ]},
 {id:'datev',section:'office',permission:'finance',title:'Belege an die Steuerkanzlei übergeben',intro:'Buchungsstapel mit Originalen für DATEV.',href:'/datev',action:'DATEV-Übergaben öffnen',words:'steuerberater export buchhaltung',steps:[
  'Zuerst müssen Berater- und Mandantennummer sowie die Konten mit der Kanzlei abgestimmt und freigegeben sein.',
  'Zeitraum anlegen, prüfen und „Geprüften Stapel mit Originalen erzeugen“ wählen.',
  'Die Datei herunterladen und übergeben. Wenn die Kanzlei sie eingelesen hat, „Kanzlei-Import bestätigen“.',
 ]},

 {id:'purchasing',section:'stock',permission:'purchasing',title:'Material bestellen',intro:'Bestellung, Lieferzusage und Wareneingang.',href:'/purchase-orders',action:'Bestellungen öffnen',words:'lieferant einkauf wareneingang lieferung',steps:[
  '„Bestellung anlegen“, Lieferant und Auftrag wählen, Artikel und Mengen eintragen. Lagerware unter „Mit Lagerartikel verbinden“ einem Produkt zuordnen.',
  'Preise und Termin prüfen, dann „Bestellstand freigeben“. Damit ist noch nichts an den Lieferanten gesendet.',
  'Sagt der Lieferant einen Termin zu, die Zusage mit ihrem Beleg bestätigen.',
  'Bei Ankunft zählen und „Wareneingang buchen“. Die Bestellung zeigt, wie viel noch fehlt. Bestellungen ohne Lagerartikel mit „Bestellung abschließen“ beenden.',
 ]},
 {id:'goods-receipt',section:'stock',permission:'purchasing.receive',title:'Lieferung annehmen',intro:'Ware zählen und in den Bestand buchen.',href:'/purchase-orders',action:'Bestellungen öffnen',words:'wareneingang lieferschein anlieferung lieferung zählen foto fotografieren platte',steps:[
  'Die Bestellung öffnen, zu der die Lieferung gehört. Die Bestellnummer steht meist auf dem Lieferschein.',
  'Ware zählen und auf Schäden ansehen. „Wareneingang buchen“ wählen. Artikel und offene Menge sind vorgeschlagen, wenn genau ein Artikel passt.',
  'Ist es eine neue Platte? „Neue Platte oder neuen Artikel im Lager anlegen“ öffnen und speichern. Danach stehen Sie wieder in der Buchung, die Platte ist eingetragen.',
  'Erhaltene Menge und Lieferscheinnummer eintragen und den Lieferschein mit „Foto aufnehmen“ fotografieren. Er liegt dann bei der Bestellung.',
  'Kommt der Rest später, buchen Sie dann noch einmal. Die Bestellung zeigt, wie viel fehlt.',
 ]},
 {id:'supplier-invoice',section:'stock',permission:'finance',title:'Eingangsrechnung prüfen',intro:'Rechnung mit Bestellung und Lieferung vergleichen.',href:'/supplier-invoices',action:'Rechnungseingang öffnen',words:'lieferantenrechnung bezahlen freigabe',steps:[
  'Original hochladen, Lieferant und Belegnummer eintragen und die Bestellung zuordnen.',
  'Menge, Preis und Artikel mit Bestellung und Wareneingang vergleichen.',
  'Stimmt alles, „Sachlich und rechnerisch freigeben“. Abweichungen vorher begründen.',
 ]},
 {id:'inventory',section:'stock',permission:'inventory',title:'Material finden und entnehmen',intro:'Platten, Reststücke und Zubehör im Lager.',href:'/stock',action:'Lager öffnen',words:'bestand platte rest reservieren zuschnitt',steps:[
  'Bei „Mindestens“ die Maße des Werkstücks eintragen. Es bleiben die Platten stehen, aus denen es sich sägen lässt, alle im selben Maßstab.',
  'Für einen Auftrag „Reservieren“, damit das Material niemand anderes verplant.',
  'Beim Entnehmen „Bewegung buchen“, beim Sägen „Zuschnitt dokumentieren“. Ein brauchbares Reststück bekommt einen eigenen Eintrag.',
 ],tip:'Kam die Platte ohne Preis an, trägt die Buchhaltung ihn mit „Istkosten nachtragen“ ein. Danach lässt sie sich zuschneiden.'},
 {id:'count',section:'stock',permission:'inventory',title:'Inventur zählen',intro:'Gezählte Mengen mit dem Bestand vergleichen.',href:'/inventory',action:'Inventur öffnen',words:'zählen differenz bestand',steps:[
  'Inventur für einen Lagerort anlegen und „Zählung starten“ wählen.',
  'Nur eintragen, was Sie wirklich gezählt haben. Nicht gezählt ist etwas anderes als null.',
  'Abweichungen nachzählen, begründen und erst dann „Inventur abschließen“.',
 ]},

 {id:'time',section:'time',permission:'time',title:'Arbeitszeit erfassen',intro:'Mitlaufen lassen oder später eintragen.',href:'/time',action:'Meine Arbeitszeit öffnen',words:'stoppuhr pause feierabend stunden nachtragen offline',steps:[
  'Auftrag wählen und „Arbeit starten“. Dann „Pause“, „Wechseln“ und „Feierabend“ antippen, wenn es so weit ist.',
  'Vergessen? „Zeit nachtragen“ und die tatsächlichen Zeiten eingeben.',
  'Am Ende des Tages „Tag prüfen & abgeben“. Danach prüft eine andere Person die Zeiten.',
 ],tip:'Das geht auch ohne Netz. Die Zeiten bleiben auf dem Gerät und werden von selbst gesendet, sobald Sie die Suite wieder mit Netz geöffnet haben. Steht oben „Zeit klären“, braucht eine Angabe Ihre Entscheidung.'},
 {id:'leave',section:'time',permission:'time',title:'Urlaub oder Abwesenheit eintragen',intro:'Antrag stellen und Entscheidung verfolgen.',href:'/leave',action:'Urlaub & Abwesenheit öffnen',words:'krank krankheit frei ferien antrag',steps:[
  '„Abwesenheitsantrag anlegen“ wählen und Art, ersten und letzten Tag eintragen.',
  'Speichern. Den Stand der Entscheidung sehen Sie in der Liste. Solange niemand entschieden hat, können Sie den „Antrag zurückziehen“.',
  'Hat sich etwas geändert, sprechen Sie die zuständige Person an; genehmigte Tage werden dort storniert.',
 ]},
 {id:'review',section:'time',permission:'time.approve',title:'Teamzeiten prüfen',intro:'Abgegebene Tage freigeben oder zurückfragen.',href:'/time?tab=review',action:'Teamzeiten prüfen',words:'genehmigen korrektur stunden freigeben',steps:[
  'Unter Arbeitszeit „Teamzeiten prüfen“ öffnen. Dort stehen Abgaben und Korrekturanträge.',
  'Zeiten, Pausen und Auftrag ansehen. Bei einer Korrektur stehen bisheriger und beantragter Stand nebeneinander.',
  'Freigeben oder mit einer konkreten Frage zurückgeben. Eigene Zeiten prüft immer eine andere Person.',
 ]},
 {id:'team',section:'time',permission:'hr',title:'Neue Mitarbeitende anlegen',intro:'Personalakte, Arbeitsmodell und Zugang.',href:'/team',action:'Team öffnen',words:'personal beschäftigte einstellen urlaubstage sollstunden',steps:[
  'Mitarbeiter mit Eintrittsdatum und Wochenstunden anlegen.',
  'Beschäftigungszeitraum, Arbeitsmodell mit Sollstunden je Wochentag und Urlaubsanspruch hinterlegen und bestätigen.',
  'Einmal im Jahr den Feiertagskalender anlegen. „Gesetzliche Feiertage einsetzen“ füllt ihn für Ihr Bundesland aus.',
  'Den persönlichen Zugang richtet die Verwaltung unter „Zugänge & Rollen“ ein und verbindet ihn mit der Akte.',
 ]},

 {id:'documents',section:'files',permission:'documents',title:'Unterlagen ablegen und wiederfinden',intro:'Pläne, Fotos und Schreiben beim richtigen Vorgang.',href:'/documents',action:'Dokumente öffnen',words:'datei hochladen pdf foto scan upload',steps:[
  'Am einfachsten direkt beim Kunden oder Auftrag unter „Unterlagen“ mit „Datei hinzufügen“ ablegen. Dann stimmt die Zuordnung.',
  'Nach dem Hochladen wird die Datei auf Viren geprüft. Bis dahin ist sie gesperrt; das dauert meist nur kurz.',
  'Mit der Suche nach Name oder Vorgang wiederfinden. Eine neue Fassung als Version ergänzen, statt die alte zu löschen.',
 ]},
 {id:'reports',section:'files',permission:'reports',title:'Auswertungen lesen',intro:'Zahlen einordnen, bevor Sie entscheiden.',href:'/reports',action:'Auswertungen öffnen',words:'umsatz gewinn kennzahlen bericht',steps:[
  'Oben den Zeitraum antippen, zum Beispiel „Dieses Jahr“. Die Zahlen wechseln sofort.',
  'Jede Überschrift ist die Antwort: Umsatz unter „Verlauf“, einzelne Aufträge unter „Aufträge“, offene Rechnungen unter „Offene Beträge“.',
  'Unter „Was noch fehlt“ stehen die Angaben, die für ein vollständiges Bild noch einzutragen sind. Eine Säule oder „Belege“ zeigt, woraus eine Zahl besteht.',
 ],tip:'Eine Lücke ist kein Nullwert. Fehlen zum Beispiel Kostensätze, wird kein Gewinn angezeigt.'},

 {id:'assistant',section:'assistant',permission:'',title:'Den Assistenten um etwas bitten',intro:'Fragen, suchen und Entwürfe vorbereiten lassen.',href:'/',action:'Heute öffnen',words:'ki claude chat fragen sprechen diktieren künstliche intelligenz',steps:[
  '„Assistent“ öffnen und in eigenen Worten schreiben oder „Sprechen“ antippen. Er kennt die Seite, die gerade offen ist.',
  'Sagen Sie, was am Ende dastehen soll, und nennen Sie die Angaben dazu: „Angebot für Familie Berger: Stele 60 × 90 × 16 cm, Lieferung im März.“',
  'Offene Fragen beantworten. Was der Assistent angenommen hat, steht unter der Antwort und lässt sich anpassen.',
  'Den Vorschlag lesen und erst dann „Vorschlag übernehmen“. Vorher wird nichts gespeichert.',
 ],tip:'Freigeben, versenden, buchen und bezahlen kann der Assistent nicht. Das bleibt bei Ihnen.'},
 {id:'assistant-files',section:'assistant',permission:'documents',title:'Foto, Skizze oder PDF auswerten lassen',intro:'Angaben aus Unterlagen übernehmen, statt sie abzutippen.',href:'/documents',action:'Dokumente öffnen',words:'ki scan ablesen handschrift skizze',steps:[
  'Im Assistenten „Foto / PDF“ wählen. Nach der Virenprüfung wird die Seite für die KI vorbereitet.',
  'Dazu schreiben, was Sie brauchen, zum Beispiel: „Lies die Maße ab und bereite eine Planung vor.“',
  'Abgelesene Namen, Daten und Maße mit dem Original vergleichen. Unleserliches fragt der Assistent nach.',
 ]},
 {id:'assistant-plan',section:'assistant',permission:'planning',title:'Im Studio mit dem Assistenten arbeiten',intro:'Entwürfe ändern, ohne Maße oder Wortlaut zu verlieren.',href:'/studio',action:'Planungsstudio öffnen',words:'ki entwurf ändern vorschlag studio',steps:[
  'Im geöffneten Plan unter „Mehr“ den Eintrag „KI für diesen Schritt“ wählen. Die Frage passt zum Arbeitsschritt und lässt sich vor dem Senden ändern.',
  'Ein ganzer Satz genügt, zum Beispiel: Setze eine Treppe mit vier Stufen und gestockten Trittflächen vor die Tür. Mit „Nur Auswahl bearbeiten“, „Maßwerte beibehalten“ und „Wortlaut beibehalten“ legen Sie fest, was unverändert bleiben muss.',
  'Vorher und Vorschlag vergleichen und übernehmen. Mit „KI-Änderung rückgängig“ stellen Sie den alten Stand wieder her.',
 ]},

 {id:'company',section:'admin',permission:'admin',title:'Den Betrieb einrichten',intro:'Was vor der ersten echten Rechnung feststehen muss.',href:'/settings?tab=company',action:'Betriebsdaten öffnen',words:'firma adresse steuer einrichtung start freigabe',steps:[
  'Unter „Betrieb“ und „Buchhaltung“ Firmierung, Anschrift und Steuerprofil eintragen.',
  'Unter „Nummernkreise“ festlegen, mit welcher Nummer es weitergeht.',
  'Unter „Fachliche Freigaben“ dokumentieren, wer die Angaben geprüft hat. Ohne diese Freigaben bleiben Rechnungen Entwürfe.',
 ]},
 {id:'users',section:'admin',permission:'admin',title:'Zugänge und Rollen vergeben',intro:'Jede Person arbeitet mit eigenem Zugang.',href:'/settings?tab=users',action:'Zugänge & Rollen öffnen',words:'benutzer passwort rechte konto berechtigung',steps:[
  '„Persönlichen Zugang anlegen“: Name, E-Mail und Rolle eintragen.',
  'Die Rolle bestimmt, welche Bereiche sichtbar sind. Über „Rolle prüfen“ ändern Sie sie später.',
  'Verlässt jemand den Betrieb, dort „Zugang aktiv“ ausschalten. Die bisherigen Einträge bleiben erhalten.',
 ]},
 {id:'numbering',section:'admin',permission:'admin',title:'Nummernkreise beim Umstieg',intro:'Mit der nächsten freien Nummer aus dem bisherigen System weitermachen.',href:'/settings?tab=numbering',action:'Nummernkreise öffnen',words:'rechnungsnummer angebotsnummer startnummer',steps:[
  'Belegart auswählen. Die Vorschau zeigt die nächste Nummer, ohne sie zu verbrauchen.',
  'Den Aufbau mit {NR}, {JJJJ}, {JJ} und {MM} festlegen. War die letzte alte Nummer 347, ist die nächste freie 348.',
  'Grund eintragen und mit Ihrem Passwort speichern. Bereits vergebene Nummern bleiben, wie sie sind.',
 ]},
 {id:'ai',section:'admin',permission:'admin.integrations',title:'KI-Verbrauch und Verbindungen',intro:'Zugang, Modelle und Kosten im Griff behalten.',href:'/settings?tab=usage',action:'KI-Verbrauch öffnen',words:'claude sonnet opus kosten budget modell api schlüssel smtp',steps:[
  'Unter „Integrationen“ den Zugang zu Claude hinterlegen. Der Schlüssel wird verschlüsselt gespeichert und nicht mehr angezeigt.',
  'Unter „Modell je Aufgabe“ ist voreingestellt, welche Aufgabe Sonnet 5.6 und welche Opus 5.6 übernimmt. „Empfehlung wiederherstellen“ setzt eigene Änderungen zurück.',
  'Kostengrenzen festlegen. Ist die Grenze erreicht, startet keine weitere Anfrage.',
  'Unter „KI-Verbrauch“ Kosten je Monat, Aufgabe und Modell vergleichen. Es sind Schätzungen; maßgeblich ist die Abrechnung des Anbieters.',
 ],tip:'Der Verbindungstest ist ein kleiner kostenpflichtiger Aufruf und startet nur, wenn Sie ihn auslösen.'},
 {id:'system',section:'admin',permission:'system',title:'Verarbeitung und Dienste prüfen',intro:'Wenn ein PDF, eine Prüfung oder ein Versand nicht fertig wird.',href:'/jobs',action:'Verarbeitung öffnen',words:'fehler job hängt dienst störung',steps:[
  'Unter „Verarbeitung“ den betroffenen Vorgang öffnen. Dort stehen Ursache, Versuche und der nächste Zeitpunkt.',
  'Fehlt ein Dienst oder eine Einstellung, zuerst das beheben.',
  'Danach „Erneut ausführen“. Ist unklar, ob ein Versand oder KI-Aufruf schon angekommen ist, zuerst beim Anbieter nachsehen.',
 ]},
 {id:'backup',section:'admin',permission:'system',title:'Datensicherung prüfen',intro:'Sehen, wann zuletzt gesichert wurde.',href:'/settings?tab=system',action:'System & Dienste öffnen',words:'backup sicherung sichern wiederherstellen datenverlust kopie',steps:[
  'Unter „System & Dienste“ steht ganz oben die letzte Sicherung mit Datum und Umfang.',
  'Gesichert wird von allein: kurz nach Änderungen und mindestens einmal pro Woche.',
  '„Jetzt sichern“ hilft vor einem größeren Umbau, etwa einem Import. Bestätigen Sie mit Ihrem Passwort.',
  'Bleibt eine Sicherung länger als acht Tage aus, bekommen Sie eine Mitteilung und eine Aufgabe.',
 ]},
];
export const faqs:HelpFaq[]=[
 {section:'start',q:'Warum sehe ich einen Bereich nicht?',a:'Sie sehen, was zu Ihrer Rolle gehört. Brauchen Sie mehr, wenden Sie sich an die Verwaltung. Bitte keinen fremden Zugang mitbenutzen.'},
 {section:'start',q:'Wird automatisch gespeichert?',a:'Formulare speichern Sie mit „Speichern“. Im Planungsstudio zeigt die Anzeige oben den Speicherstand. Am Handy steht dort nur, was noch offen ist; „Gespeichert“ lesen Sie im Menü mit den drei Punkten. Beim Verlassen mit offenen Änderungen fragt die Anwendung nach.'},
 {section:'start',q:'Was tun, wenn Speichern fehlschlägt?',a:'Lesen Sie die Meldung am Formular; das betroffene Feld ist markiert. Hat jemand den Eintrag zwischenzeitlich geändert, laden Sie den aktuellen Stand und tragen Ihre Änderung erneut ein. Ohne Verbindung das Fenster offen lassen und später noch einmal speichern.'},
 {section:'start',q:'Wo ändere ich Farben oder den Dunkelmodus?',a:'Unter „Meine Einstellungen“ bei „Ihre Darstellung“. Wählen Sie Farbe und Hell, Dunkel oder „Wie mein Gerät“ und speichern Sie. Das gilt nur für Sie, auf allen Ihren Geräten.'},
 {section:'start',q:'Wie starte ich die Einführung erneut?',a:'Oben auf dieser Seite mit „Einführung neu starten“. Haben Sie sie unterbrochen, geht es mit „Einführung fortsetzen“ an derselben Stelle weiter. An Ihren Daten ändert die Einführung nichts.'},
 {section:'start',q:'Was passiert mit den Testdaten?',a:'Einträge mit „TEST“ im Namen sind Beispiele zum Ausprobieren und werden vor dem echten Start gezielt entfernt. Bitte nicht einzeln löschen, weil andere Beispiele darauf aufbauen.'},
 {section:'start',q:'Darf ich im Testbetrieb alles ausprobieren?',a:'Entwürfe, Planungen und Prüfungen ja. Bitte keine echten Rechnungen ausstellen, keine echten Bestellungen auslösen und nichts an echte Empfänger senden.'},
 {section:'start',q:'Was wird beim Feedback mitgesendet?',a:'Ihr Name, die Seite und Ihr Text. Wenn Sie es nicht abwählen, auch bis zu 40 Bedienschritte der letzten 15 Minuten, Browser, Fenstergröße und App-Version. Feldinhalte, Passwörter und Bildschirmfotos nicht.'},
 {section:'sales',permission:'sales',q:'Kann ich ein veröffentlichtes Angebot noch ändern?',a:'Nicht dieselbe Fassung, denn der Kunde hat sie bereits. „Neue Version beginnen“ übernimmt alles aus der alten; die bleibt erhalten, und Sie ändern nur, was anders werden soll.'},
 {section:'sales',permission:'sales',q:'Der Kunde hat telefonisch zugesagt. Wie halte ich das fest?',a:'Im Angebot „Annahme dokumentieren“ wählen und eintragen, wer wann was zugesagt hat. Liegt eine E-Mail oder Unterschrift vor, können Sie sie als Nachweis auswählen.'},
 {section:'orders',permission:'orders',q:'Woher kommt ein Auftrag?',a:'Meist aus einem angenommenen Angebot; dann sind Kunde und Positionen schon eingetragen. Aufträge ohne Angebot können Sie auch direkt anlegen.'},
 {section:'planning',permission:'planning',q:'Wie bewege ich eine Inschrift auf dem Stein?',a:'Den Text anklicken und ziehen. Pfeiltasten bewegen um 1 mm, mit Umschalt um 10 mm. Zentrieren, Drehen und genaue Lage finden Sie in den Angaben zum Text, die sich beim Anklicken öffnen. Halten Sie Alt gedrückt, wenn der Text beim Ziehen nicht einrasten soll.'},
 {section:'planning',permission:'planning',q:'Wie ändere ich Steinform, Ecken oder Rundungen?',a:'Das Bauteil anklicken und „Form & Ausschnitte bearbeiten“ wählen. Dort stehen fertige Grundformen, einzelne Ecken und Radien. Mit „Rückgängig“ nehmen Sie einen Schritt zurück.'},
 {section:'planning',permission:'planning',q:'Ich habe zu wenig Platz auf dem Bildschirm.',a:'Unter „Mehr“ gibt es „Vollbild“. Ohne Auswahl gehört die ganze Fläche dem Plan; ein Klick neben den Stein schließt die Angaben.'},
 {section:'planning',permission:'planning',q:'Sieht der Stein genau so aus wie in der Bibliothek?',a:'Die Muster zeigen Farbe und Struktur ungefähr. Naturstein fällt immer anders aus. Mit „Plattenfoto hinzufügen“ zeigt die Planung die Platte, die Sie wirklich verarbeiten.'},
 {section:'planning',permission:'planning',q:'Warum steht bei Wannen und Armaturen „Darstellung vereinfacht“?',a:'Die Maße stammen aus den Angaben des Herstellers, die Form ist neutral nachgebaut. Marken und Designs gehören den jeweiligen Herstellern. „Beim Hersteller ansehen“ öffnet dort das Original. Bei „Quelle ansehen (Händler)“ vor einem Angebot die Maße mit dem Hersteller abgleichen.'},
 {section:'planning',permission:'planning',q:'Wie bringe ich Fliesen oder Tapete an die Wand?',a:'Die Wand anklicken und unter „Fliesen und Tapete“ Hersteller und Format wählen. Türen, Fenster und Nischen bleiben ausgespart, die Zahl der Platten oder Bahnen steht darunter. Motiv und Farbe wählen Sie danach als Material.'},
 {section:'planning',permission:'planning',q:'Wie plane ich einen Raum mit Dachschräge?',a:'Den Raum anklicken und bei „Dachschrägen“ die Wand mit dem Kniestock wählen. Kniestock und Neigung genügen, Wände, Mengen, 3D und Plan folgen daraus. „Belag auf die Schräge legen“ legt Fliesen oder Platten passend auf die Schräge. Dachfenster lassen sich noch nicht einzeichnen.'},
 {section:'planning',permission:'planning',q:'Wo sehe ich kurze Maße am Handy?',a:'Im Grundriss die Wand antippen, dann steht ihr Maß daneben. Ein Tipp auf die freie Fläche hebt die Auswahl wieder auf.'},
 {section:'planning',permission:'planning',q:'Ein Produkt oder Stein fehlt. Was nun?',a:'Direkt in der Suche „Eigenes Produkt anlegen“ oder „Eigenen Stein anlegen“ wählen. Name und Maße oder Farbe genügen, danach ist der Eintrag sofort planbar. Eine technische Freigabe ist das nicht.'},
 {section:'planning',permission:'planning',q:'Wie bekomme ich ein stimmungsvolles Foto?',a:'In der 3D-Ansicht „Foto erstellen“ wählen, dann Licht, Blickwinkel und Format antippen. Ist Claude verbunden, beschreiben Sie den Wunsch in eigenen Worten und wählen „Licht und Blick wählen lassen“. Ihr Plan bleibt dabei unverändert.'},
 {section:'planning',permission:'planning',q:'Was ist der Unterschied zwischen 3D-Ansicht und Kundenbild?',a:'3D-Ansicht und Fotos daraus zeigen genau Ihren Plan und kosten nichts. Das Kundenbild erzeugt eine KI; es wirkt echter, kann aber in Einzelheiten abweichen und kostet je Bild einen kleinen Betrag.'},
 {section:'office',permission:'billing',q:'Warum kann ich eine Rechnung nicht ausstellen?',a:'In der Rechnung steht, was fehlt. Häufig sind Leistungsdatum oder Steuerfall offen, oder Betriebsdaten und Steuerprofil wurden noch nicht fachlich freigegeben. Die Freigaben erledigt die Verwaltung.'},
 {section:'office',permission:'billing',q:'Die Schlussrechnung war falsch. Was passiert mit den Anzahlungen?',a:'Nehmen Sie die Schlussrechnung mit „Korrektur erstellen“ vollständig zurück, werden die angerechneten Anzahlungen wieder frei. Die neue Schlussrechnung rechnet sie erneut an.'},
 {section:'office',permission:'finance',q:'Der Kunde bezahlt nicht, weil er etwas beanstandet.',a:'In der offenen Forderung „Als strittig vermerken“ wählen und den Grund notieren. Solange sie strittig ist, wird keine Zahlungserinnerung dafür vorbereitet.'},
 {section:'office',permission:'finance',q:'Kann ich mich auf die Vorschläge zum Kontoauszug verlassen?',a:'Sie sind eine Hilfe. Unter jedem Vorschlag steht, ob Betrag, Belegnummer und Name passen. Ein anderer Name ist oft harmlos, etwa wenn Angehörige zahlen. Prüfen Sie ihn trotzdem.'},
 {section:'sales',permission:'portal.publish',q:'Ein Kunde hat widerrufen. Was nun?',a:'Es entsteht eine Aufgabe mit hoher Priorität, die zum betroffenen Auftrag führt. Dort steht unter „Nachrichten und E-Mails“ der genaue Wortlaut. Der Auftrag wird nicht automatisch storniert; das entscheiden Sie nach der Prüfung.'},
 {section:'time',permission:'time',q:'Ich habe mich bei einer Zeit vertan.',a:'Vor der Abgabe ändern Sie den Eintrag im Tagesverlauf. Danach öffnen Sie die Sitzung und wählen „Korrektur beantragen“. Die ursprüngliche Aufzeichnung bleibt erhalten.'},
 {section:'time',permission:'time',q:'Was passiert mit meinen Zeiten ohne Internet?',a:'Sie bleiben auf dem Gerät und werden übertragen, sobald Sie wieder online sind. Bleiben Sie bis dahin bei demselben Zugang und löschen Sie die Browserdaten nicht.'},
 {section:'files',permission:'documents',q:'Warum kann ich meine Datei noch nicht öffnen?',a:'Neue Dateien werden zuerst auf Viren geprüft. Dauert es länger als einige Minuten, wählen Sie „Prüfstatus aktualisieren“ oder melden Sie es der Verwaltung.'},
 {section:'assistant',q:'Kann der Assistent etwas verbindlich machen?',a:'Nein. Er bereitet vor. Freigaben, Versand, Buchungen und Zahlungen lösen nur Sie selbst aus, und nur mit den passenden Rechten.'},
 {section:'assistant',q:'Wie bekomme ich bessere Antworten?',a:'Öffnen Sie zuerst den Kunden, Auftrag oder Plan, um den es geht. Nennen Sie Maße mit Einheit und schreiben Sie, was herauskommen soll. Für ein neues Thema ein neues Gespräch beginnen.'},
 {section:'assistant',q:'Kann der Assistent sich irren?',a:'Ja. Prüfen Sie Namen, Daten, Maße und Preise immer selbst, besonders bei Inschriften. Der Assistent zeigt, was er angenommen hat und was noch offen ist.'},
 {section:'assistant',q:'Der Assistent ist nicht verfügbar.',a:'Dann fehlt der Zugang, die Kostengrenze ist erreicht oder der Anbieter ist gerade nicht erreichbar. Die Meldung nennt den Grund. Alles andere in der Suite funktioniert ohne Assistent.'},
 {section:'admin',permission:'admin.integrations',q:'Wann arbeitet Sonnet 5.6, wann Opus 5.6?',a:'Sonnet 5.6 beantwortet kurze Fragen und erledigt Büroaufgaben. Opus 5.6 liest Unterlagen, bearbeitet Pläne und prüft gründlich. Die Suite wählt das selbst; ändern können Sie es unter „Integrationen“.'},
 {section:'admin',permission:'admin.integrations',q:'Warum fehlen manche Kosten im KI-Verbrauch?',a:'Bricht eine Anfrage ab, meldet der Anbieter nicht immer den Verbrauch. Solche Aufrufe stehen als offen in der Übersicht, damit keine falsche Null erscheint.'},
];
const allowed=(permissions:string[],permission?:string)=>!permission||permissions.includes(permission)||permissions.includes(permission+'.read');
/** A TechAdmin has no business records; the general record guides would lead nowhere. */
export function helpFor(permissions:string[]){return guides.filter(guide=>allowed(permissions,guide.permission));}
export function faqsFor(permissions:string[]){return faqs.filter(faq=>allowed(permissions,faq.permission));}
const topics:Record<string,string>={customers:'customer',inquiries:'customer',quotes:'sales','change-orders':'change',orders:'orders','work-packages':'orders',sites:'orders',assignment:'assignment',deliveries:'handover',acceptances:'handover',defects:'handover',dispatch:'dispatch',studio:'memorial',cemeteries:'memorial',graves:'memorial',fonts:'memorial',invoices:'finance',office:'finance',payments:'payments',receivables:'payments',dunning:'payments','bank-imports':'payments','bank-transactions':'payments',datev:'datev','accounting-periods':'datev',suppliers:'purchasing',purchasing:'purchasing','purchase-orders':'purchasing','material-requirements':'purchasing','supplier-invoices':'supplier-invoice',payables:'supplier-invoice',stock:'inventory','stock-locations':'inventory',inventory:'count',team:'team','employment-periods':'team','work-schedules':'team','leave-entitlements':'team',time:'time',leave:'leave',documents:'documents',imports:'documents',reports:'reports',jobs:'system',feedback:'feedback',test:'feedback'};
const settingsTopics:Record<string,string>={system:'system',numbering:'numbering',users:'users',integrations:'ai',usage:'ai',feedback:'feedback'};
/** The guide that explains the page a person came from. */
export function helpTopic(from:string|null|undefined,tab:string|null|undefined,permissions:string[]){
 if(!from)return undefined;
 const wanted=from==='settings'?settingsTopics[tab??'']??'company':from==='time'&&tab==='review'?'review':topics[from];
 const open=helpFor(permissions);return open.find(guide=>guide.id===wanted)??(wanted==='purchasing'?open.find(guide=>guide.id==='goods-receipt'):undefined);
}
const fold=(value:string)=>value.toLocaleLowerCase('de-DE').replaceAll('ä','ae').replaceAll('ö','oe').replaceAll('ü','ue').replaceAll('ß','ss');
/** Every word has to occur; umlauts may be typed as ae, oe, ue. */
export function helpMatches(term:string,...texts:(string|undefined)[]){
 const haystack=fold(texts.filter(Boolean).join(' '));
 return fold(term).split(/\s+/).filter(Boolean).every(word=>haystack.includes(word));
}
/** All words by which a guide can be found. */
export const guideSearch=(guide:HelpGuide)=>[guide.title,guide.intro,guide.words,guide.tip,...guide.steps,helpSections.find(section=>section.id===guide.section)?.label];
const everyday:Record<string,string[]>={
 Owner:['orders','sales','finance','reports'],SuperAdmin:['users','ai','orders','finance'],Office:['customer','sales','finance','documents'],
 Finance:['finance','payments','supplier-invoice','reports'],Planner:['memorial','room','versions','orders'],Dispatcher:['dispatch','orders','review','time'],
 Workshop:['assignment','goods-receipt','inventory','time'],Employee:['assignment','time','leave','documents'],HR:['team','review','leave','time'],
 TaxAdvisor:['reports','documents','time'],TechAdmin:['system','orientation'],
};
/** The three or four tasks that fill most days in this role. */
export function everydayGuides(role:string|undefined,permissions:string[]){
 const visible=helpFor(permissions),wanted=everyday[role??'']??[];
 return wanted.map(id=>visible.find(guide=>guide.id===id)).filter((guide):guide is HelpGuide=>!!guide);
}
