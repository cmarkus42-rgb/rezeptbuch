// Techniken der Kochschule aus der Datenbank. Lesen darf sie jeder, der auch die Rezepte lesen darf.
import { derived, writable } from 'svelte/store';
import { pb } from '../pocketbase';
import { finder, type Technik } from './schule';

export const techniken = writable<Technik[]>([]);
export const technikFinder = derived(techniken, finder);
/** Die Technik, deren Erklärung gerade offen ist; das Fenster dazu liegt im Layout. */
export const offeneTechnik = writable<string | null>(null);

let laedt: Promise<void> | null = null;
export function ladeTechniken(): Promise<void> {
  return (laedt ??= pb.collection('recherchen').getFullList<{ thema: string; ergebnis: Omit<Technik, 'thema'> }>({
    filter: "art = 'technik'", sort: 'thema', requestKey: null,
    fields: ['thema', ...['name', 'gruppe', 'bild', 'kurz', 'formen'].map((f) => `ergebnis.${f}`)].join(','),
  }).then((l) => techniken.set(l.map((r) => ({ ...r.ergebnis, thema: r.thema }))), (e) => { laedt = null; throw e; }));
}
