// Tags aus store/tagset.json: schöne Namen, Bilder und die acht Fächer, nach denen gesucht wird.
import tagset from '../../../../store/tagset.json' with { type: 'json' };

const NAME: Record<string, string> = {
  getraenk: 'Getränk', fruehstueck: 'Frühstück', brot_gebaeck: 'Brot & Gebäck', suppe_eintopf: 'Suppe & Eintopf', sauce_dip: 'Sauce & Dip', kuchen_torte: 'Kuchen & Torte', konserviertes: 'Eingemachtes',
  oesterreichisch: 'Österreichisch', franzoesisch: 'Französisch', britisch_irisch: 'Britisch & irisch', osteuropaeisch: 'Osteuropäisch', thailaendisch: 'Thailändisch', suedostasiatisch: 'Südostasiatisch', tuerkisch: 'Türkisch',
  levantinisch_arabisch: 'Levante & arabisch', us_amerikanisch: 'US-amerikanisch', mexikanisch_texmex: 'Mexikanisch & Tex-Mex', karibisch_suedamerikanisch: 'Karibik & Südamerika', balkan: 'Balkan',
  low_carb: 'Low Carb', keto: 'Keto', high_protein: 'Viel Eiweiß', daempfen: 'Dämpfen', airfryer: 'Airfryer', sous_vide: 'Sous-vide', slow_cooking: 'Slow Cooking', one_pot: 'One Pot',
  meal_prep: 'Vorkochen', party_buffet: 'Party & Buffet', comfort_food: 'Seelenfutter', bbq_picknick: 'BBQ & Picknick', resteverwertung: 'Reste verwerten',
  gefluegel: 'Geflügel', meeresfruechte: 'Meeresfrüchte', tofu_ersatz: 'Tofu & Co.', pasta_nudeln: 'Pasta & Nudeln', huelsenfruechte: 'Hülsenfrüchte', gemuese_fokus: 'Gemüse', milchprodukte_kaese: 'Käse & Milch',
  fruehling: 'Frühling', ganzjaehrig: 'Ganzjährig', level_anfaenger: 'Für Anfänger', level_fortgeschritten: 'Fortgeschritten', level_profi: 'Profi',
};
export const tagName = (t: string) => NAME[t] ?? t.charAt(0).toUpperCase() + t.slice(1).replace(/_/g, ' ');

/** Zutaten, an denen man eine Küche oder ein Gericht erkennt. */
export const TAG_BILD: Record<string, string> = {
  salat: 'salat', brot_gebaeck: 'brot', getraenk: 'saft', fruehstueck: 'ei', kuchen_torte: 'mehl', konserviertes: 'marmelade', snack: 'nachos', dessert: 'eis', suppe_eintopf: 'bruehe', sauce_dip: 'pesto', beilage: 'kartoffel', hauptgericht: 'steak', vorspeise: 'olive',
  deutsch: 'kartoffel', oesterreichisch: 'kuerbiskerne', schweizerisch: 'kaese', italienisch: 'basilikum', franzoesisch: 'wein', spanisch: 'safran', portugiesisch: 'sardelle', britisch_irisch: 'cheddar', skandinavisch: 'lachs', osteuropaeisch: 'rotebete', balkan: 'paprika', griechisch: 'feta',
  chinesisch: 'pakchoi', japanisch: 'nori', koreanisch: 'gochujang', thailaendisch: 'zitronengras', indisch: 'garam', suedostasiatisch: 'reispapier', tuerkisch: 'aubergine', levantinisch_arabisch: 'zatar', afrikanisch: 'berbere', us_amerikanisch: 'burgerbroetchen', mexikanisch_texmex: 'avocado', karibisch_suedamerikanisch: 'kochbanane',
  rind: 'steak', schwein: 'schwein', gefluegel: 'huhn', fisch: 'fisch', meeresfruechte: 'garnele', tofu_ersatz: 'tofu', pasta_nudeln: 'spaghetti', reis: 'reis', kartoffeln: 'kartoffel', huelsenfruechte: 'kidney', gemuese_fokus: 'gemuese', milchprodukte_kaese: 'kaese',
  fruehling: 'spargel', sommer: 'erdbeere', herbst: 'kuerbis', winter: 'rosenkohl',
};
export const FACH: { id: keyof typeof tagset; name: string; icon: string; tags: string[] }[] = ([
  ['gericht_typ', 'Gericht', 'suppe'], ['hauptzutat', 'Zutat', 'karotte'], ['kueche', 'Küche', 'gewuerz'], ['ernaehrung', 'Ernährung', 'blatt'],
  ['aufwand_zeit', 'Aufwand', 'uhr'], ['zubereitungsart', 'Zubereitung', 'herd'], ['anlass', 'Anlass', 'leute'], ['saison', 'Saison', 'winter'],
] as const).map(([id, name, icon]) => ({ id, name, icon, tags: tagset[id] }));
export const FACH_VON: Record<string, string> = Object.fromEntries(FACH.flatMap((f) => f.tags.map((t) => [t, f.id])));
