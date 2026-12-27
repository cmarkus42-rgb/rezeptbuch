// Ablaufplan eines Menüs. Bausteine: Zutaten und Vorprodukte rein, ein Ergebnis raus.
// Gerechnet wird rückwärts vom Servieren: ein Paar Hände, ein Ofen mit einer Temperatur. Ohne DOM und Datenbank.
import type { Gang } from '../menue';
import type { Ingredient } from '../pocketbase';
import { bildVon, darsteller, kurz, lies, menge, OHNE_BILD, titelTeile, type Bilder } from './rezept.ts';

/** Antwort des Dienstes (ext/app/services/bausteine.py). */
export interface Teil { id: string; titel: string; text: string; zutaten: { nr: number; anteil: string }[]; vorprodukte: string[]; ergebnis: string; aktiv_min: number; warten_min: number; geraet: string; temp_c: number; haltbar_std: number; aufwaermen_min: number }
export interface Eingang { name: string; bild: string; menge: string; von?: string; kuehl?: boolean }
export interface Baustein {
  id: string; gang: number; titel: string; text: string; ergebnis: string; bild: string; zutaten: Eingang[]; vor: string[]; schluss: boolean;
  aktiv: number; warten: number; dauer: number; geraet: string; temp: number; haltbar: number; aufwaermen: number; warm?: boolean;
}
export interface Geplantes extends Baustein { tag: number; start: number; ende: number; fest: boolean; kalt: boolean; steht: number; zuLang: boolean }
/** zeit: Servieren je Gang in Minuten ab Mitternacht; tag: Tage vor dem Essen; fest: von Hand gesetzte Anfänge. */
export interface Plan { personen: number; zeit: number[]; tag: Record<string, number>; fest: Record<string, number> }
export type Verteilung = 'tag' | 'ausgewogen' | 'vorher';

export const TISCH = 15, VORLAUF = 15, RASTER = 5, ABEND = 20 * 60; // Servieren bindet die Hände; Ofen vorheizen; an Vortagen ist um 20 Uhr Schluss

export const uhrzeit = (m: number) => { const x = ((m % 1440) + 1440) % 1440; return `${Math.floor(x / 60)}:${String(x % 60).padStart(2, '0')}`; };
export const spanne = (m: number) => (m < 60 ? `${m} Min.` : `${Math.floor(m / 60)} Std.${m % 60 ? ` ${m % 60} Min.` : ''}`);

/** Erste Zeiten: Vorspeise 19 Uhr, jede weitere Runde 45 Minuten später; Beilagen kommen mit dem Hauptgang. */
export function ersteZeiten(gaenge: { gang: string }[]): number[] {
  const runde = ({ gang }: { gang: string }) => (/amuse|gruß aus|aperitif/i.test(gang) ? 0 : /^(?:vor|suppe|salat|entr)/i.test(gang) ? 1 : /dessert|nach(?:tisch|speise)|süß|käsegang/i.test(gang) ? 3 : 2);
  const da = [...new Set(gaenge.map(runde))].sort();
  return gaenge.map((g) => 19 * 60 + 45 * da.indexOf(runde(g)));
}

// ---------- Bausteine ----------
/** Wie viel einer Zutat dieser Baustein braucht: möglichst eine Zahl, sonst ein Wort. */
function anteil(z: Ingredient, nr: number, a: string, alle: Teil[], dieser: Teil, f: number): string {
  a = a.trim();
  if (!a || /^(alles?|ganz)/i.test(a)) return menge(z.menge, z.einheit, f);
  const zahl = a.match(/^([\d.,/½¼¾⅓⅔]+(?:\s*(?:–|-|bis)\s*[\d.,/]+)?)\s*(\S*)$/);
  if (zahl && lies(zahl[1])) return menge(zahl[1], zahl[2], f);
  const n = lies(z.menge);
  if (n?.length === 1) {
    if (/hälfte/i.test(a)) return menge(String(n[0] / 2), z.einheit, f);
    if (/rest|übrig/i.test(a)) {
      const weg = alle.filter((b) => b !== dieser).flatMap((b) => b.zutaten).filter((q) => q.nr === nr).map((q) => {
        if (/hälfte/i.test(q.anteil)) return n[0] / 2;
        const m = q.anteil.match(/^([\d.,/½¼¾⅓⅔]+)\s*(\S*)$/); return m && m[2] === (z.einheit ?? '') ? (lies(m[1])?.[0] ?? NaN) : NaN;
      });
      const rest = n[0] - weg.reduce((s, x) => s + x, 0);
      if (rest > 0) return menge(String(rest), z.einheit, f);
    }
  }
  return /^etwas/i.test(a) ? 'etwas' : a.replace(/^(?:der|die|das) /, '');
}

