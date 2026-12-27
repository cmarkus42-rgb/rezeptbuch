// Was die Möhre erzählt: Erklärungen je Seite und der Rundgang. Ohne DOM, einzeln testbar.
// `ziel` ist ein CSS-Selektor, das erste sichtbare Element zählt; mehrere in einer Liste bekommen einen gemeinsamen Ring.
// Halte, deren Ziel gerade nicht zu sehen ist (nicht angemeldet, kein Foto), fallen weg.

export interface Halt { ziel?: string | string[]; titel: string; text: string }
export type Seite = 'sammlung' | 'rezept' | 'kochen' | 'aendern' | 'neu' | 'menues' | 'menue' | 'ablauf' | 'woche' | 'einkauf' | 'papierkorb' | 'ich' | 'melden' | 'einladung' | 'verbinden' | 'kochschule';

const knopf = (name: string) => `.kn[data-n="${name}"]`;
const ANMELDEN: Halt = { ziel: '.leer .text-kn.haupt', titel: 'Erst anmelden', text: 'Was hier steht, gehört zu deinem Konto. Ein Konto bekommst du über einen Einladungslink von jemandem, der schon dabei ist.' };
const UHREN: Halt = { ziel: '.uhren', titel: 'Laufende Uhren', text: 'Sie laufen auf jeder Seite weiter. Tippe eine an, um sie anzuhalten, zu verlängern oder wegzunehmen.' };

const FORMULAR: Halt[] = [
  { ziel: '.f-titel', titel: 'Der Name', text: 'Das Gericht zuerst. Was danach mit „mit“, „aus“ oder in Klammern folgt, steht auf den Karten kleiner darunter.' },
  { ziel: '.f-kopf', titel: 'Personen und Kalorien', text: 'Aus der Personenzahl rechnet das Rezept später alle Mengen um. Die Kalorien gelten je Portion und dürfen leer bleiben, dann schätzt das Buch sie aus den Zutaten.' },
  { ziel: '.f-zutaten', titel: 'Zutaten', text: 'Menge, Einheit, Zutat. Das Bild davor sucht sich das Buch selbst. Gibt es keins, kannst du dir eins wünschen.' },
  { ziel: '.f-schritte', titel: 'Zubereitung', text: 'Ein Gedanke je Schritt kocht sich am leichtesten. Mit dem Mikrofon sprichst du einen Schritt ein, mit den Pfeilen sortierst du um.' },
  { ziel: '.f-tag', titel: 'Tags', text: 'Unter diesen Wörtern findet man das Rezept in der Sammlung wieder.' },
  { ziel: '.f-wohin', titel: 'Sammlung oder Kochschule', text: 'Ein Teig, ein Fond, eine Paste, auf die andere Gerichte bauen? Dann ist es ein Grundrezept und bekommt seinen Platz in der Kochschule.' },
  { ziel: '.f-foto', titel: 'Foto', text: 'Wenn du eins hast. Sonst malt das Buch ein Stillleben aus den Zutaten.' },
  { ziel: '.f .e-unten', titel: 'Sichern', text: 'Erst hier wird gespeichert, für alle sichtbar. Frühere Fassungen bleiben erhalten.' },
];

