// Rechenwerk des Bilderbuchs: Bilder, Mengen und Zutaten je Schritt. Ohne DOM, läuft auch auf dem Server.
import type { Ingredient, Recipe } from '../pocketbase';
import { ZEICHNUNG, bildName, formen, zeichne } from './zeichnungen.js';

/** Zutatentext (siehe norm) zu Bildname; null: bekannt, aber ohne passendes Bild. */
export type Bilder = Record<string, string | null>;
export const OHNE_BILD = 'teller';

/** Schlüssel im Bildwörterbuch; gleich gebaut wie norm() in ext/app/services/symbole.py. */
export const norm = (text: string) => text.replace(/\s+/g, ' ').trim().toLowerCase().slice(0, 200);

/** Erst das gemeinsame Bildwörterbuch, dann die Wortregeln. */
export function bildVon(zutat: string, bilder: Bilder): string {
  const b = bilder[norm(zutat)];
  if (b === null) return OHNE_BILD;
  return b && b in ZEICHNUNG ? b : bildName(zutat);
}
export const svg = (bild: string): string => zeichne(bild, 'farbe');

// ---------- Mengen ----------
const EINE = String.raw`(?:\d+\s+)?\d+\/[1-9]\d*|\d+(?:[.,]\d+)?|[¼½¾⅓⅔]`;
const ZAHL = String.raw`(?:${EINE})(?:\s*(?:–|-|bis)\s*(?:${EINE}))?`;
const BRUCH: [number, string][] = [[0.25, '¼'], [1 / 3, '⅓'], [0.5, '½'], [2 / 3, '⅔'], [0.75, '¾']];

/** „2“, „1,5“, „1 1/2“, „½“ oder „2–3“ als Zahlen; null, wenn es keine Menge ist („etwas“). */
export function lies(text: string | null | undefined): number[] | null {
  const t = (text ?? '').trim();
  if (!new RegExp(`^${ZAHL}$`).test(t)) return null;
  return t.split(/\s*(?:–|-|bis)\s*/).map((s) => {
    const zeichen = BRUCH.find(([, z]) => z === s);
    if (zeichen) return zeichen[0];
    const b = s.match(/^(?:(\d+)\s+)?(\d+)\/(\d+)$/);
    return b ? Number(b[1] ?? 0) + Number(b[2]) / Number(b[3]) : Number(s.replace(',', '.'));
  });
}
const komma = (n: number, stellen: number) => String(+n.toFixed(stellen)).replace('.', ',');
function schoen(n: number, einheit: string): string {
  if (/^(g|ml|kg|l|cl|dl)$/i.test(einheit)) return komma(n >= 100 ? Math.round(n / 5) * 5 : n, n >= 10 ? 0 : n >= 1 ? 1 : 2);
  const ganz = Math.floor(n + 0.04), rest = n - ganz;
  if (rest < 0.08) return ganz ? String(ganz) : komma(Math.max(n, 0.01), 2);
  if (rest > 0.88) return String(ganz + 1);
  return (ganz || '') + BRUCH.reduce((a, b) => (Math.abs(b[0] - rest) < Math.abs(a[0] - rest) ? b : a))[1];
}
const MEHRZAHL: Record<string, string> = { zweig: 'Zweige', zehe: 'Zehen', scheibe: 'Scheiben', prise: 'Prisen', dose: 'Dosen', stange: 'Stangen', tasse: 'Tassen', packung: 'Packungen', blatt: 'Blätter', kugel: 'Kugeln', knolle: 'Knollen' };
const EINZAHL: Record<string, string> = Object.fromEntries(Object.entries(MEHRZAHL).flatMap(([e, m]) => [m.toLowerCase(), m.toLowerCase().replace(/n?$/, 'n')].map((k) => [k, e[0].toUpperCase() + e.slice(1)])));

/** Menge mit Einheit, umgerechnet; unlesbare Mengen bleiben, wie sie sind. */
export function menge(text: string | null, einheit: string | null, faktor = 1): string {
  let e = (einheit ?? '').trim(), n = lies(text);
  if (!n) return [text, e].filter(Boolean).join(' ').trim();
  n = n.map((x) => x * faktor);
  const groesste = n[n.length - 1];
  if (e === 'g' && groesste >= 1000) { n = n.map((x) => x / 1000); e = 'kg'; }
  else if (e === 'ml' && groesste >= 1000) { n = n.map((x) => x / 1000); e = 'l'; }
  const zahlen = e === 'kg' || e === 'l' ? n.map((x) => komma(x, 2)) : n.map((x) => schoen(x, e));
  if (/^stück$/i.test(e)) e = '';
  else { const eins = EINZAHL[e.toLowerCase()] ?? e; e = groesste > 1 ? MEHRZAHL[eins.toLowerCase()] ?? e : eins; }
  return [...new Set(zahlen)].join('–') + (e ? ` ${e}` : '');
}

