// Sprechfassung: Rezepttext so, wie man ihn vorliest. Zahlen, Einheiten, Brüche und Abkürzungen werden Wörter.
type Fall = 'nom' | 'akk' | 'dat';
type Geschlecht = 'm' | 'f' | 'n';

const EINER = ['null', 'eins', 'zwei', 'drei', 'vier', 'fünf', 'sechs', 'sieben', 'acht', 'neun', 'zehn', 'elf', 'zwölf', 'dreizehn', 'vierzehn', 'fünfzehn', 'sechzehn', 'siebzehn', 'achtzehn', 'neunzehn'];
const ZEHNER = ['', '', 'zwanzig', 'dreißig', 'vierzig', 'fünfzig', 'sechzig', 'siebzig', 'achtzig', 'neunzig'];
/** Ganze Zahl als Wort: 1200 wird „eintausendzweihundert“. */
export function zahlwort(n: number): string {
  if (n < 20) return EINER[n];
  const vorn = (k: number) => (k === 1 ? 'ein' : zahlwort(k));
  if (n < 100) return (n % 10 ? `${vorn(n % 10)}und` : '') + ZEHNER[Math.floor(n / 10)];
  for (const [w, name] of [[1000, 'tausend'], [100, 'hundert']] as const) if (n >= w) return vorn(Math.floor(n / w)) + name + (n % w ? zahlwort(n % w) : '');
  return String(n);
}

// Einheit: [Einzahl, Mehrzahl, Geschlecht]
const LOEFFEL = (w: string): [string, string, Geschlecht] => [w, w, 'm'];
const EINHEITEN: Record<string, [string, string, Geschlecht]> = {
  g: ['Gramm', 'Gramm', 'n'], kg: ['Kilogramm', 'Kilogramm', 'n'], mg: ['Milligramm', 'Milligramm', 'n'],
  ml: ['Milliliter', 'Milliliter', 'm'], cl: ['Zentiliter', 'Zentiliter', 'm'], dl: ['Deziliter', 'Deziliter', 'm'], l: ['Liter', 'Liter', 'm'], Liter: ['Liter', 'Liter', 'm'],
  EL: LOEFFEL('Esslöffel'), Esslöffel: LOEFFEL('Esslöffel'), TL: LOEFFEL('Teelöffel'), Teelöffel: LOEFFEL('Teelöffel'),
  cm: ['Zentimeter', 'Zentimeter', 'm'], mm: ['Millimeter', 'Millimeter', 'm'], W: ['Watt', 'Watt', 'n'], kcal: ['Kilokalorie', 'Kilokalorien', 'f'], '%': ['Prozent', 'Prozent', 'n'],
  'Msp.': ['Messerspitze', 'Messerspitzen', 'f'], 'Pck.': ['Päckchen', 'Päckchen', 'n'], 'Pkg.': ['Packung', 'Packungen', 'f'], 'Stk.': ['Stück', 'Stück', 'n'],
  '°C': ['Grad', 'Grad', 'n'], '°F': ['Grad Fahrenheit', 'Grad Fahrenheit', 'n'], '°': ['Grad', 'Grad', 'n'], Grad: ['Grad', 'Grad', 'n'],
  'Min.': ['Minute', 'Minuten', 'f'], Min: ['Minute', 'Minuten', 'f'], min: ['Minute', 'Minuten', 'f'], 'Std.': ['Stunde', 'Stunden', 'f'], Std: ['Stunde', 'Stunden', 'f'], h: ['Stunde', 'Stunden', 'f'], 'Sek.': ['Sekunde', 'Sekunden', 'f'], Sek: ['Sekunde', 'Sekunden', 'f'],
};
const FEM = /(?:e|ung|ur|zwiebel|kartoffel|paprika|zucchini|avocado|mango|papaya|chili|nuss|knolle|muschel|hand|handvoll|packung|minuten|stunden)$/i;
const NEU = /(?:chen|lein|ei|blatt|stück|glas|brot|huhn|filet|bund|kraut|öl|gelb|weiß|steak|kotelett|gramm|kilo|prozent|grad)$/i;
const MASK = /(?:apfel|granatapfel|zweig|kopf|löffel|würfel|becher|liter|kohl|kürbis|fisch|teig|brokkoli|kohlrabi|salat|rettich|stängel|stiel|schuss|spritzer|topf|kolben|fenchel|sellerie|lauch|sternanis|knochen|meter|tag|teil|käse|pfirsich)$/i;
const geschlecht = (wort: string): Geschlecht | null => (MASK.test(wort) ? 'm' : NEU.test(wort) ? 'n' : FEM.test(wort) ? 'f' : null);

