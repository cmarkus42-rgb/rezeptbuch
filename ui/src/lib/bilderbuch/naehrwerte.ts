// Nährwerte aus der Zutatenliste. Daten: naehrwerte.json, gebaut von ext/scripts/naehrwerte.py aus BLS 4.0 und USDA.
import type { Ingredient, Recipe } from '../pocketbase';
import { bildVon, kurz, lies, type Bilder } from './rezept.ts';
import DATEN from './naehrwerte.json' with { type: 'json' };

/** Werte je 100 g in der Reihenfolge von felder, Gramm je Stück, g je ml, Schlüssel der Quelle, 1: nur ein naher Verwandter */
type Satz = [number[], number, number, string, number];
const BILDER = DATEN.bilder as unknown as Record<string, Satz>;
const VARIANTEN = (DATEN.varianten as unknown as [string[], string, Satz][]).map(([b, m, s]) => [new Set(b), new RegExp(m, 'i'), s] as const);
export type Feld = 'kcal' | 'eiweiss' | 'fett' | 'gesaettigt' | 'kohlenhydrate' | 'zucker' | 'ballast' | 'salz' | 'kalium' | 'calcium' | 'magnesium' | 'eisen' | 'zink';
const FELDER = DATEN.felder as Feld[];

export interface Anteil { name: string; bild: string; gramm: number; kcal: number; ungefaehr: boolean }
export interface Naehrwerte { je: Record<Feld, number>; anteile: Anteil[]; offen: string[]; portionen: number; reich: string[] }

/** Tagesbedarf nach EU-Verordnung 1169/2011; ab 30 % je Portion heißt es „reich an“. */
const BEDARF: Partial<Record<Feld, [string, number]>> = { ballast: ['Ballaststoffen', 30], kalium: ['Kalium', 2000], calcium: ['Calcium', 800], magnesium: ['Magnesium', 375], eisen: ['Eisen', 14], zink: ['Zink', 10] };
// Ohne Menge fallen diese nicht ins Gewicht („Salz und Pfeffer“, „Petersilie zum Bestreuen“)
const NEBENBEI = /^(?:salz|pfeffer\w*|sauce|gewuerz|kraeuter|petersilie|basilikum|thaibasilikum|minze|schnittlauch|dill|lorbeer|salbei|thymian|rosmarin|koriander|muskat|nelke|wasser|eis|holz|knochen|bananenblatt|rose|chili\w*|shiso|curryblatt|limettenblatt|zitronengras|pandan|safran)$/;

const ML: Record<string, number> = { ml: 1, cl: 10, dl: 100, l: 1000, liter: 1000, el: 15, esslöffel: 15, tl: 5, teelöffel: 5, tasse: 200, tassen: 200, schuss: 15, spritzer: 3, tropfen: 0.05, flasche: 750, flaschen: 750, glas: 200, gläser: 200 };
const G: Record<string, number> = { g: 1, gramm: 1, kg: 1000, mg: 0.001, prise: 0.4, prisen: 0.4, 'msp.': 0.4, msp: 0.4, messerspitze: 0.4, messerspitzen: 0.4, zweig: 2, zweige: 2, zweigen: 2, stängel: 3, stiel: 3, stiele: 3, bund: 30, handvoll: 30, 'handvoll.': 30, würfel: 0, knolle: 0 };
const BUND: Record<string, number> = { moehre: 400, radieschen: 150, fruehlingszwiebel: 120, spargel: 500, gemuese: 400, rotebete: 500, pakchoi: 300, blattgruen: 250, mienudeln: 100, soba: 90 };
const SCHEIBE: Record<string, number> = { ingwer: 3, galgant: 3, zitrone: 8, limette: 6, orange: 15, knoblauch: 1, zwiebel: 10, tomate: 15, gurke: 6, ananas: 60, butter: 10, kohlrabi: 15, lotuswurzel: 8, aubergine: 20, brisket: 60, steak: 150, schwein: 150, schweinebauch: 60 };
const PACKUNG: Record<string, number> = { tuete: 0, spaghetti: 500, nudeln: 500, reis: 500, mehl: 1000, zucker: 1000, butter: 250, blattgruen: 300 };

/** Satz zur Zutat: erst die Varianten zum Bild („Sahne“ statt Milch), sonst der des Bildes. */
export function satzVon(zutat: string, einheit: string, bild: string): Satz | null {
  const text = `${zutat} ${einheit}`;
  return VARIANTEN.find(([b, muster]) => b.has(bild) && muster.test(text))?.[2] ?? BILDER[bild] ?? null;
}

/** Was ohne Knochen und Schale übrig bleibt; gilt für gewogene Ware, Stückgewichte sind schon essbar gerechnet. */
function essbar(zutat: string, bild: string): number {
  if (/^(?:miesmuschel|muschel)$/.test(bild)) return 0.3;
  if (bild === 'krabbe') return 0.4;
  if (!/^(?:huhn|keule|ente|rippchen|lammkotelett)$/.test(bild) || /ohne (?:knochen|bein)|ausgelöst|entbeint|filet|brust|fleisch/i.test(zutat)) return 1;
  return bild === 'lammkotelett' ? 0.8 : /ganz/i.test(zutat) || /keule|schenkel|wing|flügel|drum|rippe|rib/i.test(zutat) || bild === 'keule' || bild === 'rippchen' ? 0.67 : 1;
}
/** „1 Stück Brisket (ca. 2–4 kg)“, „3 Dosen (à 400 ml)“: Das Gewicht in der Klammer weiß es besser als unser Stückgewicht. */
function ausKlammer(zutat: string, zahl: number, dichte: number): number | null {
  const m = zutat.match(/\(([^)]*?)(\d+(?:[.,]\d+)?(?:\s*(?:–|-|bis)\s*\d+(?:[.,]\d+)?)?)\s*(kg|g|ml|l)\b[^)]*\)/i), n = m && lies(m[2]);
  return m && n ? (n.reduce((a, b) => a + b, 0) / n.length) * { g: 1, kg: 1000, ml: dichte, l: 1000 * dichte }[m[3].toLowerCase()]! * (/(?:^|\s)(?:à|je|jeweils)\s/.test(m[1]) ? zahl : 1) : null;
}