// ---------- Namen ----------
export const kurz = (zutat: string) =>
  zutat.replace(/\s*\(.*?\)/g, '').replace(/,.*$/, '').replace(/\s+(?:nach (?:Geschmack|Belieben)|zum |zur |für |am Stück|in |vom |aus ).*$/, '').trim() || zutat;
const glatt = (s: string) => s.toLowerCase().replace(/ä/g, 'a').replace(/ö/g, 'o').replace(/ü/g, 'u').replace(/ß/g, 'ss').normalize('NFD').replace(/[\u0300-\u036f]/g, '');
/** Hauptwörter einer Zutat: „Salz und Pfeffer“ ergibt zwei, „geröstetes Sesamöl“ eines. */
const koepfe = (zutat: string) =>
  kurz(zutat).split(/\s+(?:und|oder|&)\s+|\s*\/\s*/)
    .map((teil) => teil.split(/\s+/).filter((w) => /^[A-ZÄÖÜ]/.test(w)).pop())
    .filter((w): w is string => !!w).map((w) => glatt(w.replace(/^Bio-/, '')));

// Diese Wörter meinen im Schritt meist das Gekochte, nicht die Zutat, die so endet („Sojasauce“)
const ALLGEMEIN = new Set(['sauce', 'saucen', 'sosse', 'paste', 'pulver', 'mischung', 'saft', 'teig', 'creme', 'suppe', 'gemuse', 'stucke']);
/** Wie gut ein Wort im Schritt zu einem Hauptwort passt: 0 gar nicht, 1 genau. */
function naehe(wort: string, kopf: string): number {
  if (wort === kopf) return 1;
  let p = 0;
  while (p < wort.length && wort[p] === kopf[p]) p++;
  if (kopf.length <= 3) return p === kopf.length && wort.length <= kopf.length + 2 ? 0.9 : 0;
  if (p >= 4 && p >= kopf.length * 0.62 && p >= wort.length * 0.5) return 0.6 + 0.3 * (p / Math.max(wort.length, kopf.length));
  const stamm = wort.replace(/(?:en|e|n)$/, ''); // „Keulen“ für „Entenkeulen“
  return stamm.length >= 4 && !ALLGEMEIN.has(wort) && kopf.length > wort.length && kopf.replace(/(?:en|e|n)$/, '').endsWith(stamm) ? 0.5 : 0;
}

// ---------- Schritte ----------
export interface SchrittZutat { nr: number; name: string; bild: string; menge: string | null; einheit: string | null; rest?: boolean; vor?: boolean; kuehl?: boolean } // vor: selbst Gekochtes aus dem Ablaufplan
export type Teil =
  | { art: 'text' | 'grad' | 'menge'; text: string }
  | { art: 'uhr'; text: string; sekunden: number };
export interface Schritt { kopf: string; teile: Teil[]; zutaten: SchrittZutat[] }

const EINHEIT = 'kg|g|ml|cl|dl|l|EL|TL|Prisen?|Zweigen?|Zweig|Zehen?|Scheiben?|Stück|Dosen?|Stangen?|Blätter|Blatt';
const VOR_WORT = new RegExp(String.raw`(${ZAHL})\s*(?:(${EINHEIT})\s+)?(?:[a-zäöüß]+\s+){0,3}$`);
const GLEICH = (a: string | null, b: string | null) => {
  const f = (x: string | null) => { const y = (x ?? '').toLowerCase().replace(/^stück$/, ''); return (EINZAHL[y] ?? y).toLowerCase(); };
  return f(a) === f(b);
};

/** Titel vor dem Doppelpunkt („Schmoren: …“) abtrennen. */
function teile(schritt: string): [string, string] {
  const m = schritt.match(/^([^:.!?]{3,60}(?:\([^)]*\))?[^:.!?]{0,20}):\s+(?=\S)/);
  return m ? [m[1], schritt.slice(m[0].length)] : ['', schritt];
}

