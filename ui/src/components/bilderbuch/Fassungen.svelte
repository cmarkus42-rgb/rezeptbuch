<script lang="ts">
  import { createEventDispatcher, onMount } from 'svelte';
  import type { Recipe } from '../../lib/pocketbase';
  import { fassungen, geaendert, holeZurueck, ueberholt, wann, werWar, type Fassung } from '../../lib/bilderbuch/fassungen';
  import Knopf from './Knopf.svelte';

  export let rezept: Recipe;
  const zu = createEventDispatcher<{ zu: void }>();
  let liste: Fassung[] | null = null, offen = '', arbeitet = false, fehler = '';
  onMount(async () => { try { liste = await fassungen(rezept.id); } catch { fehler = 'Die Fassungen lassen sich gerade nicht laden.'; } });

  const zeile = (z: Recipe['zutaten'][number]) => [z.menge, z.einheit, z.zutat].filter(Boolean).join(' ');
  /** Zeilen, die es in der Fassung davor noch nicht gab. */
  const neu = (text: string, davor: string[] | undefined) => !!davor && !davor.includes(text);
  async function zurueck(f: Fassung) {
    arbeitet = true; fehler = '';
    try { await holeZurueck(f, rezept); location.reload(); }
    catch (e) { fehler = ueberholt(e) ? 'Inzwischen hat jemand das Rezept geändert. Lade die Seite neu und versuche es noch einmal.' : 'Das hat nicht geklappt. Bitte noch einmal versuchen.'; arbeitet = false; }
  }
</script>

<svelte:window on:keydown={(e) => { if (e.key === 'Escape') zu('zu'); }} />
<!-- svelte-ignore a11y-click-events-have-key-events a11y-no-static-element-interactions -->
<div class="schleier" on:click|self={() => zu('zu')}>
  <div class="fenster" role="dialog" aria-modal="true" aria-label="Fassungen">
    <Knopf icon="zu" name="Schließen" class="schliess klein" on:click={() => zu('zu')} />
    <h2>Fassungen</h2>
    {#if fehler}<p class="n-fehler" role="alert">{fehler}</p>{/if}
    {#if liste && !liste.length}<p>Dieses Rezept wurde noch nicht geändert. Ab der ersten Änderung steht hier jede Fassung.</p>{/if}
    <ol class="fa-liste">
      {#each liste ?? [] as f, i (f.id)}
        {@const davor = liste?.[i + 1]?.daten}
        {@const was = geaendert(f.daten, davor)}
        <li>
          <button type="button" class="fa-kopf" aria-expanded={offen === f.id} on:click={() => (offen = offen === f.id ? '' : f.id)}>
            <b>{i === 0 ? 'Jetzt' : wann(f.created)}</b>
            <span>{was || (davor ? 'Ohne Änderung' : 'Erste Fassung')}{werWar(f) ? `, von ${werWar(f)}` : ''}{i === 0 ? `, ${wann(f.created)}` : ''}</span>
          </button>
          {#if offen === f.id}
            <div class="fa-inhalt">
              <h3 class:neu={neu(f.daten.titel, davor && [davor.titel])}>{f.daten.titel}</h3>
              <ul>{#each f.daten.zutaten ?? [] as z}<li class:neu={neu(zeile(z), davor?.zutaten?.map(zeile))}>{zeile(z)}</li>{/each}</ul>
              <ol>{#each f.daten.schritte ?? [] as s}<li class:neu={neu(s, davor?.schritte)}>{s}</li>{/each}</ol>
              {#if i > 0}<button type="button" class="text-kn haupt" disabled={arbeitet} on:click={() => zurueck(f)}>Diese Fassung zurückholen</button>{/if}
            </div>
          {/if}
        </li>
      {/each}
    </ol>
  </div>
</div>