/** Gewicht in Gramm; null, wenn Menge oder Einheit nichts hergeben. */
export function gramm(menge: string | null, einheit: string | null, zutat: string, bild: string, satz: Satz): number | null {
  const n = lies(menge), e = (einheit ?? '').trim().toLowerCase().replace(/^(?:gehäufter?|gestrichener?|geh\.|gestr\.|kleiner?|großer?|gute[rs]?)\s+/, ''), [, stueck, dichte] = satz;
  if (!n) return /^(?:prise|schuss|spritzer|handvoll)/.test(e) ? gramm('1', e, zutat, bild, satz) : null;
  const zahl = n.reduce((a, b) => a + b, 0) / n.length, mal = (x: number) => (x > 0 ? zahl * x : null);
  if (/^(?:g|gramm|kg)$/.test(e)) return mal(G[e] * essbar(zutat, bild));
  const gewogen = !e || /^(?:stück|stk|dosen?|gläs|glas|packung|pck|pkg|beutel|becher)/.test(e) ? ausKlammer(zutat, zahl, dichte) : null;
  if (gewogen) return gewogen * essbar(zutat, bild);
  if (e === 'bund') return mal(BUND[bild] ?? 30);
  if (G[e]) return mal(G[e]);
  if (ML[e]) return mal(ML[e] * dichte);
  if (/^scheiben?$/.test(e)) return mal(SCHEIBE[bild] ?? (stueck && stueck <= 60 ? stueck : 25));
  if (/^(?:knollen?|köpfe|kopf)$/.test(e) && bild === 'knoblauch') return mal(50);
  if (/^zehen?$/.test(e)) return mal(bild === 'knoblauch' ? stueck : 4);
  if (/^dosen?$/.test(e)) return mal(stueck >= 100 ? stueck : 400);
  if (/^becher$/.test(e)) return mal(stueck >= 100 ? stueck : 200);
  if (/^(?:packung(?:en)?|pck\.?|pkg\.?|päckchen|beutel|tüten?)$/.test(e)) return mal(PACKUNG[bild] || (bild === 'tuete' || stueck >= 100 || /päckchen|tüte/.test(e) ? stueck : 250));
  if (e === 'cm') return mal(/^(?:ingwer|galgant|kurkumawurzel|zimt|vanille)$/.test(bild) ? (bild === 'ingwer' || bild === 'galgant' ? 6 : 1) : 0);
  // „Stück“, ohne Einheit und alles, was ein Ganzes meint: Kopf, Stange, Blatt, Würfel, Kugel, Filet
  return /^(?:|stück|stücke?|kopf|köpfe|knollen?|stangen?|blatt|blätter|würfel|kugeln?|filets?|keulen?|rollen?|scheite|platten?|rippen?|schoten?|kolben|stk\.?|mittelgroße?|große?|kleine?)$/.test(e) ? mal(stueck) : null;
}

export function naehrwerte(r: Pick<Recipe, 'zutaten' | 'portionen'> & { schritte?: string[] | null }, bilder: Bilder): Naehrwerte | null {
  const portionen = r.portionen || 4, summe = Object.fromEntries(FELDER.map((f) => [f, 0])) as Record<Feld, number>;
  const anteile: Anteil[] = [], offen: string[] = [];
  const frittiert = /frittier|ausback|ausgebacken|schwimmend/i.test([...(r.schritte ?? []), ...(r.zutaten ?? []).map((z) => z.zutat)].join(' '));
  let mitMenge = 0;
  for (const z of (r.zutaten ?? []) as Ingredient[]) {
    if (!z.zutat?.trim()) continue;
    const bild = bildVon(z.zutat, bilder), satz = satzVon(z.zutat, z.einheit ?? '', bild), name = kurz(z.zutat);
    let g = satz && gramm(z.menge, z.einheit, z.zutat, bild, satz);
    if (!satz || g === null) { if (!NEBENBEI.test(bild) || lies(z.menge)) offen.push(name); continue; }
    const topf = frittiert && satz[0][0] > 850 && g > 150; // Frittierfett: das meiste bleibt im Topf
    if (topf) g *= 0.15;
    mitMenge++;
    satz[0].forEach((w, i) => (summe[FELDER[i]] += (w * g!) / 100));
    const kcal = (satz[0][0] * g) / 100 / portionen;
    if (kcal >= 0.5) anteile.push({ name, bild, gramm: g / portionen, kcal, ungefaehr: !!satz[4] || topf });
  }
  // Fehlt mehr als ein Drittel, führt eine Summe in die Irre
  if (!mitMenge || offen.length * 2 > mitMenge + 1 || summe.kcal < 1) return null;
  const je = Object.fromEntries(FELDER.map((f) => [f, summe[f] / portionen])) as Record<Feld, number>;
  return {
    je, offen: [...new Set(offen)], portionen, anteile: anteile.sort((a, b) => b.kcal - a.kcal),
    reich: (Object.keys(BEDARF) as Feld[]).filter((f) => je[f] >= BEDARF[f]![1] * 0.3).map((f) => BEDARF[f]![0]),
  };
}
/** Eine Schätzung soll nicht genauer aussehen, als sie ist. */
export const rundeKcal = (n: number) => Math.round(n / 10) * 10;
