// Konten: Benutzername und Passwort, angelegt über einen Einladungslink. Mailadressen gibt es nur noch bei alten Konten.
import { pb } from '../pocketbase';

/** „Anna“ und „anna“ sind dasselbe Konto. */
export const alsBenutzername = (t: string) => t.trim().toLowerCase();
export const NAME_REGEL = /^[a-z0-9äöüß][a-z0-9äöüß._-]{1,29}$/;
export const NAME_HINWEIS = '2 bis 30 Zeichen: Buchstaben, Ziffern, Punkt und Strich, keine Leerzeichen.';

export const melde = (wer: string, passwort: string) => pb.collection('users').authWithPassword(alsBenutzername(wer), passwort);

export interface Einladung { id: string; name: string; ablauf: string; expand?: { users_via_einladung?: { name: string; benutzername: string }[] } }
const TAGE = 7;
export const ladeEin = () => pb.collection('einladungen').create<Einladung>({ von: pb.authStore.model!.id, name: pb.authStore.model!.name || pb.authStore.model!.benutzername || '', ablauf: new Date(Date.now() + TAGE * 864e5).toISOString() });
export const einladungen = () => pb.collection('einladungen').getFullList<Einladung>({ sort: '-created', expand: 'users_via_einladung', requestKey: null });
export const ladeAus = (id: string) => pb.collection('einladungen').delete(id);
export const linkZu = (id: string) => `${location.origin}/einladung#${id}`;

/** Welche Felder die Datenbank abgelehnt hat, etwa { benutzername: 'validation_not_unique' }. */
export const abgelehnt = (e: unknown): Record<string, string> => Object.fromEntries(Object.entries((e as { response?: { data?: Record<string, { code: string }> } }).response?.data ?? {}).map(([k, v]) => [k, v.code]));
