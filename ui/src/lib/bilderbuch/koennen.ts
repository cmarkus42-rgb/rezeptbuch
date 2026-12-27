// Was der Betreiber eingerichtet hat: Angeboten wird nur, was es gibt. Bis die Antwort da ist und bei Störungen gilt: alles.
import { readable } from 'svelte/store';
import { DIENST } from '../pocketbase';

export interface Koennen { ki: boolean; diktat: boolean }
let gefragt: Promise<Koennen> | null = null;
const ALLES: Koennen = { ki: true, diktat: true };
export const koennen = readable<Koennen>(ALLES, (setze) => {
  if (import.meta.env.SSR) return;
  void (gefragt ??= fetch(`${DIENST}/api/koennen`).then((r) => (r.ok ? r.json() : ALLES)).catch(() => ALLES)).then(setze);
});