export function schritte(rezept: Pick<Recipe, 'zutaten' | 'schritte'>, bilder: Bilder, faktor = 1): Schritt[] {
  const zutaten = rezept.zutaten ?? [], namen = zutaten.map((z) => koepfe(z.zutat));
  const bisher = zutaten.map(() => ({ alles: false, summe: 0 })); // was frühere Schritte schon verbraucht haben
  return (rezept.schritte ?? []).map((ganz) => {
    const [kopf, text] = teile(ganz), stellen: [number, number, string][] = [], hier = new Map<number, SchrittZutat>();
    const ohneKlammern = text.replace(/\([^)]*\)/g, (m) => ' '.repeat(m.length));
    for (const m of ohneKlammern.matchAll(/\p{L}[\p{L}-]*/gu)) {
      if (!/^[A-ZÄÖÜ]/.test(m[0])) continue;
      const punkte = namen.map((k) => Math.max(0, ...k.map((n) => naehe(glatt(m[0]), n)))), beste = Math.max(...punkte, 0);
      if (!beste) continue;
      const davor = (text.slice(Math.max(0, m.index - 60), m.index).split(/[.;]\s|,\s|\sund\s|[()]/).pop() ?? '');
      if (/(?:^|\s)(?:keine?n?|ohne)\s+$/i.test(davor)) continue; // „kein Salz“ braucht kein Salz
      const zahl = davor.match(VOR_WORT), menge = zahl?.[1] ?? null, einheit = zahl?.[2] ?? null;
      const alle = punkte.flatMap((p, i) => (p === beste ? [i] : []));
      // Dieselbe Zutat mehrmals in der Liste: die mit passender Menge, sonst die erste noch nicht verbrauchte
      const nr = alle.find((i) => menge && zutaten[i].menge === menge && GLEICH(zutaten[i].einheit, einheit)) ?? alle.find((i) => !bisher[i].alles && !hier.has(i)) ?? alle[0];
      const z = zutaten[nr], da = { nr, name: kurz(z.zutat), bild: bildVon(z.zutat, bilder) };
      // Eine nackte Zahl gilt nur, wenn die Zutat selbst nach Stück zählt („1 Chili“, nicht „2 Keulen Knoblauch“)
      const gilt = !!zahl && (!!einheit || GLEICH(z.einheit, null));
      if (gilt) stellen.push([m.index - davor.length + zahl!.index!, zahl![1].length, einheit ?? '']);
      if (hier.has(nr)) continue;
      const gesamt = lies(z.menge), halb = /Hälfte/.test(davor);
      if (gilt) {
        hier.set(nr, { ...da, menge, einheit });
        if (GLEICH(z.einheit, einheit)) bisher[nr].summe += Math.max(...(lies(menge) ?? [0])); else bisher[nr].alles = true;
      } else if (halb && gesamt?.length === 1) {
        hier.set(nr, { ...da, menge: komma(gesamt[0] / 2, 3), einheit: z.einheit });
        bisher[nr].summe += gesamt[0] / 2;
      } else if (bisher[nr].alles || !gesamt) {
        hier.set(nr, { ...da, menge: null, einheit: null });
      } else if (bisher[nr].summe) {
        const rest = gesamt[gesamt.length - 1] - bisher[nr].summe;
        hier.set(nr, rest > 0.01 ? { ...da, menge: komma(rest, 3), einheit: z.einheit, rest: true } : { ...da, menge: null, einheit: null });
        bisher[nr].alles = true;
      } else {
        hier.set(nr, { ...da, menge: z.menge, einheit: z.einheit });
        bisher[nr].alles = true;
      }
    }
    return { kopf, teile: zerlege(text, stellen, faktor), zutaten: [...hier.values()].sort((a, b) => a.nr - b.nr) };
  });
}

/** Zeiten werden Uhren, Mengen rechnen mit. */
function zerlege(text: string, stellen: [number, number, string][], faktor: number): Teil[] {
  const funde: { von: number; bis: number; teil: Teil }[] = [];
  const muster = new RegExp(String.raw`(?<![\d.,\/])(${ZAHL})\s*(Sekunden|Minuten|Minute|Min\.|Stunden|Stunde|Std\.|°C|${EINHEIT})(?![a-zäöüß])`, 'g');
  for (const m of text.matchAll(muster)) {
    const [ganz, zahl, einheit] = m, n = lies(zahl), von = m.index, bis = von + ganz.length;
    if (!n) continue;
    if (/^(?:Sek|Min|St(?:un|d))/.test(einheit)) {
      const sekunden = Math.round(n[0] * (einheit[0] === 'M' ? 60 : /^Sek/.test(einheit) ? 1 : 3600));
      if (sekunden >= 30) funde.push({ von, bis, teil: { art: 'uhr', text: ganz, sekunden } });
    } else if (einheit === '°C') funde.push({ von, bis, teil: { art: 'grad', text: ganz } });
    else if (faktor !== 1 && !/^\s*(?:pro|je)\s/.test(text.slice(bis))) funde.push({ von, bis, teil: { art: 'menge', text: menge(zahl, einheit, faktor) + (einheit === 'Stück' ? ' Stück' : '') } });
  }
  if (faktor !== 1) for (const [von, laenge, einheit] of stellen) {
    if (!einheit && !funde.some((f) => von < f.bis && von + laenge > f.von)) funde.push({ von, bis: von + laenge, teil: { art: 'menge', text: menge(text.slice(von, von + laenge), null, faktor) } });
  }
  funde.sort((a, b) => a.von - b.von);
  const aus: Teil[] = []; let hier = 0;
  for (const f of funde) {
    if (f.von < hier) continue;
    if (f.von > hier) aus.push({ art: 'text', text: text.slice(hier, f.von) });
    aus.push(f.teil); hier = f.bis;
  }
  if (hier < text.length) aus.push({ art: 'text', text: text.slice(hier) });
  return aus;
}

