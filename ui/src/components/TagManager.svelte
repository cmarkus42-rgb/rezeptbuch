<script lang="ts">
  import { onMount } from 'svelte';
  import { ICON } from '../lib/bilderbuch/symbole.js';
  import { tagName } from '../lib/bilderbuch/tags';
  import { mitStand, ueberholt } from '../lib/bilderbuch/fassungen';
  import { DIENST, pb } from '../lib/pocketbase';
  import tagset from '../../../store/tagset.json';

  export let rezeptId: string;
  export let tags: string[] = [];
  /** Zeitpunkt der letzten Änderung, die man vor sich hat. */
  export let stand = '';

  const ALLE: string[] = Object.values(tagset).flat().sort((a, b) => a.localeCompare(b, 'de'));
  let angemeldet = false, offen = false, eingabe = '', arbeitet = false, meldung = '';
  onMount(() => { angemeldet = pb.authStore.isValid; return pb.authStore.onChange(() => (angemeldet = pb.authStore.isValid)); });

  $: q = eingabe.trim().toLowerCase();
  $: treffer = q ? ALLE.filter((t) => !tags.includes(t) && (t.includes(q) || tagName(t).toLowerCase().includes(q))).slice(0, 10) : [];

  async function sichere(neu: string[], text = '') {
    arbeitet = true;
    try { stand = (await pb.collection('recipes').update(rezeptId, { tags: neu }, mitStand(stand))).updated; tags = neu; meldung = text; } catch (e) { meldung = ueberholt(e) ? 'Jemand hat das Rezept gerade geändert. Lade die Seite neu, dann geht es weiter.' : 'Die Tags sind noch nicht gespeichert. Bitte noch einmal versuchen.'; }
    arbeitet = false;
  }
  function nimm(t: string) { eingabe = ''; void sichere([...tags, t]); }
  /** Das Sprachmodell liest das Rezept; Vorschläge kommen dazu, nichts fällt weg. */
  async function schlageVor() {
    arbeitet = true; meldung = 'Ich lese das Rezept …';
    try {
      const r = await fetch(`${DIENST}/api/autotag`, { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: pb.authStore.token }, body: JSON.stringify({ recipe_id: rezeptId }), signal: AbortSignal.timeout(120_000) });
      const d = await r.json();
      if (d.status !== 'ok' || !Array.isArray(d.tags)) throw new Error();
      const neu = d.tags.filter((t: string) => ALLE.includes(t) && !tags.includes(t));
      if (neu.length) await sichere([...tags, ...neu], `Dazu gekommen: ${neu.map(tagName).join(', ')}.`); else meldung = 'Mir fällt kein weiterer Tag ein.';
    } catch { meldung = 'Gerade kommen keine Vorschläge. Bitte später noch einmal.'; }
    arbeitet = false;
  }
</script>

{#if angemeldet}
  <section class="tag-aendern">
    {#if offen}
      <div class="fach-tags">
        {#each tags as t (t)}<button type="button" class="tag an" disabled={arbeitet} aria-label="{tagName(t)} entfernen" on:click={() => sichere(tags.filter((x) => x !== t))}>{tagName(t)}<svg class="ic" viewBox="0 0 24 24" aria-hidden="true"><path d={ICON.zu} /></svg></button>{/each}
      </div>
      <input type="text" class="f-tag" bind:value={eingabe} on:keydown={(e) => { if (e.key === 'Enter' && treffer[0]) { e.preventDefault(); nimm(treffer[0]); } }} placeholder="Tag suchen, etwa koreanisch" aria-label="Tag suchen" autocomplete="off" />
      {#if treffer.length}<div class="fach-tags">{#each treffer as t (t)}<button type="button" class="tag" disabled={arbeitet} on:click={() => nimm(t)}>{tagName(t)}</button>{/each}</div>
      {:else if q}<p class="ohne-bild">Diesen Tag gibt es im Katalog nicht.</p>{/if}
      <div class="reihe"><button type="button" class="text-kn" disabled={arbeitet} on:click={schlageVor}>Tags vorschlagen</button><button type="button" class="text-kn" on:click={() => { offen = false; meldung = ''; }}>Fertig</button></div>
    {:else}<button type="button" class="text-kn" on:click={() => (offen = true)}>Tags ändern</button>{/if}
    <p role="status">{meldung}</p>
  </section>
{/if}
