// Was sich ein Gerät merkt: Portionen, abgehakte Zutaten, Kochstand, laufende Uhren.
import { writable, type Writable } from 'svelte/store';

export interface Uhr {
  id: string; // Rezept, Schritt und Stelle: dieselbe Zeit lässt sich nicht doppelt stellen
  name: string;
  bild: string;
  ganz: number; // Sekunden
  ende: number | null; // Zeitpunkt in ms, läuft also über Seitenwechsel und Ruhezustand richtig weiter
  rest: number; // Sekunden, gilt nur angehalten
}

function gemerkt<T>(name: string, start: T): Writable<T> & { lade: () => void } {
  const schluessel = `rezeptbuch-${name}`, s = writable<T>(start);
  let geladen = false;
  const lies = () => { try { const t = localStorage.getItem(schluessel); if (t) s.set(JSON.parse(t)); } catch { /* kein Speicher */ } };
  return {
    ...s,
    /** Erst nach dem Einhängen aufrufen, sonst passt die Seite nicht zu dem, was der Server geschickt hat. */
    lade() {
      if (geladen) return;
      geladen = true;
      lies();
      addEventListener('storage', (e) => { if (e.key === schluessel) lies(); });
      s.subscribe((w) => { try { const t = JSON.stringify(w); if (t !== localStorage.getItem(schluessel)) localStorage.setItem(schluessel, t); } catch { /* kein Speicher */ } });
    },
  };
}

export const portionen = gemerkt<Record<string, number>>('portionen', {});
export const abgehakt = gemerkt<Record<string, boolean>>('abgehakt', {});
export const kochstand = gemerkt<Record<string, number>>('kochstand', {});
export const uhren = gemerkt<Uhr[]>('uhren', []);
export const namenZeigen = gemerkt<boolean>('namen', false);
export const offeneUhr = writable<string | null>(null);
export const kochtGerade = writable(false); // Kochen nach Ablaufplan: Uhren rücken zwischen die Pfeile

export const restVon = (u: Uhr, jetzt = Date.now()) => (u.ende === null ? u.rest : Math.max(0, (u.ende - jetzt) / 1000));

let ton: AudioContext | null = null;
/** Browser lassen Ton erst nach einer Berührung zu; bei jeder Berührung aufrufen kostet nichts. */
export function weckeTon() {
  try { ton ??= new AudioContext(); if (ton.state === 'suspended') void ton.resume(); } catch { /* ohne Ton */ }
}
export function piep() {
  if (!ton || ton.state !== 'running') return;
  for (const d of [0, 0.22, 0.44]) {
    const o = ton.createOscillator(), g = ton.createGain(), t = ton.currentTime + d;
    o.frequency.value = 880;
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.3, t + 0.02); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.18);
    o.connect(g).connect(ton.destination); o.start(t); o.stop(t + 0.2);
  }
}
export function stelleUhr(id: string, name: string, bild: string, sekunden: number) {
  weckeTon();
  uhren.update((l) => {
    if (l.some((u) => u.id === id)) { offeneUhr.set(id); return l; }
    return [...l, { id, name, bild, ganz: sekunden, ende: Date.now() + sekunden * 1000, rest: sekunden }];
  });
}
export const uhrWeg = (id: string) => { uhren.update((l) => l.filter((u) => u.id !== id)); offeneUhr.set(null); };
export const uhrHalt = (id: string) => uhren.update((l) => l.map((u) => {
  if (u.id !== id) return u;
  const rest = restVon(u); return u.ende === null ? { ...u, ende: Date.now() + rest * 1000 } : { ...u, ende: null, rest };
}));
export const uhrPlus = (id: string, s: number) => uhren.update((l) => l.map((u) => {
  if (u.id !== id) return u;
  const rest = restVon(u), neu = rest + s;
  return { ...u, ganz: rest <= 0 ? s : u.ganz + s, rest: neu, ende: u.ende === null ? null : Date.now() + neu * 1000 };
}));
