<script lang="ts">
  import { onMount } from 'svelte';
  import { ausPapierkorb, endgueltigWeg, imPapierkorb, wann } from '../../lib/bilderbuch/fassungen';
  import { pb } from '../../lib/pocketbase';
  import LoginButton from '../LoginButton.svelte';
  import Kopf from './Kopf.svelte';

  let bereit = false, angemeldet = false, liste: Awaited<ReturnType<typeof imPapierkorb>> = [], sicher = '', arbeitet = false, fehler = '', hinweis: { id: string; titel: string } | null = null;
  async function lade() {
    angemeldet = pb.authStore.isValid;
    if (angemeldet) try { liste = await imPapierkorb(); } catch { fehler = 'Der Papierkorb lässt sich gerade nicht laden.'; }
    bereit = true;
  }
  onMount(() => { void lade(); return pb.authStore.onChange(() => void lade()); });
  async function tue(was: () => Promise<unknown>) {
    arbeitet = true; fehler = ''; hinweis = null;
    try { await was(); await lade(); } catch { fehler = 'Das hat nicht geklappt. Bitte noch einmal versuchen.'; }
    sicher = ''; arbeitet = false;
  }
  const hole = async (r: { id: string; titel: string }) => { await tue(() => ausPapierkorb(r.id)); if (!fehler) hinweis = r; };
</script>

<div class="e-seite i-seite">
  <Kopf titel="Papierkorb" />
  {#if !bereit}<p class="leer">Einen Moment …</p>
  {:else if !angemeldet}<div class="leer"><p>Melde dich an, um den Papierkorb zu sehen.</p><LoginButton /></div>
  {:else}
    {#if fehler}<p class="n-fehler" role="alert">{fehler}</p>{/if}
    {#if hinweis}<p class="e-hinweis" role="status">Wieder im Buch: <a href="/rezept/{hinweis.id}">{hinweis.titel}</a></p>{/if}
    {#if !liste.length}<p class="leer">Der Papierkorb ist leer.</p>
    {:else}<p class="an-klein">Hier bleibt alles liegen, bis es jemand endgültig löscht.</p>{/if}
    <ul class="pk-korb">
      {#each liste as r (r.id)}
        <li>
          <div><b>{r.titel}</b><small>Gelöscht am {wann(r.geloescht)}</small></div>
          {#if sicher === r.id}
            <p>Das löscht auch alle Fassungen und Notizen dazu und lässt sich nicht zurücknehmen.</p>
            <span><button type="button" class="text-kn haupt" disabled={arbeitet} on:click={() => tue(() => endgueltigWeg(r.id))}>Endgültig löschen</button><button type="button" class="text-kn" on:click={() => (sicher = '')}>Behalten</button></span>
          {:else}<span><button type="button" class="text-kn" disabled={arbeitet} on:click={() => hole(r)}>Zurückholen</button><button type="button" class="text-kn" disabled={arbeitet} on:click={() => (sicher = r.id)}>Endgültig löschen</button></span>{/if}
        </li>
      {/each}
    </ul>
  {/if}
</div>
