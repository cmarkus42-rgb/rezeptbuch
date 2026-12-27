// Auswerten einer Suche: Volltext, Tags und Trefferzahlen. Ohne Datenbank, daher einzeln testbar.
import { FACH, FACH_VON } from './tags.ts';

export interface Karte { id: string; haupt: string; unter: string; dauer: number; kalorien: number; fleischlos: boolean; bilder: string[]; kapitel?: string; lehre?: string }
export interface Anfrage { q: string; tags: string[]; seite: number; alles?: boolean }
/** `alle` zählt ohne die Grundrezepte, `schule` nur sie. */
export interface Ergebnis { karten: Karte[]; gesamt: number; alle: number; schule: number; seiten: number; zahlen: Record<string, number>; anfrage: Anfrage; fehler?: boolean }
export interface Eintrag { karte: Karte; tags: Set<string>; text: string }

export const JE_SEITE = 24;
export const glatt = (s: string) => s.toLowerCase().replace(/ß/g, 'ss').normalize('NFD').replace(/[\u0300-\u036f]/g, '');
/** Alle Wörter der Suche müssen vorkommen; `text` ist schon geglättet. */
export const worteVon = (q: string) => glatt(q).split(/\s+/).filter(Boolean);
export const trifft = (worte: string[], text: string) => worte.every((w) => text.includes(w));

export function lies(p: URLSearchParams): Anfrage {
  return {
    q: (p.get('q') ?? '').trim().slice(0, 100),
    tags: [...new Set(p.getAll('tag'))].filter((t) => t in FACH_VON),
    seite: Math.max(1, Math.floor(Number(p.get('seite'))) || 1),
    ...(p.has('alles') && { alles: true }),
  };
}

/** Im selben Fach erweitert ein zweiter Tag die Auswahl (japanisch oder koreanisch), über Fächer hinweg engt er ein.
    Bei der Ernährung müssen alle zutreffen: vegan und glutenfrei. */
const passt = (e: Eintrag, tags: string[], fach: string) => (fach === 'ernaehrung' ? tags.every((t) => e.tags.has(t)) : tags.some((t) => e.tags.has(t)));

export function werteAus(alle: Eintrag[], anfrage: Anfrage): Ergebnis {
  const worte = worteVon(anfrage.q);
  const gewaehlt = FACH.map((f) => ({ id: f.id as string, tags: anfrage.tags.filter((t) => FACH_VON[t] === f.id) })).filter((f) => f.tags.length);
  const treffer: Eintrag[] = [], zahlen: Record<string, number> = {};
  // Grundrezepte haben ihren eigenen Bereich. Wer nach Worten sucht, findet sie trotzdem.
  const ohneSchule = !worte.length && !anfrage.alles, schule = alle.filter((e) => e.karte.kapitel).length;
  for (const e of alle) {
    if (ohneSchule && e.karte.kapitel) continue;
    if (!trifft(worte, e.text)) continue;
    const verfehlt = gewaehlt.filter((f) => !passt(e, f.tags, f.id));
    if (!verfehlt.length) treffer.push(e);
    if (verfehlt.length > 1) continue;
    // Die Zahl am Tag sagt, wie viele Rezepte er zeigt. Im eigenen Fach zählt dessen Auswahl daher nicht mit.
    for (const t of e.tags) {
      const fach = FACH_VON[t];
      if (!verfehlt.length || (verfehlt[0].id === fach && fach !== 'ernaehrung')) zahlen[t] = (zahlen[t] ?? 0) + 1;
    }
  }
  const seiten = Math.max(1, Math.ceil(treffer.length / JE_SEITE)), seite = Math.min(anfrage.seite, seiten);
  return { karten: treffer.slice((seite - 1) * JE_SEITE, seite * JE_SEITE).map((e) => e.karte), gesamt: treffer.length, alle: alle.length - schule, schule, seiten, zahlen, anfrage: { ...anfrage, seite } };
}