const ein = (g: Geschlecht | null, f: Fall) => (g === 'f' ? (f === 'dat' ? 'einer' : 'eine') : f === 'dat' ? 'einem' : g === 'm' && f === 'akk' ? 'einen' : 'ein');
const halb = (g: Geschlecht | null, f: Fall) => `${ein(g, f)} halbe${f === 'dat' ? 'n' : g === 'm' ? (f === 'akk' ? 'n' : 'r') : g === 'f' ? '' : 's'}`;

const BRUCH: Record<string, number> = { '¼': 0.25, '½': 0.5, '¾': 0.75, '⅓': 1 / 3, '⅔': 2 / 3, '⅛': 0.125 };
const TEILE: [number, string][] = [[0.125, 'achtel'], [0.25, 'viertel'], [1 / 3, 'drittel'], [0.5, 'halb'], [2 / 3, 'zwei drittel'], [0.75, 'drei viertel']];
const wert = (t: string): number => {
  const m = t.trim().match(/^(\d+)?\s*([¼½¾⅓⅔⅛])$/); if (m) return Number(m[1] ?? 0) + BRUCH[m[2]];
  const b = t.trim().match(/^(?:(\d+)\s+)?(\d+)\/(\d+)$/); if (b) return Number(b[1] ?? 0) + Number(b[2]) / Number(b[3]);
  return Number(t.replace(',', '.'));
};
/** Zahl vor einem Wort; bei 1 und ½ richtet sie sich nach Geschlecht und Fall. */
function sage(t: string, g: Geschlecht | null, f: Fall): string {
  const n = wert(t), ganz = Math.floor(n + 1e-9), rest = n - ganz, teil = TEILE.find(([w]) => Math.abs(w - rest) < 0.006)?.[1];
  if (rest < 1e-6) return ganz === 1 ? ein(g, f) : zahlwort(ganz);
  if (!teil) return `${zahlwort(ganz)} Komma ${[...(t.split(/[.,]/)[1] ?? '')].map((z) => EINER[Number(z)]).join(' ')}`;
  if (!ganz) return teil === 'halb' ? halb(g, f) : teil.includes(' ') ? teil : `${ein(g, f)} ${teil}`;
  return `${ganz === 1 ? 'ein' : zahlwort(ganz)}${teil === 'halb' ? 'einhalb' : teil.includes(' ') ? teil.replace(' ', '') : `ein${teil}`}`;
}

const KURZ: [RegExp, string][] = [
  [/\bca\.\s?/g, 'circa '], [/\bCa\.\s?/g, 'Circa '], [/\bz\.\s?B\./g, 'zum Beispiel'], [/\bd\.\s?h\./g, 'das heißt'], [/\bu\.\s?a\./g, 'unter anderem'], [/\bo\.\s?ä\./g, 'oder Ähnliches'], [/\bevtl\./g, 'eventuell'], [/\bggf\./g, 'gegebenenfalls'],
  [/\bbzw\./g, 'beziehungsweise'], [/\busw\./g, 'und so weiter'], [/\betc\./g, 'et cetera'], [/\binkl\./g, 'inklusive'], [/\bmind\./g, 'mindestens'], [/\bmax\./g, 'maximal'], [/\bgeh\./g, 'gehäufte'], [/\bgestr\./g, 'gestrichene'], [/\bgem\./g, 'gemahlen'], [/\bgetr\./g, 'getrocknet'], [/\bNr\./g, 'Nummer'],
  [/\bTK-/g, 'Tiefkühl-'], [/\bTK\b/g, 'tiefgekühlt'], [/Ober-\s?\/\s?Unterhitze/g, 'Ober- und Unterhitze'], [/\bO\/U-Hitze/g, 'Ober- und Unterhitze'], [/[Øø]\s?(?=\d)/g, 'Durchmesser '], [/(\d)\s?[x×]\s?(?=\d)/g, '$1 mal '], [/\s&\s/g, ' und '], [/\s\+\s/g, ' plus '], [/[~≈]\s?(?=\d)/g, 'etwa '],
];
const EINE = String.raw`(?:\d+\s+)?\d+\/[1-9]\d*|\d+\s?[¼½¾⅓⅔⅛]|[¼½¾⅓⅔⅛]|\d+(?:[.,]\d+)?`;
const NACH = Object.keys(EINHEITEN).sort((a, b) => b.length - a.length).map((k) => k.replace('.', '\\.')).join('|');
const MENGE = new RegExp(String.raw`(?<![\p{L}\d.,\/])(${EINE})(?:\s*(?:–|-|bis)\s*(${EINE}))?(?:[\s\u00a0-]?(${NACH})(?![\p{L}\d]))?`, 'gu');
const ORDNUNG = ['', 'ersten', 'zweiten', 'dritten', 'vierten', 'fünften', 'sechsten', 'siebten', 'achten', 'neunten', 'zehnten'];

