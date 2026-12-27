<script lang="ts">
  import { ICON } from '../../lib/bilderbuch/symbole.js';
  import { schrittBild, type Schritt } from '../../lib/bilderbuch/rezept';
  import { stelleUhr } from '../../lib/bilderbuch/zustand';
  export let schritt: Schritt;
  export let nr: number; // ab 0
  export let rezeptId: string;
  export let titel: string;
  const fest = (t: string) => t.replace(/ /g, '\u00a0');
  const lose = (t: string) => t.replace(/(\d) (?=(?:kg|g|ml|cl|l|cm|mm|EL|TL|Prisen?|Zweigen?|Zehen?|Scheiben?|Stück)(?![a-zäöüß]))/g, '$1\u00a0');
</script>

{#each schritt.teile as t, k}{#if t.art === 'uhr'}<button type="button" class="zeit" aria-label="Uhr stellen: {t.text}" on:click={() => stelleUhr(`${rezeptId}:${nr}:${k}`, `${titel}, Schritt ${nr + 1}`, schrittBild(schritt), t.sekunden)}><svg class="ic" viewBox="0 0 24 24" aria-hidden="true"><path d={ICON.uhr} /></svg>{fest(t.text)}</button>{:else if t.art === 'grad'}<b class="grad">{fest(t.text)}</b>{:else if t.art === 'menge'}<b class="umgerechnet">{fest(t.text)}</b>{:else}{lose(t.text)}{/if}{/each}