export const HILFE: Record<Seite, Halt[]> = {
  sammlung: [
    { titel: 'Alle Rezepte', text: 'Hier liegt das ganze Buch offen. Alles mit einem Ring kann ich dir erklären: Tippe einen an oder blättere mit den Pfeilen.' },
    { ziel: '.suchfeld', titel: 'Suchen', text: 'Ein Gericht, eine Zutat oder ein Tag. „Kürbis“ findet auch Rezepte, in denen er nur mitkocht.' },
    { ziel: knopf('Neues Rezept'), titel: 'Neues Rezept', text: 'Aus einem Link, einem Foto, einer Datei, oder du erzählst es einfach.' },
    { ziel: knopf('Kochschule'), titel: 'Kochschule', text: 'Techniken zum Nachschlagen und die Grundrezepte, nach Kapiteln geordnet.' },
    { ziel: knopf('Menüs'), titel: 'Menüs', text: 'Mehrere Gänge, die zusammengehören, mit einem Ablauf für die ganze Küche.' },
    { ziel: knopf('Wochenplan'), titel: 'Wochenplan', text: 'Was es wann gibt. Deinen Plan siehst nur du.' },
    { ziel: knopf('Einkaufszettel'), titel: 'Einkaufszettel', text: 'Die Zahl sagt, wie viel noch fehlt. Auch der Zettel gehört nur dir.' },
    { ziel: knopf('Überrasch mich'), titel: 'Überrasch mich', text: 'Würfelt eins der Rezepte aus, die gerade hier liegen. Such vorher „vegan“, dann würfelt er nur noch vegan.' },
    { ziel: knopf('Ich'), titel: 'Ich', text: 'Dein Konto, dunkle Ansicht, Freunde einladen, deine KI verbinden und wer hier was sehen kann.' },
    { ziel: '.faecher', titel: 'Fächer', text: 'Jedes Fach klappt seine Tags auf. Nimmst du mehrere, bleiben nur Rezepte, auf die alle passen.' },
    { ziel: '.s-stand', titel: 'Wie viele es sind', text: 'Suchst du nach Tags, stehen sie daneben. Tippe einen an, um ihn wieder zu lösen.' },
    { ziel: '.s-technik', titel: 'Passende Techniken', text: 'Suchst du nach „blanchieren“, steht hier der Handgriff dazu. Tippe ihn an, und er wird erklärt. Der Link daneben führt in die Kochschule.' },
    { ziel: '.karte.schule', titel: 'Kochschule', text: 'Die Seite aus dem Rechenheft führt zu den Techniken und Grundrezepten. In der Sammlung findest du sie über die Suche.' },
    { ziel: '.regal .karte:not(.schule)', titel: 'Ein Rezept', text: 'Auf dem Bild liegt, was hineinkommt. Darunter steht, wie lange es dauert, und das Blatt heißt: ohne Fleisch.' },
    { ziel: '.s-fuss a', titel: 'Eigenes Rezeptbuch', text: 'Dasselbe Buch, nur leer und auf deinem eigenen Server. Hier steht, was du dafür brauchst.' },
    UHREN,
  ],
  rezept: [
    { titel: 'Ein Rezept', text: 'Erst das Bild und die Eckdaten, dann Zutaten, Notizen und die Schritte.' },
    { ziel: [knopf('Alle Rezepte'), knopf('Kochschule')], titel: 'Zurück', text: 'Zur Sammlung, bei einem Grundrezept zur Kochschule.' },
    { ziel: '.a-titel .angaben', titel: 'Auf einen Blick', text: 'Dauer, Kalorien je Portion, ohne Fleisch. Sind die Kalorien unterstrichen, tippe darauf: Dann siehst du, aus welcher Zutat sie kommen. Ein ≈ heißt geschätzt.' },
    { ziel: '.a-tags', titel: 'Tags', text: 'Tippe einen an und du siehst alles, was genauso sortiert ist.' },
    { ziel: '.a-los', titel: 'Kochen', text: 'Ein Schritt je Bildschirm, groß genug für den Blick vom Herd.' },
    { ziel: '.personen', titel: 'Für wie viele?', text: 'Alle Mengen rechnen mit, auch die mitten im Text. Die umgerechneten sind dort unterstrichen.' },
    { ziel: '.a-leiste .kn[data-n$="Einkaufszettel"], .a-leiste .kn[data-n^="Vom Einkaufszettel"]', titel: 'Einkaufszettel', text: 'Legt alle Zutaten für deine Personenzahl auf den Zettel. Noch einmal tippen nimmt sie wieder herunter.' },
    { ziel: knopf('Einplanen'), titel: 'Einplanen', text: 'Such dir einen Tag aus, dann steht das Gericht in deiner Woche.' },
    { ziel: knopf('Raffinessen'), titel: 'Raffinessen', text: 'Der Unterschied zwischen gut und sehr gut. Zu vielen Zutaten steht hier Warenkunde mit Quellen, für den Rest ist die Frage an deine KI oder Google schon fertig.' },
    { ziel: knopf('Bearbeiten'), titel: 'Bearbeiten', text: 'Darf jeder mit Konto. Keine Angst, jede frühere Fassung bleibt erhalten.' },
    { ziel: '.a-leiste .kn[data-n="Dunkel"], .a-leiste .kn[data-n="Hell"]', titel: 'Hell oder dunkel', text: 'Für die Küche am Abend. Gilt nur auf diesem Gerät.' },
    { ziel: '.a-zutaten', titel: 'Zutaten', text: 'Tippe an, was schon bereitsteht, dann ist es abgehakt.' },
    { ziel: '.a-foto', titel: 'Das Foto', text: 'So sah es bei jemandem aus, der es schon gekocht hat, oder in der Quelle.' },
    { ziel: '.notizen', titel: 'Notizen', text: 'Schreiben oder sprechen. Das Schloss heißt: nur für dich. Die Köpfe heißen: für alle.' },
    { ziel: '.l-teil', titel: 'Aus der Kochschule', text: 'Was bei diesem Grundrezept entscheidet. Die kleine Zahl führt zur Quelle.' },
    { ziel: '.a-schritte .technik-wort', titel: 'Techniken', text: 'Gepunktet unterstrichen heißt: Tippe darauf, und du liest, wie der Handgriff geht und warum.' },
    { ziel: '.a-schritte .zeit', titel: 'Zeiten sind Uhren', text: 'Tippe auf eine Zeit im Text und sie läuft los. Mehrere gleichzeitig gehen auch.' },
    { ziel: '.tag-aendern', titel: 'Tags ändern', text: 'Falsch einsortiert? Hier umhängen oder dir Tags vorschlagen lassen.' },
    { ziel: '.a-fuss-u', titel: 'Das Kleingedruckte', text: 'Woher das Rezept stammt, wer es geändert hat, was früher darin stand, und der Papierkorb.' },
    UHREN,
  ],
  kochen: [
    { titel: 'Jetzt wird gekocht', text: 'Der Bildschirm bleibt an. Stehen Möhren im Rezept, schaue ich kurz weg.' },
    { ziel: knopf('Kochen beenden'), titel: 'Aufhören', text: 'Zurück zum Rezept. Das Buch merkt sich, bei welchem Schritt du warst.' },
    { ziel: '.punkte', titel: 'Wo du bist', text: 'Ein Punkt je Schritt. Tippe einen an, um dorthin zu springen.' },
    { ziel: '.a-kochen header .kn[data-n="Notizen"]', titel: 'Notizen', text: 'Halte sofort fest, was dir auffällt. Nach dem Essen weiß es keiner mehr.' },
    { ziel: knopf('Vorlesen'), titel: 'Vorlesen', text: 'Wenn du beide Hände im Teig hast: Ich lese dir den Schritt mit allen Mengen vor.' },
    { ziel: '.a-braucht:not(.ohne)', titel: 'Das brauchst du jetzt', text: 'Nur die Zutaten für diesen Schritt, schon umgerechnet auf deine Personenzahl.' },
    { ziel: '.a-text .zeit', titel: 'Uhr stellen', text: 'Antippen, und sie läuft, auch wenn du weiterblätterst.' },
    { ziel: '.a-text .technik-wort', titel: 'Wie ging das?', text: 'Tippe auf ein gepunktetes Wort, und die Technik wird erklärt. Dein Schritt bleibt stehen.' },
    { ziel: '.a-text .kontext', titel: 'Welches Gericht?', text: 'Im Menü wechseln sich die Gerichte ab. Farbe und Name sagen dir, an welchem du gerade arbeitest.' },
    { ziel: '.a-text .ergibt', titel: 'Was herauskommt', text: 'Das Ergebnis dieses Schritts und wofür du es später brauchst.' },
    { ziel: '.a-vor', titel: 'Einen Schritt zurück', text: 'Auf der Tastatur geht auch die Pfeiltaste.' },
    { ziel: '.a-weiter', titel: 'Weiter', text: 'Groß genug für den Ellenbogen.' },
    UHREN,
  ],
  aendern: [
    { titel: 'Rezept ändern', text: 'Ändere, was du besser weißt. Die alte Fassung findest du danach unten im Rezept wieder.' },
    ANMELDEN, ...FORMULAR,
  ],
  neu: [
    { titel: 'Neues Rezept', text: 'Gib mir irgendetwas, aus dem man ein Rezept lesen kann. Übersetzen, umrechnen und sortieren macht das Buch.' },
    ANMELDEN,
    { ziel: '.e-feld textarea', titel: 'Link oder Text', text: 'Eine Rezeptseite, ein Video mit Untertiteln oder ein hineinkopierter Text. Auch eine fremde Sprache ist in Ordnung.' },
    { ziel: '.e-wege', titel: 'Foto, Datei, Stimme', text: 'Fotografiere Omas Karteikarte, lade ein PDF hoch oder erzähl das Rezept, wie du es am Telefon erklären würdest.' },
    { ziel: '.e-feld .n-los', titel: 'Los geht’s', text: 'Du siehst das Ergebnis erst zur Kontrolle, gespeichert ist noch nichts. Lieber selbst tippen geht auch.' },
    { ziel: '.e-mehr', titel: 'Was alles geht', text: 'Die ganze Liste, auch der Umzug aus anderen Rezept-Apps und das Mitnehmen aller Rezepte.' },
    { ziel: '.e-liste', titel: 'Viele auf einmal', text: 'Nimm den Haken weg, wo du ein Rezept nicht haben willst.' },
    { ziel: '.e-fotos', titel: 'Deine Fotos', text: 'Zum Vergleichen: Tippe eins an, um es groß zu sehen.' },
    ...FORMULAR,
  ],
  kochschule: [
    { titel: 'Kochschule', text: 'Hier stehen die Handgriffe und Grundrezepte, auf denen fast alles andere im Buch aufbaut.' },
    { ziel: '.ks-leiste .suchfeld', titel: 'Suchen', text: 'Durchsucht Techniken und Grundrezepte zugleich, auch nach Zutaten. „Ei“ findet Biskuit und Eischnee.' },
    { ziel: '.ks-wechsel', titel: 'Zwei Teile', text: 'Links die Techniken, rechts die Grundrezepte. Der Wechsel bleibt beim Blättern oben stehen.' },
    { ziel: '.ks-wege', titel: 'Kapitel', text: 'Springt zu einer Gruppe von Grundrezepten.' },
    { ziel: '.ks-technik', titel: 'Eine Technik', text: 'Tippe sie an: was dabei passiert, wie es geht, woran du es merkst und was gern schiefgeht.' },
    { ziel: '.regal .karte', titel: 'Ein Grundrezept', text: 'Kocht sich wie jedes andere Rezept. Dazu steht, worauf es ankommt und was du tust, wenn etwas schiefgeht.' },
    UHREN,
  ],
  menues: [
    { titel: 'Menüs', text: 'Gerichte, die zusammen auf den Tisch kommen. Der Clou ist der Ablauf: Er sagt dir, was du wann tust.' },
    { ziel: '.m-gaenge .karte', titel: 'Ein Menü', text: 'Im Bild liegt aus jedem Gang etwas. Darunter steht, wie viele Gänge es sind und für wie viele Leute.' },
    UHREN,
  ],
  menue: [
    { titel: 'Ein Menü', text: 'Alle Gänge auf einen Blick.' },
    { ziel: ['.m-leiste .kn[data-n="Weniger Personen"]', '.m-leiste .kn[data-n="Mehr Personen"]'], titel: 'Für wie viele?', text: 'Gilt für alle Gänge zusammen, auch auf dem Einkaufszettel.' },
    { ziel: '.m-leiste .kn[data-n$="Einkaufszettel"], .m-leiste .kn[data-n^="Vom Einkaufszettel"]', titel: 'Alles einkaufen', text: 'Die Zutaten aller Gänge auf einmal. Was mehrfach vorkommt, wird zusammengezählt.' },
    { ziel: '.m-ablauf', titel: 'Ablauf planen', text: 'Hier wird aus fünf Rezepten ein einziger Plan, auf Wunsch über mehrere Tage.' },
    { ziel: '.m-gaenge .karte', titel: 'Ein Gang', text: 'Öffnet das Rezept dahinter.' },
    { ziel: '.m-notizen', titel: 'Notizen', text: 'Was zum ganzen Menü zu sagen ist.' },
    UHREN,
  ],
  ablauf: [
    { titel: 'Der Ablauf', text: 'Alle Gerichte, zerlegt in Handgriffe und so gelegt, dass zum Essen alles gleichzeitig fertig ist.' },
    ANMELDEN,
    { ziel: '.e-oben .kn[data-n^="Zutaten"]', titel: 'Zutaten zeigen', text: 'Blendet die kleinen Bilder an den Bausteinen ein und aus. Am Handy ist es ohne ruhiger.' },
    { ziel: '.ab-wahl:nth-child(1)', titel: 'Der große Tag', text: 'Wann soll gegessen werden?' },
    { ziel: '.ab-wahl:nth-child(2)', titel: 'Für wie viele?', text: 'Rechnet alle Mengen im Plan mit.' },
    { ziel: '.ab-wahl:nth-child(3)', titel: 'Verteilen', text: 'Alles am selben Tag, ausgewogen, oder so viel wie möglich vorher. Was frisch sein muss, bleibt frisch.' },
    { ziel: '.ab-satz', titel: 'Kurz gesagt', text: 'Wann du an welchem Tag anfängst und wann gegessen wird.' },
    { ziel: '.ab-gaenge', titel: 'Wann welcher Gang?', text: 'Schiebe die Gänge in Viertelstunden, der Plan rutscht mit.' },
    { ziel: '.ab-tag > header', titel: 'Ein Tag', text: 'Von wann bis wann du kochst und wie lange davon du wirklich die Hände brauchst.' },
    { ziel: '.ab-los', titel: 'Loskochen', text: 'Führt dich Schritt für Schritt durch diesen Tag, quer durch alle Gerichte.' },
    { ziel: '.zb', titel: 'Das Zeitbild', text: 'Jede Farbe ist ein Gericht. Der volle Teil eines Balkens braucht deine Hände, der gestreifte läuft allein. Ziehen verschiebt, Antippen zeigt den Handgriff.' },
    { ziel: '.pk', titel: 'Ein Handgriff', text: 'Links, was hineingeht, rechts, was herauskommt. Unten legst du ihn auf einen anderen Tag oder eine andere Zeit.' },
    { ziel: '.ab-legende', titel: 'Zeichenerklärung', text: 'Falls ich gerade nicht da bin.' },
    UHREN,
  ],
  woche: [
    { titel: 'Deine Woche', text: 'Was es wann gibt. Diesen Plan siehst nur du.' },
    ANMELDEN,
    { ziel: [knopf('Woche davor'), knopf('Woche danach')], titel: 'Blättern', text: 'Eine Woche zurück oder weiter.' },
    { ziel: '.w-tage > li.heute, .w-tage > li', titel: 'Ein Tag', text: 'Tippe auf ein Gericht, um es zu öffnen. Menüs stehen an dem Tag, für den du ihren Ablauf planst.' },
    { ziel: '.w-kn', titel: 'Personen', text: 'Für jedes Gericht einzeln. Danach richtet sich auch der Einkauf.' },
    { ziel: '.w-tage > li > .kn', titel: 'Etwas eintragen', text: 'Sucht in allen Rezepten und legt das Gericht auf diesen Tag.' },
    { ziel: '.w-los', titel: 'Einkaufen', text: 'Legt alles auf den Zettel, was für diese Woche dort noch fehlt.' },
    UHREN,
  ],
  einkauf: [
    { titel: 'Einkaufszettel', text: 'Sortiert, wie du durch den Laden gehst. Er gehört nur dir und ist auf jedem deiner Geräte derselbe.' },
    ANMELDEN,
    { ziel: '.z-neu', titel: 'Dazuschreiben', text: 'Mehrere Sachen auf einmal, mit Komma getrennt. Oder tippe aufs Mikrofon und sag sie.' },
    { ziel: '.z-quellen', titel: 'Wofür du einkaufst', text: 'Mit dem Kreuz verschwindet ein ganzes Gericht samt Zutaten vom Zettel.' },
    { ziel: '.z-regale section', titel: 'Ein Regal', text: 'Tippe an, was im Wagen liegt. Das geht auch ohne Empfang und wird später nachgetragen.' },
    { ziel: '.e-oben .text-kn', titel: 'Aufräumen', text: 'Nimmt alles Abgehakte vom Zettel.' },
    UHREN,
  ],
  papierkorb: [
    { titel: 'Papierkorb', text: 'Hier landet, was jemand aus dem Buch genommen hat. Es bleibt liegen, bis es jemand endgültig löscht.' },
    ANMELDEN,
    { ziel: '.pk-korb li', titel: 'Ein altes Rezept', text: 'Zurückholen bringt es samt Notizen wieder ins Buch. Endgültig heißt endgültig, vorher fragt das Buch noch einmal.' },
    UHREN,
  ],
  ich: [
    { titel: 'Alles über dich', text: 'Viel ist es nicht: ein Name, ein Benutzername, ein Passwort. Keine Mailadresse.' },
    { ziel: '.leer .text-kn.haupt', titel: 'Anmelden', text: 'Zum Eintragen, Planen und Einkaufen brauchst du ein Konto, und das gibt es über einen Einladungslink.' },
    { ziel: '.i-seite form', titel: 'Dein Konto', text: 'Den Namen sehen die anderen an deinen geteilten Notizen. Mit dem Benutzernamen meldest du dich an.' },
    { ziel: '#einladen', titel: 'Freunde einladen', text: 'Ein Link, ein Konto. Solange ihn niemand benutzt hat, kannst du ihn zurückziehen.' },
    { ziel: '#anzeige', titel: 'Anzeige', text: 'Hell oder dunkel, und auf Wunsch stehen die Namen dauerhaft unter den Symbolen.' },
    { ziel: '#rundgang', titel: 'Der Rundgang', text: 'Hier fängst du ihn noch einmal von vorn an.' },
    { ziel: '#wuensche', titel: 'Wünsche und Fehler', text: 'Fehlt dir etwas oder klemmt etwas? Das landet bei dem Menschen, der das Buch betreibt.' },
    { ziel: '#ki', titel: 'Deine KI', text: 'Verbinde deine eigene KI, dann kann sie hier suchen, anlegen, planen und den Zettel füllen. Ändern und löschen kann sie nichts.' },
    { ziel: '#papierkorb', titel: 'Papierkorb', text: 'Gelöschte Rezepte, zum Zurückholen.' },
    { ziel: '#wer', titel: 'Wer sieht was?', text: 'Einmal lesen lohnt sich, bevor du etwas teilst.' },
    UHREN,
  ],
  melden: [
    { titel: 'Wünsche und Fehler', text: 'Sag, was fehlt oder klemmt. Auch ein halber Satz hilft.' },
    ANMELDEN,
    { ziel: '#postfach', titel: 'Postfach', text: 'Was die anderen geschrieben haben. Deine Antwort lesen sie auf dieser Seite.' },
    { ziel: '.e-feld .wahl', titel: 'Wunsch oder Fehler?', text: 'Bei einem Fehler geht dazu, welchen Browser du benutzt.' },
    { ziel: '.e-feld textarea', titel: 'Erzähl', text: 'Bei Fehlern hilft am meisten, was du getan hast und was stattdessen passiert ist.' },
    { ziel: '.e-feld .e-wege', titel: 'Sprechen und zeigen', text: 'Diktier es, oder leg ein Bildschirmfoto dazu.' },
    { ziel: '.i-seite > section:last-of-type .m-liste', titel: 'Was daraus wird', text: 'Hier stehen deine Meldungen mit Stand und Antwort.' },
    UHREN,
  ],
  einladung: [
    { titel: 'Willkommen', text: 'Jemand möchte mit dir kochen. Mit diesem Link bekommst du dein eigenes Konto.' },
    { ziel: '.an-film', titel: 'Der Film', text: 'Das Buch in 28 Sekunden. Er startet ohne Ton.' },
    { ziel: '.an-form', titel: 'Dein Konto', text: 'Benutzername und Passwort genügen. Merk es dir gut, zuschicken kann es dir niemand.' },
  ],
  verbinden: [
    { titel: 'KI verbinden', text: 'Eine KI bittet um Zutritt zum Buch. Lass sie nur herein, wenn du die Verbindung selbst gerade eingerichtet hast.' },
    { ziel: '.i-seite dl', titel: 'Was sie darf', text: 'Lesen und Neues anlegen. Ändern, löschen und deine Notizen lesen darf sie nicht.' },
    { ziel: '.an-form', titel: 'Zustimmen', text: 'Dein Passwort bekommt nur das Rezeptbuch, nie die KI. Trennen kannst du sie jederzeit unter „Ich“.' },
  ],
};

