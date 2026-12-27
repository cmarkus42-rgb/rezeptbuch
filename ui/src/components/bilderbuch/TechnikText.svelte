<script lang="ts">
  // Ein Stück Text, in dem Techniken antippbar sind.
  import { markiere } from '../../lib/bilderbuch/schule';
  import { offeneTechnik, technikFinder } from '../../lib/bilderbuch/techniken';
  export let text: string;
  $: stuecke = markiere(text, $technikFinder);
</script>

{#each stuecke as s}{#if s.thema}<button type="button" class="technik-wort" aria-haspopup="dialog" title="Technik erklären" on:click={() => offeneTechnik.set(s.thema ?? null)}>{s.text}</button>{:else}{s.text}{/if}{/each}
