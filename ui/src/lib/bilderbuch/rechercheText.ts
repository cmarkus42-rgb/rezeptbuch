// Der Teil der Warenkunde ohne Netz: Schlüssel, Überschriften und die Fragen für KI und Google.
export type Art = 'gericht' | 'zutat' | 'technik';

export const TEILE: [string, string][] = [['wissen', 'Gut zu wissen'], ['einkauf', 'Einkaufen und lagern'], ['zubereitung', 'Zubereiten'], ['tipp', 'Tipps']];

/** Schlüssel einer Zutat; gleich gebaut wie norm() in ext/app/routers/recherche.py. */
export const thema = (name: string) => [...name.replace(/[\\"'„“”‚‘’`]/g, '').replace(/\s+/g, ' ').trim().toLowerCase()].slice(0, 80).join('').trim();

/** Name der Ware: „Knoblauchzehe“ ist Knoblauch; Wasser braucht keine Warenkunde. */
export const ware = (name: string) => { const w = name.replace(/(?<=\p{L}{3})zehen?$/u, '').trim(); return /^(?:\S+es |\S+ )?(?:wasser|eiswasser|eiswürfel|eis)$/i.test(w) ? '' : w; };

/** Eine Frage in einem Satz als Google-Suche; der lange Auftrag wäre dort zu viel. */
export const google = (art: Art, name: string) => 'https://www.google.com/search?q=' + encodeURIComponent(art === 'zutat'
  ? `${name} in der Küche: Worauf kommt es bei Sorte, Einkauf, Lagerung und Zubereitung an, und welche Fehler sind typisch?`
  : `${name}: Welche Zutaten, Handgriffe und Temperaturen machen den Unterschied, und was geht oft schief?`);

/** Fertiger Prompt für eine KI, etwa über das Teilen-Menü des Handys. */
export function auftrag(art: Art, name: string, zutaten: string[] = []): string {
  if (art === 'zutat') return `Recherchiere im Netz zur Zutat „${name}“ und antworte auf Deutsch mit europäischen Maßen. Ich koche viel und gern, Grundlagen kenne ich.

1. Herkunft, Sorten und Qualitätsstufen: Was unterscheidet sie im Geschmack und in der Verwendung?
2. Einkauf und Lagerung: Woran erkenne ich gute Ware, wie lange und wie hält sie sich?
3. Typische Zubereitungsformen, auch in den Küchen, aus denen sie stammt, mit Zeiten und Temperaturen.
4. Kniffe, gute Kombinationen, sinnvoller Ersatz und typische Fehler.

Nenne zu jeder Aussage die Quelle mit Link. Wo sich Quellen widersprechen, sag es. Was du nicht belegen kannst, kennzeichne als eigene Einschätzung.`;
  return `Recherchiere im Netz zum Gericht „${name}“ und antworte auf Deutsch mit europäischen Maßen. Ich koche viel und gern und will es deutlich besser machen als nach dem Standardrezept.
${zutaten.length ? `\nMein Rezept verwendet: ${zutaten.join(', ')}.\n` : ''}
1. Zutaten: Welche Sorte, welches Stück, welche Qualität macht den Unterschied, und warum? Was wird oft falsch ersetzt?
2. Zubereitung: Welche Handgriffe, Zeiten und Temperaturen entscheiden? Erkläre kurz den Grund.
3. Typische Fehler und woran ich sie früh erkenne.
4. Wie machen es gute Köche aus der Region, aus der es stammt? Nenne auch Quellen in der Originalsprache.

Nenne zu jeder Aussage die Quelle mit Link. Wo sich Quellen widersprechen, sag es. Was du nicht belegen kannst, kennzeichne als eigene Einschätzung.`;
}