export interface RundHalt extends Halt {
  seite: Seite;
  /** Adresse der Seite; ohne Adresse kommt man nur über den Halt davor hin. */
  href?: string;
  /** Das Element dahinter führt selbst weiter: Antippen und „Weiter“ tun dasselbe. */
  tu?: string;
  /** Darf ausprobiert werden, ohne dass es weitergeht. */
  frei?: boolean;
}
export const RUNDGANG: RundHalt[] = [
  { seite: 'sammlung', href: '/', titel: 'Hallo, ich bin die Möhre', text: 'Ich habe eine Spitze, also zeige ich. Komm mit: von der Idee bis zum Einkaufszettel. Aussteigen kannst du jederzeit.' },
  { seite: 'sammlung', ziel: '.faecher', titel: 'Wonach ist dir?', text: 'Schnell, vegan, koreanisch: In den Fächern liegen die Tags. Oder du suchst oben nach dem, was noch im Kühlschrank ist.' },
  { seite: 'sammlung', ziel: '.regal', tu: '.regal .karte:not(.schule)', titel: 'Such dir eins aus', text: 'Tippe auf ein Gericht, das dir gefällt. Kannst du dich nicht entscheiden, nehme ich das erste.' },
  { seite: 'rezept', ziel: '.personen', frei: true, titel: 'Wie viele seid ihr?', text: 'Probier Plus und Minus aus. Alle Mengen rechnen mit, auch die mitten im Text.' },
  { seite: 'rezept', ziel: ['.a-leiste .kn[data-n*="Einkaufszettel"]', knopf('Einplanen')], titel: 'Merken und einkaufen', text: 'Der Korb schreibt die Zutaten auf deinen Zettel, der Kalender legt das Gericht in deine Woche. Beides siehst nur du.' },
  { seite: 'rezept', ziel: '.a-los', tu: '.a-los', titel: 'Jetzt wird gekocht', text: 'Tippe auf den Topf.' },
  { seite: 'kochen', ziel: '.a-weiter', frei: true, titel: 'Schritt für Schritt', text: 'Groß genug für den Blick vom Herd, und der Bildschirm bleibt an. Blättere ruhig ein Stück.' },
  { seite: 'kochen', ziel: knopf('Vorlesen'), frei: true, titel: 'Hände voll?', text: 'Dann lies nicht, hör zu. Und steht eine Zeit im Text, tippe sie an: Schon läuft eine Uhr.' },
  { seite: 'woche', href: '/woche', ziel: '.w-tage', titel: 'Deine Woche', text: 'Hier sammelt sich, was du einplanst. Mit einem Tippen wandert alles, was dafür fehlt, auf den Zettel.' },
  { seite: 'einkauf', href: '/einkauf', ziel: '.z-neu', titel: 'Dein Einkaufszettel', text: 'Nach Regalen sortiert, Doppeltes zusammengezählt. Abhaken geht auch im Keller ohne Empfang.' },
  { seite: 'neu', href: '/rezept/neu', ziel: '.e-wege', titel: 'Bring etwas mit', text: 'Dein Lieblingsrezept fehlt? Ein Foto, ein Link, oder erzähl es einfach. Aufschreiben tut es das Buch.' },
  { seite: 'sammlung', href: '/', ziel: '.hilfe-kn', titel: 'Und ich?', text: 'Ich warte hinter dem Fragezeichen, auf jeder Seite. Guten Appetit!' },
];