// ---------- Aussehen ----------
const GRUND = new Set(['salz', 'pfeffer', 'oel', 'zucker', 'butter', 'bruehe', 'milch', OHNE_BILD, 'muskat', 'mehl', 'staerke', 'tuete', 'wasser', 'essig', 'gewuerz', 'kurkuma', 'kuemmel', 'kraeuter', 'lorbeer', 'nelke', 'senf', 'eis']);
const PLATZ = [[200, 240, 2.35, -6], [322, 268, 1.55, 10], [76, 270, 1.5, -13], [290, 112, 1.45, 15], [112, 112, 1.35, -18], [204, 66, 1.1, 5]];
const FARBEN = [['#5c2a55', '#fff3da'], ['#1d5a4a', '#ffffff'], ['#f4aca3', '#3a1230'], ['#8fc6d8', '#142f39'], ['#f3b52e', '#3b1d14'], ['#2b4a86', '#ffffff'], ['#b9d8a4', '#1f3314'], ['#e88a4f', '#33130a']];

/** Die Zutaten fürs Titelbild: was im Titel steht zuerst, Grundzutaten gar nicht. */
export function darsteller(r: Pick<Recipe, 'titel' | 'zutaten' | 'kapitel'>, bilder: Bilder, anzahl = 6): string[] {
  const titel = glatt(r.titel), l = (r.zutaten ?? []).map((z) => ({ bild: bildVon(z.zutat, bilder), vorn: koepfe(z.zutat).some((k) => k.length > 3 && titel.includes(k.slice(0, 5))) }));
  const alle = [...new Set([...l.filter((x) => x.vorn), ...l].map((x) => x.bild))], ohneGrund = alle.filter((b) => !GRUND.has(b));
  // Ein Nudelteig besteht nur aus Grundzutaten: In der Kochschule dürfen sie mit aufs Bild
  if (r.kapitel && ohneGrund.length < 3) return [...ohneGrund, ...alle.filter((b) => !ohneGrund.includes(b) && ![OHNE_BILD, 'wasser', 'salz'].includes(b))].slice(0, anzahl);
  return (ohneGrund.length ? ohneGrund : alle.filter((b) => b !== OHNE_BILD)).slice(0, anzahl);
}
export const stillleben = (namen: string[]): string =>
  `<svg class="z still" viewBox="0 0 400 390" aria-hidden="true">${namen.slice(0, 6).map((n, i) => { const [x, y, s, w] = PLATZ[i]; return `<g transform="translate(${x} ${y}) rotate(${w}) scale(${s}) translate(-50 -50)">${formen(n, 'farbe')}</g>`; }).reverse().join('')}</svg>`;
/** Grundrezepte der Kochschule sehen aus wie eine Seite im Rechenheft: helles Papier, Karos, blaue Tinte. */
const HEFT = '--g:#fbf7ea;--gt:#23407a;--karo:linear-gradient(#23407a14 1.5px,transparent 1.5px),linear-gradient(90deg,#23407a14 1.5px,transparent 1.5px)';
export function farbe(id: string, kapitel?: string | null): string {
  if (kapitel) return HEFT;
  let h = 7; for (const c of id) h = (h * 31 + c.charCodeAt(0)) >>> 0;
  const [g, t] = FARBEN[h % FARBEN.length]; return `--g:${g};--gt:${t}`;
}
export function titelTeile(titel: string): [string, string] {
  const m = titel.match(/^(.{6,}?)\s+(?:\((.+)\)$|((?:mit|aus|im)\s.+)$)/); return m ? [m[1], m[2] ?? m[3]] : [titel, ''];
}
export const DAUER = ['', 'kurz', 'mittel', 'lang', 'sehr lang'];
export function dauer(tags: string[] | null): number {
  const t = new Set(tags ?? []); return t.has('langzeit') ? 4 : t.has('aufwendig') ? 3 : t.has('moderat') ? 2 : t.has('schnell') || t.has('express') ? 1 : 0;
}
/** Bild für die Uhr eines Schritts: seine erste kennzeichnende Zutat. */
export const schrittBild = (s: Schritt): string => s.teile.some((t) => /\bGemüse\b/.test(t.text)) ? 'gemuese' : (s.zutaten.find((z) => !GRUND.has(z.bild)) ?? s.zutaten[0])?.bild ?? 'bruehe';
export type { Ingredient };
