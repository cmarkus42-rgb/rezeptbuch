// Prüft Eingaben gegen das JSON-Schema, das die KI auch sieht. Kann genau, was die Werkzeuge brauchen.
export interface Schema {
  type: string | string[]; description?: string; enum?: string[]; pattern?: string; maxLength?: number; minimum?: number; maximum?: number;
  properties?: Record<string, Schema>; required?: string[]; additionalProperties?: false; items?: Schema; minItems?: number; maxItems?: number;
}
const art = (w: unknown) => (w === null ? 'null' : Array.isArray(w) ? 'array' : typeof w === 'number' && Number.isInteger(w) ? 'integer' : typeof w);

/** Erster Mangel als Satz oder null. */
export function mangel(s: Schema, w: unknown, wo = 'Eingabe'): string | null {
  const a = art(w), arten = [s.type].flat();
  if (!arten.includes(a) && !(a === 'integer' && arten.includes('number'))) return `${wo}: erwartet ${arten.join(' oder ')}, bekommen ${a}`;
  if (typeof w === 'string') {
    if (s.enum && !s.enum.includes(w)) return `${wo}: „${w.slice(0, 60)}“ gibt es nicht`;
    if (s.maxLength && w.length > s.maxLength) return `${wo}: höchstens ${s.maxLength} Zeichen`;
    if (s.pattern && !new RegExp(s.pattern, 'u').test(w)) return `${wo}: falsche Form`;
  }
  if (typeof w === 'number' && ((s.minimum !== undefined && w < s.minimum) || (s.maximum !== undefined && w > s.maximum))) return `${wo}: erlaubt sind ${s.minimum} bis ${s.maximum}`;
  if (Array.isArray(w)) {
    if (w.length < (s.minItems ?? 0) || w.length > (s.maxItems ?? Infinity)) return `${wo}: erlaubt sind ${s.minItems ?? 0} bis ${s.maxItems} Einträge`;
    for (const [i, x] of w.entries()) { const m = s.items && mangel(s.items, x, `${wo}[${i}]`); if (m) return m; }
  } else if (a === 'object') {
    const o = w as Record<string, unknown>, felder = s.properties ?? {};
    for (const k of s.required ?? []) if (!Object.hasOwn(o, k)) return `${wo}: „${k}“ fehlt`;
    for (const [k, x] of Object.entries(o)) {
      if (!Object.hasOwn(felder, k)) return `${wo}: „${k.slice(0, 40)}“ ist unbekannt`;
      const m = mangel(felder[k], x, wo === 'Eingabe' ? k : `${wo}.${k}`); if (m) return m;
    }
  }
  return null;
}
