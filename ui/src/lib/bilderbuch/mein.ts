// Was einem Nutzer allein gehört: Einkaufszettel und Wochenplan. Der Zettel geht auch ohne Empfang.
import { get, writable } from 'svelte/store';
import { pb } from '../pocketbase';
import type { Recipe } from '../pocketbase';
import { ausText, mal, type Posten } from './einkauf';

type NeuerPosten = Pick<Posten, 'zutat' | 'menge' | 'einheit'>;
export interface Geplant { id: string; tag: string; rezept: string; personen: number; expand?: { rezept?: Recipe } }

export const posten = writable<Posten[]>([]);
export const ohneNetz = writable(false);

const ich = () => (pb.authStore.isValid ? (pb.authStore.model?.id ?? '') : '');
const FELDER = 'id,zutat,menge,einheit,quelle,herkunft,erledigt';
const merke = (name: string, wert: unknown) => { try { localStorage.setItem(`rezeptbuch-${name}-${ich()}`, JSON.stringify(wert)); } catch { /* kein Speicher */ } };
const gemerkt = <T>(name: string, sonst: T): T => { try { return JSON.parse(localStorage.getItem(`rezeptbuch-${name}-${ich()}`) ?? '') as T; } catch { return sonst; } };

let sendet: Promise<void> | null = null;
/** Trägt Abgehaktes nach, das ohne Empfang nur hier steht. */
async function sende() {
  const offen = gemerkt<Record<string, boolean>>('haken', {});
  await Promise.all(Object.entries(offen).map(async ([id, erledigt]) => {
    try { await pb.collection('einkauf').update(id, { erledigt }, { requestKey: null }); } catch (e) { if ((e as { status?: number }).status !== 404) throw e; }
    const jetzt = gemerkt<Record<string, boolean>>('haken', {});
    if (jetzt[id] === erledigt) { delete jetzt[id]; merke('haken', jetzt); }
  }));
}
const nachtragen = () => (sendet ??= sende().finally(() => { sendet = null; }));

export async function ladeEinkauf() {
  if (!ich()) { posten.set([]); return; }
  if (!get(posten).length) posten.set(gemerkt<Posten[]>('einkauf', []));
  try {
    await uebernimmAlten();
    await nachtragen();
    const neu = await pb.collection('einkauf').getFullList<Posten>({ fields: FELDER, sort: 'created', requestKey: null });
    const offen = gemerkt<Record<string, boolean>>('haken', {}); // währenddessen abgehakt
    posten.set(neu.map((p) => (p.id in offen ? { ...p, erledigt: offen[p.id] } : p)));
    ohneNetz.set(false); merke('einkauf', get(posten));
  } catch { ohneNetz.set(true); }
}

/** Der frühere Zettel lag nur im Browser; er wandert einmalig ins Konto. */
async function uebernimmAlten() {
  let alt: { text: string; erledigt: boolean; quellTitel: string }[] = [];
  try { alt = JSON.parse(localStorage.getItem('kenos-einkaufsliste') ?? '[]'); } catch { return; }
  if (!Array.isArray(alt) || !alt.length) return;
  const rest = (await Promise.all(alt.map((a) => pb.collection('einkauf').create({ nutzer: ich(), ...(/[,;]/.test(a.text) ? { zutat: a.text } : ausText(a.text)[0]), herkunft: a.quellTitel, erledigt: a.erledigt }, { requestKey: null }).then(() => null, () => a)))).filter(Boolean);
  if (rest.length) localStorage.setItem('kenos-einkaufsliste', JSON.stringify(rest)); else localStorage.removeItem('kenos-einkaufsliste');
}

export function hake(ids: string[], erledigt: boolean) {
  posten.update((l) => l.map((p) => (ids.includes(p.id) ? { ...p, erledigt } : p)));
  merke('einkauf', get(posten));
  merke('haken', { ...gemerkt<Record<string, boolean>>('haken', {}), ...Object.fromEntries(ids.map((id) => [id, erledigt])) });
  nachtragen().then(() => ohneNetz.set(false), () => ohneNetz.set(true));
}

export async function aufZettel(neue: NeuerPosten[], quelle = '', herkunft = '') {
  const fertig = await Promise.all(neue.map((p) => pb.collection('einkauf').create<Posten>({ nutzer: ich(), ...p, quelle, herkunft }, { fields: FELDER, requestKey: null })));
  posten.update((l) => [...l, ...fertig]);
  merke('einkauf', get(posten));
}
/** Andere Personenzahl: Mengen auf dem Zettel anpassen, Abgehaktes bleibt abgehakt. */
export async function skaliere(quelle: string, faktor: number) {
  const neu = new Map(get(posten).filter((p) => p.quelle === quelle).map((p) => [p.id, mal(p.menge, faktor)]));
  await Promise.all([...neu].map(([id, menge]) => pb.collection('einkauf').update(id, { menge }, { requestKey: null })));
  posten.update((l) => l.map((p) => (neu.has(p.id) ? { ...p, menge: neu.get(p.id)! } : p)));
  merke('einkauf', get(posten));
}
export async function vomZettel(welche: (p: Posten) => boolean) {
  const weg = get(posten).filter(welche);
  await Promise.all(weg.map((p) => pb.collection('einkauf').delete(p.id, { requestKey: null }).catch((e) => { if (e.status !== 404) throw e; })));
  posten.update((l) => l.filter((p) => !weg.includes(p)));
  merke('einkauf', get(posten));
}

// ---------- Woche ----------
export const tagText = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
export const plus = (d: Date, tage: number) => new Date(d.getFullYear(), d.getMonth(), d.getDate() + tage);
export const montag = (d: Date) => plus(d, -((d.getDay() + 6) % 7));

export const ladePlan = (von: string, bis: string) => pb.collection('plan').getFullList<Geplant>({ filter: pb.filter('tag >= {:von} && tag <= {:bis}', { von, bis }), sort: 'tag,created', expand: 'rezept', requestKey: null });
export const plane = (tag: string, rezept: string, personen: number) => pb.collection('plan').create<Geplant>({ nutzer: ich(), tag, rezept, personen }, { expand: 'rezept', requestKey: null });
export const planWeg = (id: string) => pb.collection('plan').delete(id, { requestKey: null });

/** Beim Abmelden: Auf einem gemeinsamen Tablet soll nichts Privates liegen bleiben. */
export function vergissPrivates() {
  posten.set([]);
  try { for (const k of Object.keys(localStorage)) if (/^rezeptbuch-(einkauf|haken|notiz)-/.test(k)) localStorage.removeItem(k); } catch { /* kein Speicher */ }
}