export function bausteine(gaenge: Gang[], teile: (Teil[] | undefined)[], personen: number, bilder: Bilder): Baustein[] {
  return gaenge.flatMap(({ rezept }, g) => {
    const l = teile[g];
    if (!rezept || !l) return [];
    const f = personen / (rezept.portionen || 4), id = (x: string) => `${g}.${x}`, bild = new Map<string, string>();
    return l.map((b, i): Baustein => {
      const schluss = i === l.length - 1;
      const zutaten = b.zutaten.flatMap(({ nr, anteil: a }) => { const z = rezept.zutaten?.[nr - 1]; return z ? [{ name: kurz(z.zutat), bild: bildVon(z.zutat, bilder), menge: anteil(z, nr, a, l, b, f) }] : []; });
      // Bild des Ergebnisses: wie sein Name, sonst seine erste Zutat, sonst sein erstes Vorprodukt
      const nachName = bildVon(b.ergebnis.replace(/\s(?:für|auf|in|mit)\s.*/i, ''), {}), haupt = darsteller(rezept, bilder)[0];
      const b0 = schluss ? haupt : nachName !== OHNE_BILD ? nachName : zutaten.find((z) => z.bild !== OHNE_BILD)?.bild ?? bild.get(b.vorprodukte[0]) ?? haupt;
      bild.set(b.id, b0 ?? OHNE_BILD);
      return { id: id(b.id), gang: g, titel: b.titel, text: b.text, ergebnis: b.ergebnis, bild: b0 ?? OHNE_BILD, zutaten, vor: b.vorprodukte.map(id), schluss, aktiv: b.aktiv_min, warten: b.warten_min, dauer: b.aktiv_min + b.warten_min, geraet: b.geraet, temp: b.temp_c, haltbar: b.haltbar_std, aufwaermen: b.aufwaermen_min };
    });
  });
}
export const nach = <T extends Baustein>(l: T[], b: Baustein): T | undefined => l.find((x) => x.vor.includes(b.id));

// ---------- Tage ----------
/** Was sich lange genug hält, wandert samt Vorarbeiten auf den Vortag. */
export function verteile(l: Baustein[], art: Verteilung): Record<string, number> {
  const tag: Record<string, number> = {};
  if (art === 'tag') return tag;
  const mit = (b: Baustein) => { tag[b.id] = 1; for (const v of b.vor) { const x = l.find((y) => y.id === v); if (x) mit(x); } };
  l.filter((b) => b.haltbar >= (art === 'vorher' ? 24 : 48) && !b.schluss).forEach(mit);
  return tag;
}
export function tagGeht(l: Baustein[], tag: Record<string, number>, b: Baustein, t: number): boolean {
  const k = nach(l, b), danach = k ? tag[k.id] || 0 : 0;
  return !b.schluss && (t === 0 || danach >= t || b.haltbar >= 24 * (t - danach));
}
/** Vorarbeiten ziehen mit, Nachfolger rücken nur nach, wenn der Baustein näher ans Essen rückt. */
export function setzeTag(l: Baustein[], plan: Plan, id: string, t: number): Plan {
  const tag = { ...plan.tag }, fest = { ...plan.fest };
  const frueher = (b: Baustein) => { tag[b.id] = t; delete fest[b.id]; for (const v of b.vor) { const x = l.find((y) => y.id === v); if (x && (tag[v] || 0) < t) frueher(x); } };
  const spaeter = (b: Baustein) => { tag[b.id] = t; delete fest[b.id]; const k = nach(l, b); if (k && (tag[k.id] || 0) > t) spaeter(k); };
  const b = l.find((x) => x.id === id);
  if (b) { frueher(b); spaeter(b); }
  return { ...plan, tag, fest };
}

// ---------- Uhrzeiten ----------
export interface Tag { t: number; l: Geplantes[]; von: number; bis: number; hand: number }
const ueber = (a: number, b: number, c: number, d: number) => a < d && c < b;

