/** Nur schlichte Pfade dieser Seite, sonst leer. Browser lesen auch „/\\fremd.example“ als fremde Adresse, darum eine enge Liste erlaubter Zeichen. */
export const eigenerPfad = (t: string | null): string => (t && t.length <= 300 && /^\/(?:[A-Za-z0-9_-]+(?:\/[A-Za-z0-9_-]+)*)?$/.test(t) ? t : '');
