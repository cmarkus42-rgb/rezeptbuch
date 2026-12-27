// Vorlesen. Heute spricht der Browser; eine eigene Stimme bekommt später genau dieselben Sätze.
import { saetze } from './sprich.ts';

let lauf = 0;
export function still() { lauf++; if ('speechSynthesis' in globalThis) speechSynthesis.cancel(); }
/** Liest Satz für Satz; ende kommt genau einmal, auch bei Fehlern, aber nicht nach still(). */
export function liesVor(text: string, ende: () => void) {
  still();
  const meiner = lauf, liste = saetze(text);
  const weiter = () => {
    if (meiner !== lauf) return;
    const satz = liste.shift();
    if (!satz || !('speechSynthesis' in globalThis)) { ende(); return; }
    const u = new SpeechSynthesisUtterance(satz);
    u.lang = 'de-DE'; u.rate = 0.95; u.onend = weiter;
    u.onerror = () => { if (meiner === lauf) { lauf++; ende(); } };
    speechSynthesis.speak(u);
  };
  weiter();
}