export function plane(roh: Baustein[], plan: Plan): { l: Geplantes[]; tage: Tag[] } {
  const l: Geplantes[] = roh.map((b) => ({ ...b, vor: [...b.vor], tag: plan.tag[b.id] || 0, start: 0, ende: 0, fest: false, kalt: false, steht: 0, zuLang: false }));
  // Kalt Gelagertes, das warm gebraucht wird, bekommt am Kochtag einen eigenen Baustein
  for (const b of [...l]) {
    const k = nach(l, b);
    if (!k || k.tag >= b.tag) continue;
    b.kalt = true;
    if (!b.aufwaermen) continue;
    const w: Geplantes = { ...b, id: `${b.id}w`, warm: true, kalt: false, titel: `${b.ergebnis} erwärmen`, text: `${b.ergebnis} aus dem Kühlschrank nehmen und bei kleiner Hitze ${b.aufwaermen} Minuten langsam erwärmen, dabei ab und zu umrühren.`, aktiv: 3, warten: b.aufwaermen, dauer: 3 + b.aufwaermen, geraet: 'herd', temp: 0, haltbar: 1, aufwaermen: 0, zutaten: [], vor: [b.id], tag: k.tag };
    k.vor = k.vor.map((v) => (v === b.id ? w.id : v));
    l.push(w);
  }
  const fertig: Geplantes[] = [], offen = new Set(l);
  while (offen.size) {
    const bereit = [...offen].flatMap((b): [Geplantes, number][] => {
      const k = nach(l, b), selberTag = k?.tag === b.tag ? k : null;
      if (selberTag && offen.has(selberTag)) return [];
      return [[b, selberTag ? selberTag.start : b.tag ? ABEND : plan.zeit[b.gang]]];
    });
    if (!bereit.length) break; // Kreis in den Vorprodukten; der Dienst lässt keinen durch
    // Anrichten zuerst, dann Empfindliches (muss frisch sein), dann der Rest nach spätestem Ende
    bereit.sort(([a, x], [b, y]) => +b.schluss - +a.schluss || +(a.haltbar > 0) - +(b.haltbar > 0) || y - x || a.haltbar - b.haltbar || b.dauer - a.dauer);
    const [b, bis] = bereit[0], heute = fertig.filter((x) => x.tag === b.tag), fest = plan.fest[b.id];
    let s = Math.floor((bis - b.dauer) / RASTER) * RASTER;
    if (fest != null && fest < s) s = fest;
    for (; ; s -= RASTER) {
      const hand = heute.some((x) => ueber(s, s + b.aktiv, x.start, x.start + x.aktiv)) || (!b.tag && plan.zeit.some((z) => ueber(s, s + b.aktiv, z, z + TISCH)));
      const ofen = b.geraet === 'ofen' && heute.some((x) => x.geraet === 'ofen' && x.temp !== b.temp && ueber(s + b.aktiv - 10, s + b.dauer, x.start + x.aktiv, x.ende + 5));
      if (!hand && !ofen) break;
    }
    b.start = s; b.ende = s + b.dauer; b.fest = fest != null;
    const k = nach(l, b);
    b.steht = k && k.tag === b.tag ? k.start - b.ende : b.schluss ? plan.zeit[b.gang] - b.ende : 0;
    b.zuLang = b.steht > b.haltbar * 60 + 15;
    fertig.push(b); offen.delete(b);
  }
  const tage = [...new Set([0, 1, ...l.map((b) => b.tag)])].sort((a, b) => b - a).map((t): Tag => {
    const x = fertig.filter((b) => b.tag === t).sort((a, b) => a.start - b.start || a.ende - b.ende);
    return { t, l: x, von: x[0]?.start ?? 0, bis: Math.max(0, ...x.map((b) => b.ende)), hand: x.reduce((s, b) => s + b.aktiv, 0) };
  });
  return { l, tage };
}
export const eingang = (b: Baustein, l: Geplantes[]): Eingang[] => [...b.vor.flatMap((v) => { const q = l.find((x) => x.id === v); return q ? [{ bild: q.bild, name: q.ergebnis, menge: '', von: q.id, kuehl: q.kalt }] : []; }), ...b.zutaten];

/** Beim Verschieben: neue feste Zeit, falls sie wirkt. Später als nötig geht nur, soweit der nächste Baustein es zulässt. */
export function setzeZeit(roh: Baustein[], plan: Plan, id: string, start: number): Plan {
  const fest = { ...plan.fest, [id]: Math.round(start / RASTER) * RASTER }, neu = { ...plan, fest };
  if ((plane(roh, neu).l.find((b) => b.id === id)?.start ?? 0) < fest[id]) delete fest[id];
  return neu;
}

// ---------- Zeitbild ----------
const ZEILE = 60, STREIFEN = 36;
export const titelTeil = (gang: Gang) => (gang.rezept ? titelTeile(gang.rezept.titel)[0] : gang.gang);

