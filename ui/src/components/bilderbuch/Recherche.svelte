<script lang="ts">
  import { createEventDispatcher, onMount } from 'svelte';
  import { pb } from '../../lib/pocketbase';
  import { bildVon, kurz, svg, type Bilder } from '../../lib/bilderbuch/rezept';
  import { finde, geordnet, seite, type Eintrag } from '../../lib/bilderbuch/recherche';
  import { auftrag, google, thema, ware, type Art } from '../../lib/bilderbuch/rechercheText';
  import Knopf from './Knopf.svelte';

  export let gericht: string;
  /** Zutatennamen des Rezepts: für die Warenkunde und die Frage an eine KI. */
  export let zutaten: string[] = [];
  export let bilder: Bilder = {};
  /** Legt einen Tipp als Notiz ab; fehlt es, gibt es den Knopf nicht. */
  export let merke: ((text: string) => Promise<void>) | null = null;

  const zu = createEventDispatcher<{ zu: void }>();
  let art: Art = 'gericht', name = gericht, bild = '', eintrag: Eintrag | null = null, geladen = false, fehler = '', angemeldet = false;
  let lauf = 0, gegeben = '', gemerkt = new Set<string>();
  const waren = [...new Map(zutaten.map((z) => [thema(ware(kurz(z))), { name: ware(kurz(z)), bild: z }] as const).filter(([k]) => k.length > 1)).values()];
  $: teile = geordnet(eintrag);

  onMount(() => { angemeldet = pb.authStore.isValid; });

  function zurueck() { lauf++; art = 'gericht'; name = gericht; eintrag = null; fehler = gegeben = ''; }
  async function oeffne(n: string) {
    const ich = ++lauf;
    art = 'zutat'; name = n; eintrag = null; fehler = gegeben = ''; geladen = false;
    try { const e = await finde(n); if (ich === lauf) eintrag = e; } catch { if (ich === lauf) fehler = 'Die Warenkunde lässt sich gerade nicht laden.'; }
    if (ich === lauf) geladen = true;
  }
  async function gib() {
    const text = auftrag(art, name, art === 'gericht' ? zutaten.map(kurz) : []);
    try {
      if (navigator.share && matchMedia('(pointer: coarse)').matches) { await navigator.share({ text }); return; }
      await navigator.clipboard.writeText(text); gegeben = 'Die Frage liegt in der Zwischenablage. Füg sie in deine KI ein.';
    } catch (e) { if ((e as Error)?.name !== 'AbortError') gegeben = 'Das Weitergeben hat nicht geklappt.'; }
  }
  async function halte(text: string, quelle: string) {
    try { await merke?.(`${text} (${quelle})`); gemerkt = new Set([...gemerkt, text]); } catch { fehler = 'Die Notiz ist nicht gespeichert. Bitte noch einmal versuchen.'; }
  }
</script>

<svelte:window on:keydown={(e) => { if (e.key === 'Escape') zu('zu'); }} />
<!-- svelte-ignore a11y-click-events-have-key-events a11y-no-static-element-interactions -->
<div class="schleier" on:click|self={() => zu('zu')}>
  <div class="fenster recherche" role="dialog" aria-modal="true" aria-label={art === 'gericht' ? 'Raffinessen' : 'Warenkunde'}>
    <div class="r-oben">
      {#if art === 'zutat'}<Knopf icon="zurueck" name="Zurück zum Gericht" class="klein" on:click={zurueck} />{/if}
      <Knopf icon="zu" name="Schließen" class="schliess klein" on:click={() => zu('zu')} />
    </div>
    {#if art === 'zutat'}<div class="r-ware">{@html svg(bildVon(bild, bilder))}<h2>{name}</h2></div>{:else}<h2>{name}</h2>{/if}

    {#if art === 'gericht'}
      <p>Welche Zutaten den Unterschied machen, worauf es am Herd ankommt und was oft schiefgeht: Frag deine KI oder Google, die Frage ist schon formuliert.{zutaten.length ? ' Deine KI bekommt auch die Zutatenliste.' : ''}</p>
    {:else if teile.length}
      {#each teile as t}
        <h3>{t.name}</h3>
        <ul class="r-liste">
          {#each t.aussagen as a}
            <li>
              <div><p>{a.text}</p><details><summary>{seite(a.von)}</summary><blockquote>{a.zitat}</blockquote><a href={a.von.url} target="_blank" rel="noopener noreferrer nofollow">{a.von.titel}</a></details></div>
              {#if merke}<Knopf icon={gemerkt.has(a.text) ? 'haken' : 'notiz'} name={gemerkt.has(a.text) ? 'Als Notiz gemerkt' : 'Als Notiz merken'} class="klein" disabled={gemerkt.has(a.text)} on:click={() => halte(a.text, seite(a.von))} />{/if}
            </li>
          {/each}
        </ul>
      {/each}
      <p class="r-klein">Von Claude recherchiert und gegengelesen, aus {eintrag?.gelesen} gelesenen Seiten. Jede Aussage ist auf ihrer Seite belegt; ob die Seite recht hat, entscheidest du.</p>
    {:else if !geladen}<p>Einen Moment …</p>
    {:else if !fehler}<p>Dazu steht nichts in der Warenkunde. Frag deine KI oder Google, die Frage ist schon formuliert.</p>{/if}
    {#if fehler}<p class="n-fehler" role="alert">{fehler}</p>{/if}

    <div class="n-los">
      <button type="button" class="text-kn" class:haupt={art === 'gericht' || (geladen && !teile.length)} on:click={gib}>Mit KI teilen</button>
      <a class="text-kn" href={google(art, name)} target="_blank" rel="noopener noreferrer">Google fragen</a>
    </div>
    {#if gegeben}<p class="r-klein" role="status">{gegeben}</p>{/if}

    {#if angemeldet && art === 'gericht' && waren.length}
      <h3>Warenkunde</h3>
      <ul class="r-waren">{#each waren as w}<li><button type="button" on:click={() => { bild = w.bild; void oeffne(w.name); }}>{@html svg(bildVon(w.bild, bilder))}<span>{w.name}</span></button></li>{/each}</ul>
    {/if}
  </div>
</div>
