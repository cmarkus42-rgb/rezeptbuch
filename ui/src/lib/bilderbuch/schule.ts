// Kochschule: Kapitel der Grundrezepte, Gruppen der Techniken und das Erkennen von Techniken im Text. Ohne Netz, einzeln testbar.
export interface Technik { thema: string; name: string; gruppe: string; bild: string; kurz: string; formen: string[] }
export interface Lehre { kurz: string; aussagen: { art: string; text: string; quelle: number }[]; quellen: { nr: number; titel: string; url: string }[]; gelesen?: number }

/** Kennung, Name und ein Bild aus zeichnungen.js; die Kennungen stehen auch in kueche/rezeptbuch.py und in der Datenbank. */
export const KAPITEL: [string, string, string][] = [
  ['fonds', 'Fonds und Brühen', 'knochen'], ['saucen', 'Saucen', 'sauce'], ['pasten', 'Würzpasten und Mischungen', 'currypastegruen'], ['teige', 'Teige, Brot und Nudeln', 'teig'],
  ['koerner', 'Reis, Hülsenfrüchte und Beilagen', 'reis'], ['eier_milch', 'Eier, Milch und Tofu', 'ei'], ['eingelegt', 'Eingelegt und fermentiert', 'kimchi'], ['suess', 'Süße Grundlagen', 'vanille'],
];
export const GRUPPEN: [string, string][] = [
  ['schneiden', 'Schneiden und vorbereiten'], ['wuerzen', 'Würzen und ziehen lassen'], ['braten', 'Braten und rösten'], ['garen', 'Garen in Flüssigkeit und Dampf'],
  ['frittieren', 'Frittieren'], ['saucen', 'Saucen und Binden'], ['backen', 'Teig und Backen'], ['haltbar', 'Haltbar machen'],
];
export const TECHNIK_TEILE: [string, string][] = [['warum', 'Was dabei passiert'], ['so', 'So geht’s'], ['zeichen', 'Daran merkst du es'], ['fehler', 'Was gern schiefgeht']];
export const LEHRE_TEILE: [string, string][] = [['kern', 'Worauf es ankommt'], ['zeichen', 'Daran merkst du es'], ['rettung', 'Wenn es schiefgeht'], ['weiter', 'Was daraus wird'], ['vorrat', 'Aufheben']];
export const kapitelName = (k: string | null | undefined) => KAPITEL.find(([id]) => id === k)?.[1] ?? '';

export interface Finder { muster: RegExp; themen: string[] }
const fest = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/ /g, '\\s+');
/** Ein Muster für alle Techniken, je Technik eine Klammer. `*` am Ende einer Form steht für beliebige Endungen. */
export function finder(techniken: Pick<Technik, 'thema' | 'formen'>[]): Finder | null {
  const l = techniken.filter((t) => t.formen?.length);
  if (!l.length) return null;
  const teile = l.map((t) => `(${[...t.formen].sort((a, b) => b.length - a.length).map((f) => (f.endsWith('*') ? `${fest(f.slice(0, -1))}\\p{L}*` : fest(f))).join('|')})`);
  return { muster: new RegExp(`(?<!\\p{L})(?:${teile.join('|')})(?!\\p{L})`, 'giu'), themen: l.map((t) => t.thema) };
}
/** Was davor steht, ändert den Sinn: „die Hitze reduzieren“ ist kein Einkochen, „glasig anbraten“ und „die Paste anbraten“ kein scharfes Anbraten. */
const AUSSER: Record<string, RegExp> = { reduzieren: /(?:Hitze|Temperatur|Flamme)[^.,;:]{0,30}$/i, 'scharf anbraten': /(?:(?:glasig|farblos|sanft|leicht)\s+|(?:paste|Kokosmilch)[^.;:]{0,20})$/i, frittieren: /\bwie\s+$/i };
/** Zerlegt einen Text; jede Technik wird nur beim ersten Mal markiert. `schon` merkt sich das über mehrere Texte. */
export function markiere(text: string, f: Finder | null, schon = new Set<string>()): { text: string; thema?: string }[] {
  if (!f) return [{ text }];
  const aus: { text: string; thema?: string }[] = []; let hier = 0;
  for (const m of text.matchAll(f.muster)) {
    const thema = f.themen[m.slice(1).findIndex((g) => g !== undefined)];
    if (schon.has(thema) || AUSSER[thema]?.test(text.slice(0, m.index))) continue;
    schon.add(thema);
    if (m.index > hier) aus.push({ text: text.slice(hier, m.index) });
    aus.push({ text: m[0], thema }); hier = m.index + m[0].length;
  }
  if (hier < text.length) aus.push({ text: text.slice(hier) });
  return aus;
}
