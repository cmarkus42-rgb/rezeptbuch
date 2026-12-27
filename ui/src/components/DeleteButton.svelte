<script lang="ts">
  import { onMount } from 'svelte';
  import { inPapierkorb } from '../lib/bilderbuch/fassungen';
  import { pb } from '../lib/pocketbase';

  export let rezeptId: string;
  let angemeldet = false, laeuft = false, fehler = '';
  onMount(() => { angemeldet = pb.authStore.isValid; return pb.authStore.onChange(() => (angemeldet = pb.authStore.isValid)); });
  async function weg() {
    laeuft = true; fehler = '';
    try { await inPapierkorb(rezeptId); location.href = '/papierkorb'; } catch { fehler = 'Das Rezept ist noch da. Bitte noch einmal versuchen.'; laeuft = false; }
  }
</script>

{#if angemeldet}<button type="button" class="text-kn" disabled={laeuft} on:click={weg}>In den Papierkorb</button>{/if}
{#if fehler}<p class="n-fehler" role="alert">{fehler}</p>{/if}