export function zeitbild(tag: Tag, l: Geplantes[], breite: number, mitZutaten: boolean, serviert: number[]) {
  const x = tag.l, schmal = breite < 640, kopf = schmal ? 62 : 118, ofen = x.filter((b) => b.geraet === 'ofen');
  const streifen = (b: Geplantes) => (mitZutaten ? eingang(b, l).filter((e) => !e.von || e.kuehl) : []);
  const textB = (t: string) => t.length * 8.3 + 22, streifenB = (t: Eingang[]) => t.reduce((s, e) => s + 43 + (e.menge ? e.menge.length * 8.6 + 6 : 0), 0);
  const von = Math.floor((Math.min(tag.von, ...ofen.map((b) => b.start + b.aktiv - VORLAUF)) - 5) / 30) * 30, bis = Math.ceil((tag.bis + 5) / 30) * 30, frei = breite - kopf - 24;
  // Maßstab so, dass auch der letzte Zutatenstreifen noch ganz zu sehen ist
  const breit = x.map((b) => [b.start - von, Math.max(streifenB(streifen(b)), textB(b.titel))]);
  const pm = Math.max(schmal ? 2.6 : 2.3, Math.min(frei / (bis - von), ...breit.map(([m, w]) => (m > 0 ? (frei - w) / m : Infinity)))), px = (m: number) => (m - von) * pm;
  const W = Math.max(px(bis), ...breit.map(([m, w]) => m * pm + w));
  let y = 46;
  const pos = new Map<string, { z: number; a: number; e: number; y: number; teile: Eingang[] }>(), spuren: { gang: number; y: number; h: number }[] = [];
  for (const gang of [...new Set(x.map((b) => b.gang))].sort((a, b) => a - b)) {
    const g = x.filter((b) => b.gang === gang), zeilen: number[] = [], hoch: number[] = [];
    for (const b of g) {
      const a = px(b.start), teile = streifen(b), e = Math.max(px(b.ende) + 24, a + textB(b.titel), a + streifenB(teile));
      const wunsch = b.vor.flatMap((v) => { const p = pos.get(v); return p ? [p.z] : []; });
      let z = b.schluss && g.length > 1 ? undefined : [...wunsch, ...zeilen.keys()].find((n) => zeilen[n] <= a);
      z ??= zeilen.length;
      zeilen[z] = e; hoch[z] = Math.max(hoch[z] || ZEILE, teile.length ? ZEILE + STREIFEN : 0);
      pos.set(b.id, { z, a, e: px(b.ende), y: 0, teile });
    }
    for (const b of g) { const q = pos.get(b.id)!; q.y = y + hoch.slice(0, q.z).reduce((s, n) => s + n, 0) + 38; }
    const h = hoch.reduce((s, n) => s + n, 0) + 10;
    spuren.push({ gang, y, h }); y += h;
  }
  const linien = x.flatMap((b) => {
    const k = nach(l, b), p = pos.get(b.id)!, q = k && k.tag === b.tag ? pos.get(k.id) : null;
    if (!k || !q) return [];
    const m = Math.max(16, Math.min(60, (q.a - p.e) / 2));
    return [{ von: b.id, zu: k.id, gang: b.gang, d: `M${p.e} ${p.y}C${p.e + m} ${p.y} ${q.a - m} ${q.y} ${q.a} ${q.y}` }];
  });
  const stunden: { m: number; x: number; text: string }[] = [];
  for (let m = Math.ceil(von / 30) * 30; m <= bis; m += 30) stunden.push({ m, x: px(m), text: m % 60 || px(m) > W - 40 ? '' : uhrzeit(m) });
  return {
    kopf, W, H: y, hoehe: y + 44 + (ofen.length ? 40 : 0), pm, px, von, bis, spuren, linien, stunden, pos,
    heiss: ofen.map((b) => {
      const a = b.start + b.aktiv, laeuft = ofen.some((o) => o !== b && o.start + o.aktiv < a && o.ende >= a - 20); // dann ist er schon warm
      return { x: px(a), w: b.warten * pm, vor: laeuft ? 0 : VORLAUF * pm, grad: ofen.some((o) => o !== b && o.temp === b.temp && o.start + o.aktiv < a && o.ende >= b.start) ? 0 : b.temp };
    }),
    tisch: tag.t ? [] : [...new Set(serviert)].filter((z) => z < bis).map((z) => ({ x: px(z), w: TISCH * pm })),
  };
}
