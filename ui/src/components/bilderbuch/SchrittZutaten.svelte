<script lang="ts">
  import { menge, svg, type Schritt } from '../../lib/bilderbuch/rezept';
  import { ICON } from '../../lib/bilderbuch/symbole.js';
  export let schritt: Schritt;
  export let faktor = 1;
  let klasse = '';
  export { klasse as class };
</script>

<ul class={klasse}>
  {#each schritt.zutaten as z (z.nr)}
    <li class:vorprodukt={z.vor}>{#if z.vor}<span class="inb">{@html svg(z.bild)}{#if z.kuehl}<svg class="ic kuehlmarke" viewBox="0 0 24 24" aria-hidden="true"><path d={ICON.kuehl} /></svg>{/if}</span>{:else}{@html svg(z.bild)}{/if}<span>{#if z.menge}<b>{z.rest ? 'übrige ' : ''}{menge(z.menge, z.einheit, faktor)}</b> {/if}{z.name}</span></li>
  {/each}
</ul>