export function seiteVon(pfad: string, kocht = false): Seite | null {
  if (kocht) return 'kochen';
  const p = pfad.replace(/\/+$/, '') || '/';
  const fest: Record<string, Seite> = { '/': 'sammlung', '/rezept/neu': 'neu', '/menue': 'menues', '/woche': 'woche', '/kochschule': 'kochschule', '/einkauf': 'einkauf', '/papierkorb': 'papierkorb', '/ich': 'ich', '/melden': 'melden', '/einladung': 'einladung', '/oauth/verbinden': 'verbinden' };
  if (fest[p]) return fest[p];
  const m = p.match(/^\/(rezept|menue)\/[^/]+(?:\/(\w+))?$/);
  if (!m) return null;
  const unter: Record<string, Seite> = { rezept: 'rezept', 'rezept/bearbeiten': 'aendern', 'rezept/kochansicht': 'kochen', menue: 'menue', 'menue/ablauf': 'ablauf' };
  return unter[m[2] ? `${m[1]}/${m[2]}` : m[1]] ?? null;
}

// ---------- Wohin mit Möhre und Sprechblase? ----------
export interface Rechteck { l: number; o: number; r: number; u: number }
export interface Platz { links: number; oben: number; x: number; y: number; winkel: number }
const zwischen = (a: number, w: number, b: number) => Math.max(a, Math.min(w, Math.max(a, b)));

