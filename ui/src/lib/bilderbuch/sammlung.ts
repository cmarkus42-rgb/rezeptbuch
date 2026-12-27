// Hält die Sammlung auf dem Server im Speicher, damit Suche und Tag-Zahlen auch bei tausenden Rezepten sofort da sind.
import { pb } from '../pocketbase';
import type { Recipe } from '../pocketbase';
import { glatt, lies, werteAus, type Eintrag, type Karte, type Ergebnis } from './auswahl';
import { naehrwerte, rundeKcal } from './naehrwerte';
import { darsteller, dauer, titelTeile, type Bilder } from './rezept';
import { FACH_VON, tagName } from './tags';

let eintraege: Eintrag[] = [], stand = '', laedt: Promise<void> | null = null;

/** Anzahl und jüngste Änderung: Solange sich beides nicht ändert, gilt der Bestand im Speicher. */
async function jetzigerStand(): Promise<string> {
  const teile = await Promise.all(['recipes', 'symbole'].map(async (c) => {
    try {
      const r = await pb.collection(c).getList(1, 1, { sort: '-updated', fields: 'id,updated', requestKey: null });
      return `${r.totalItems}/${r.items[0]?.updated ?? ''}`;
    } catch {
      if (c === 'recipes') throw new Error('Sammlung nicht erreichbar');
      return '';
    }
  }));
  return teile.join('|');
}
async function lade(neu: string) {
  const alles = { batch: 500, requestKey: null };
  const [rezepte, symbole] = await Promise.all([
    pb.collection('recipes').getFullList<Recipe>({ ...alles, fields: 'id,titel,zutaten,schritte,portionen,tags,kalorien,created,kapitel,lehre.kurz' }),
    pb.collection('symbole').getFullList<{ zutat: string; bild: string }>({ ...alles, fields: 'zutat,bild' }).catch(() => []),
  ]);
  const bilder: Bilder = Object.fromEntries(symbole.map((s) => [s.zutat, s.bild || null]));
  eintraege = rezepte
    .sort((a, b) => (b.created || '').localeCompare(a.created || '') || a.titel.localeCompare(b.titel, 'de'))
    .map((r) => {
      const tags = new Set((Array.isArray(r.tags) ? r.tags : []).filter((t) => t in FACH_VON));
      if (tags.has('vegan')) tags.add('vegetarisch');
      const [haupt, unter] = titelTeile(r.titel);
      return {
        karte: { id: r.id, haupt, unter, dauer: dauer([...tags]), kalorien: r.kalorien || rundeKcal(naehrwerte(r, bilder)?.je.kcal ?? 0), fleischlos: tags.has('vegetarisch'), bilder: darsteller(r, bilder), ...(r.kapitel && { kapitel: r.kapitel, lehre: r.lehre?.kurz ?? '' }) },
        tags,
        text: glatt([r.titel, ...(r.zutaten ?? []).map((z) => z.zutat), ...[...tags].map(tagName)].join(' ')),
      };
    });
  stand = neu;
}
async function aktuell() {
  const neu = await jetzigerStand();
  if (neu !== stand) await (laedt ??= lade(neu).finally(() => { laedt = null; }));
}

export async function suche(p: URLSearchParams): Promise<Ergebnis> {
  const anfrage = lies(p);
  try {
    await aktuell();
  } catch {
    if (!eintraege.length) return { ...werteAus([], anfrage), fehler: true };
  }
  return werteAus(eintraege, anfrage);
}

/** Alle Grundrezepte der Kochschule nach Namen, mit dem Text für die Suche; null, wenn die Sammlung nicht erreichbar ist. */
export async function grundrezepte(): Promise<(Karte & { text: string })[] | null> {
  try { await aktuell(); } catch { if (!eintraege.length) return null; }
  return eintraege.filter((e) => e.karte.kapitel).map((e) => ({ ...e.karte, text: e.text + ' ' + glatt(e.karte.lehre ?? '') })).sort((a, b) => a.haupt.localeCompare(b.haupt, 'de'));
}
