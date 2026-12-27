<script lang="ts">
  // Das Fenster mit der Erklärung einer Technik. Es liegt einmal im Layout und öffnet sich über offeneTechnik.
  import { onMount } from 'svelte';
  import { finde, geordnet, type Eintrag } from '../../lib/bilderbuch/recherche';
  import { svg } from '../../lib/bilderbuch/rezept';
  import { TECHNIK_TEILE } from '../../lib/bilderbuch/schule';
  import { ladeTechniken, offeneTechnik, techniken } from '../../lib/bilderbuch/techniken';
  import Knopf from './Knopf.svelte';

  let eintrag: Eintrag | null = null, stand: 'laedt' | 'da' | 'fehler' = 'laedt', weg: string[] = [], gezeigt = '', fenster: HTMLElement;
  onMount(() => { ladeTechniken().catch(() => {}); });

  $: thema = $offeneTechnik;
  $: t = $techniken.find((x) => x.thema === thema);
  $: teile = geordnet(eintrag, TECHNIK_TEILE);
  $: belegt = teile.flatMap((x) => x.aussagen);
  $: belege = [...new Map(belegt.map((a) => [a.quelle, a.von])).values()].sort((a, b) => a.nr - b.nr).map((q) => ({ q, zitate: belegt.flatMap((a) => (a.quelle === q.nr && a.zitat ? [a.zitat] : [])) }));
  $: verwandt = (eintrag?.verwandt ?? []).flatMap((v) => $techniken.find((x) => x.thema === v) ?? []);
  $: if (thema && thema !== gezeigt) void zeige(thema);
  $: if (!thema) { gezeigt = ''; weg = []; }

  async function zeige(th: string) {
    gezeigt = th; eintrag = null; stand = 'laedt';
    try { const e = await finde(th, 'technik'); if (gezeigt === th) { eintrag = e; stand = e ? 'da' : 'fehler'; } } catch { if (gezeigt === th) stand = 'fehler'; }
    fenster?.scrollTo(0, 0);
  }
  const weiter = (th: string) => { if (thema) weg = [...weg, thema]; offeneTechnik.set(th); };
  const zurueck = () => { const z = weg.at(-1); weg = weg.slice(0, -1); if (z) offeneTechnik.set(z); };
  const zu = () => offeneTechnik.set(null);
</script>

<svelte:window on:keydown={(e) => { if (thema && e.key === 'Escape') zu(); }} />

{#if thema}
  <!-- svelte-ignore a11y-click-events-have-key-events a11y-no-static-element-interactions -->
  <div class="schleier" on:click|self={zu}>
    <div class="fenster recherche technik" role="dialog" aria-modal="true" aria-label={t?.name ?? thema} bind:this={fenster}>
      <div class="r-oben">
        {#if weg.length}<Knopf icon="zurueck" name="Zurück zur vorigen Technik" class="klein" on:click={zurueck} />{/if}
        <Knopf icon="zu" name="Schließen" class="schliess klein" on:click={zu} />
      </div>
      <div class="r-ware">{#if t}{@html svg(t.bild)}{/if}<h2>{t?.name ?? thema}</h2></div>
      {#if t}<p class="t-kurz">{t.kurz}</p>{/if}
      {#each teile as teil}
        <h3>{teil.name}</h3>
        <svelte:element this={teil.art === 'so' ? 'ol' : 'ul'} class="t-liste {teil.art}">
          {#each teil.aussagen as a}
            <li><p>{a.text}<a class="l-q" href={a.von.url} title={a.von.titel} aria-label="Quelle {a.quelle}: {a.von.titel}" target="_blank" rel="noopener noreferrer nofollow">{a.quelle}</a></p></li>
          {/each}
        </svelte:element>
      {/each}
      {#if stand === 'laedt'}<p>Einen Moment …</p>{:else if stand === 'fehler'}<p class="n-fehler" role="alert">Die Erklärung lässt sich gerade nicht laden.</p>{/if}
      {#if verwandt.length}
        <h3>Verwandt</h3>
        <ul class="r-waren">{#each verwandt as v (v.thema)}<li><button type="button" on:click={() => weiter(v.thema)}>{@html svg(v.bild)}<span>{v.name}</span></button></li>{/each}</ul>
      {/if}
      {#if eintrag}
        <details class="l-quellen">
          <summary>Quellen und Belege</summary>
          <ol>
            {#each belege as b (b.q.nr)}
              <li value={b.q.nr}><a href={b.q.url} target="_blank" rel="noopener noreferrer nofollow">{b.q.titel}</a>{#each b.zitate as z}<blockquote>{z}</blockquote>{/each}</li>
            {/each}
          </ol>
          <p>Von Claude recherchiert und gegengelesen, aus {eintrag.gelesen} gelesenen Seiten. Jede Aussage ist auf ihrer Seite belegt; ob die Seite recht hat, entscheidest du.</p>
        </details>
      {/if}
    </div>
  </div>
{/if}