/** Die Spitze (x, y) berührt das Ziel, die Blase hängt am Kraut. `winkel` 0 heißt: Spitze nach unten. */
export function platziere(ziel: Rechteck | null, B: number, H: number, bb: number, bh: number, lang: number): Platz {
  const rand = 12, dick = lang * 0.76;
  const mitte = (B - bb) / 2;
  const z = ziel && { l: Math.max(ziel.l, 0), r: Math.min(ziel.r, B), o: Math.max(ziel.o, 0), u: Math.min(ziel.u, H) };
  if (!z || z.r - z.l < 4 || z.u - z.o < 4) { // kein Ziel im Bild: Die Möhre steht auf ihrer Blase
    const oben = zwischen(rand + dick, (H - bh + dick) / 2, H - bh - rand);
    return { links: mitte, oben, x: mitte + bb * 0.2, y: oben + 8, winkel: 8 };
  }
  const x = zwischen(34, (z.l + z.r) / 2, B - 34), links = zwischen(rand, x - bb * 0.42, B - bb - rand);
  const neigung = zwischen(-32, ((links + bb / 2 - x) / bb) * 90, 32);
  if (H - z.u >= dick + bh + rand) return { links, oben: z.u + dick, x, y: z.u + 2, winkel: 180 - neigung };
  if (z.o >= dick + bh + rand) return { links, oben: z.o - dick - bh, x, y: z.o - 2, winkel: neigung };
  const y = zwischen(34, (z.o + z.u) / 2, H - 34), hoch = zwischen(rand, y - bh / 2, H - bh - rand);
  if (B - z.r >= dick + bb + rand) return { links: z.r + dick, oben: hoch, x: z.r + 2, y, winkel: 90 };
  if (z.l >= dick + bb + rand) return { links: z.l - dick - bb, oben: hoch, x: z.l - 2, y, winkel: -90 };
  // Das Ziel füllt den Bildschirm: Blase unten, Spitze hinein
  const oben = zwischen(rand, H - bh - rand, H);
  return { links, oben, x, y: Math.max(oben - dick, 6), winkel: 180 - neigung };
}