export function sprich(text: string, fall: Fall = 'akk'): string {
  let t = text.replace(/\u00a0/g, ' ');
  for (const [muster, wort] of KURZ) t = t.replace(muster, wort);
  t = t.replace(/(\d)\.(\d{3})(?!\d)/g, '$1$2') // Tausenderpunkt
    .replace(/\b(\d{1,2})[:.](\d{2})\s?Uhr/g, (_, h, m) => `${h === '1' ? 'ein' : zahlwort(Number(h))} Uhr${Number(m) ? ` ${zahlwort(Number(m))}` : ''}`)
    .replace(/\b(\d{1,2}) Uhr/g, (_, h) => `${h === '1' ? 'ein' : zahlwort(Number(h))} Uhr`)
    .replace(/\b([Aa]m|[Bb]eim|[Ii]m|[Zz]um|[Vv]om|[Dd]en) (10|[1-9])\. (?=\p{Lu})/gu, (_, w, n) => `${w} ${ORDNUNG[Number(n)]} `)
    .replace(/(\d+)(?=er\b|-?fach|-?minütig|-?stündig)/g, (_, n) => (n === '1' ? 'ein' : zahlwort(Number(n)))).replace(/([a-zäöü])-(?=fach|minütig|stündig)/g, '$1');
  t = t.replace(MENGE, (ganz, a: string, b: string | undefined, einheit: string | undefined, stelle: number, alles: string) => {
    const davor = alles.slice(0, stelle), danach = alles.slice(stelle + ganz.length), n = wert(b ?? a);
    const f: Fall = /(?:^|[\s(])(?:mit|aus|von|bei|nach|zu|in|auf|ab|seit|vor)\s+(?:je\s+|circa\s+|etwa\s+)?$/i.test(davor) && !/(?:^|\s)in\s+(?:circa\s+|etwa\s+)?$/i.test(davor.replace(/.*\s(?=in\s)/, '')) || /(?:^|\s)in\s+(?:circa\s+|etwa\s+)?$/i.test(davor) && !/cm|mm/.test(einheit ?? '') ? 'dat' : fall;
    const bis = (g: Geschlecht | null) => (b ? `${wert(a) === 1 ? (g === 'f' ? 'eine' : 'ein') : sage(a, g, f)} bis ${sage(b, g, f)}` : sage(a, g, f));
    if (einheit) {
      const [eins, viele, g] = EINHEITEN[einheit];
      if (/^(?:°C|°F|°|Grad|%)$/.test(einheit)) return `${b ? `${zahl(a)} bis ` : ''}${wert(b ?? a) === 1 ? 'ein' : zahl(b ?? a)} ${eins}`;
      // „2-cm-Stücke“ bleibt ein Wort, sonst folgt ein Leerzeichen von selbst; „Min.“ am Satzende behält den Punkt
      const ende = /^(?:Min|Std|Sek)\.$/.test(einheit) && /^\s*(?:$|\p{Lu}(?!\p{L}*zeit))/u.test(danach) ? '.' : '';
      return `${bis(g)} ${n > 1 ? viele : eins}${ende}`;
    }
    // Ohne Einheit entscheidet das nächste Hauptwort, davor die Endung eines Eigenschaftsworts („1 rote Zwiebel“)
    const wort = danach.match(/^\s+(?:(\p{Ll}+)\s+)?(?:\p{Ll}+\s+)?(\p{Lu}[\p{L}-]*)/u), adj = wort?.[1] ?? '';
    const g = (wort && geschlecht(wort[2])) ?? (/e$/.test(adj) ? 'f' : /es$/.test(adj) ? 'n' : /e[nr]$/.test(adj) ? 'm' : null);
    if (!wort && n === 1 && !b) return 'eins';
    return bis(g);
  });
  return t.replace(/\s*\/\s*(?=\p{L})/gu, ' oder ').replace(/\s*\(([^)]*)\)\s*([.,;:!?])?/g, (_, i, z) => `, ${i}${z ?? ','} `).replace(/\s*[–—]\s*/g, ', ').replace(/\s*;\s*/g, ', ').replace(/[„“"]/g, '')
    .replace(/,\s*,/g, ',').replace(/\s+([.,:!?])/g, '$1').replace(/\s+/g, ' ').trim();
}
const zahl = (t: string) => sage(t, 'n', 'nom').replace(/^ein$/, 'eins');

/** Einzelne Sätze: Sprachausgaben brechen lange Texte ab, und eine Pause lässt sich dazwischen setzen. */
export const saetze = (text: string): string[] => text.split(/(?<=[.!?:])\s+(?=\p{Lu})/u).map((s) => s.trim()).filter(Boolean);
/** Zutaten, deren Menge nur im Bild steht: „Dafür: zweihundert Gramm Möhren und ein Esslöffel Öl.“ */
export function sprichZutaten(liste: string[]): string {
  const l = liste.map((z) => sprich(z, 'nom'));
  return l.length ? `Dafür: ${l.length > 1 ? `${l.slice(0, -1).join(', ')} und ${l[l.length - 1]}` : l[0]}.` : '';
}
