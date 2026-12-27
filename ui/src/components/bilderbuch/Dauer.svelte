<script lang="ts">
  /** Uhr mit gefülltem Sektor, ein Viertel je Stufe (1 kurz bis 4 sehr lang). */
  export let stufe: number;
  $: w = (stufe / 4) * 2 * Math.PI;
</script>

<svg class="ic" viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="9" />{#if stufe >= 4}<circle class="voll" cx="12" cy="12" r="6" />{:else}<path class="voll" d="M12 12V6A6 6 0 {stufe > 2 ? 1 : 0} 1 {(12 + 6 * Math.sin(w)).toFixed(1)} {(12 - 6 * Math.cos(w)).toFixed(1)}Z" />{/if}</svg>
