<script lang="ts">
  import { onMount } from 'svelte';
  import { ICON } from '../../lib/bilderbuch/symbole.js';
  import { pb } from '../../lib/pocketbase';
  import type { Recipe } from '../../lib/pocketbase';
  import { darsteller, kurz, menge, schritte, stillleben, svg, titelTeile, type Bilder, type Schritt } from '../../lib/bilderbuch/rezept';
  import { sprich, sprichZutaten } from '../../lib/bilderbuch/sprich';
  import { liesVor, still } from '../../lib/bilderbuch/stimme';
  import { kochstand, portionen } from '../../lib/bilderbuch/zustand';
  import { offeneTechnik } from '../../lib/bilderbuch/techniken';
  import Knopf from './Knopf.svelte';
  import Notizen from './Notizen.svelte';
  import SchrittText from './SchrittText.svelte';
  import TechnikText from './TechnikText.svelte';
  import SchrittZutaten from './SchrittZutaten.svelte';

  /** Ein Schritt aus dem Ablaufplan: sagt dazu, für welches Gericht er ist und was herauskommt. */
  interface PlanSchritt extends Schritt { rezept: Recipe; farbe: string; zeit: string; titel: string; bild: string; gericht: string; ergibt: string; ergibtBild: string; danach: string }

  export let rezept: Recipe | null = null;
  export let folge: PlanSchritt[] | null = null; // statt eines Rezepts der Plan eines Tages
  export let bilder: Bilder;
  export let schluessel = rezept?.id ?? '';
  export let zurueck = `/rezept/${rezept?.id}`;
  export let endeTitel = 'Guten Appetit!';
  export let endeText = '';

  const basis = rezept?.portionen || 4, haupt = rezept ? titelTeile(rezept.titel)[0] : '';
  let fertig = false, spricht = false, notizen = false, angemeldet = false;

  $: f = rezept ? ($portionen[rezept.id] || basis) / basis : 1;
  $: alle = folge ?? (rezept ? schritte(rezept, bilder, f) : []);
  $: n = alle.length;
  $: i = Math.min($kochstand[schluessel] ?? 0, n - 1);
  $: s = alle[i];
  $: ps = folge?.[i] ?? null;
  $: hier = ps?.rezept ?? rezept;
  $: text = s?.teile.map((t) => t.text).join('') ?? '';
  $: laenge = text.length + (ps ? 90 : 0);

  function zu(k: number) {
    if (n === 0) return;
    still(); spricht = false;
    fertig = k >= n;
    kochstand.update((x) => ({ ...x, [schluessel]: Math.min(n - 1, Math.max(0, k)) }));
    scrollTo(0, 0);
  }
  function lies() {
    if (spricht) { still(); spricht = false; return; }
    // Mengen, die nur beim Bild stehen, gehören dazu: Wer vorlesen lässt, schaut gerade nicht hin
    const dafuer = s.zutaten.filter((z) => z.menge && !text.includes(z.menge)).map((z) => `${menge(z.menge, z.einheit, z.vor ? 1 : f)} ${z.name}`);
    spricht = true;
    liesVor([ps?.titel ?? s.kopf, sprichZutaten(dafuer), text].filter(Boolean).map((t) => sprich(t).replace(/[^.!?]$/, '$&.')).join(' '), () => (spricht = false));
  }
  function ende() { kochstand.update((x) => { const neu = { ...x }; delete neu[schluessel]; return neu; }); location.href = zurueck; }

  onMount(() => {
    portionen.lade(); kochstand.lade(); angemeldet = pb.authStore.isValid;
    // Der Bildschirm bleibt an, solange gekocht wird; nach dem Zurückkehren neu anfordern
    let sperre: WakeLockSentinel | null = null, weg = false;
    const wach = async () => {
      if (document.visibilityState !== 'visible' || (sperre && !sperre.released)) return;
      try { sperre = await navigator.wakeLock.request('screen'); if (weg) void sperre.release(); } catch { /* geht nicht oder nicht erlaubt */ }
    };
    void wach();
    document.addEventListener('visibilitychange', wach);
    document.addEventListener('pointerdown', wach);
    return () => { weg = true; void sperre?.release(); still(); document.removeEventListener('visibilitychange', wach); document.removeEventListener('pointerdown', wach); };
  });
  const taste = (e: KeyboardEvent) => {
    if ($offeneTechnik) return;
    if (e.target instanceof HTMLTextAreaElement || e.target instanceof HTMLInputElement) return;
    if (e.target instanceof HTMLButtonElement && e.key === ' ') return;
    if (e.key === 'Escape') { fertig = false; notizen = false; }
    if (fertig || notizen) return;
    if (e.key === 'ArrowRight') zu(i + 1); else if (e.key === 'ArrowLeft') zu(i - 1);
  };
  $: leer = /ofen|vorheizen/i.test(text) ? ICON.ofen : ICON.haupt;
</script>

<svelte:window on:keydown={taste} />

<div class="a-kochen" style={ps?.farbe}>
  <header>
    <Knopf icon="zu" name="Kochen beenden" href={zurueck} />
    <ol class="punkte" aria-label="Schritt {i + 1} von {n}">
      {#each alle as _, k}
        <li><button type="button" class:da={k === i} class:war={k < i} aria-label="Schritt {k + 1}" aria-current={k === i ? 'step' : undefined} on:click={() => zu(k)}>{k === i ? k + 1 : ''}</button></li>
      {/each}
    </ol>
    {#if angemeldet}<Knopf icon="notiz" name="Notizen" on:click={() => (notizen = true)} />{/if}
    <Knopf icon="ton" name="Vorlesen" an={spricht} on:click={lies} />
    <Knopf icon="frage" name="Erklärungen" class="hilfe-kn" />
  </header>

  {#if s}
    <div class="a-mitte">
      {#if s.zutaten.length}
        <SchrittZutaten schritt={s} faktor={f} class="a-braucht {s.zutaten.length > 6 ? 'viele' : ''}" />
      {:else}
        <div class="a-braucht ohne"><svg class="ic riesig" viewBox="0 0 24 24" aria-hidden="true"><path d={leer} /></svg></div>
      {/if}
      <div class="a-text" class:viel={laenge > 230} class:sehrviel={laenge > 420} aria-live="polite">
        {#if ps}<div class="kontext">{@html svg(ps.bild)}<time>{ps.zeit}</time><span><strong>{ps.titel}</strong>für {ps.gericht}</span></div>{/if}
        {#if s.kopf}<h2><TechnikText text={s.kopf} /></h2>{/if}
        <p><SchrittText schritt={s} nr={i} rezeptId={schluessel} titel={ps?.gericht ?? haupt} /></p>
        {#if ps?.ergibt}<div class="ergibt"><span class="inb">{@html svg(ps.ergibtBild)}</span><span>Ergibt: <b>{ps.ergibt}</b>{#if ps.danach}<br />{ps.danach}{/if}</span></div>{/if}
      </div>
    </div>
  {/if}

  <footer>
    {#if i}<Knopf icon="zurueck" name="Schritt zurück" class="a-vor" on:click={() => zu(i - 1)} />{:else}<i></i>{/if}
    <Knopf icon={i === n - 1 ? 'haken' : 'weiter'} name={i === n - 1 ? 'Fertig' : 'Nächster Schritt'} class="a-weiter" on:click={() => zu(i + 1)} />
  </footer>
</div>

{#if notizen && hier}
  <!-- svelte-ignore a11y-click-events-have-key-events a11y-no-static-element-interactions -->
  <div class="schleier" on:click|self={() => (notizen = false)}>
    <div class="fenster" role="dialog" aria-modal="true" aria-label="Notizen">
      <Knopf icon="zu" name="Schließen" class="schliess klein" on:click={() => (notizen = false)} />
      <Notizen rezeptId={hier.id} begriffe={(hier.zutaten ?? []).map((z) => kurz(z.zutat))} />
    </div>
  </div>
{/if}

{#if fertig}
  <div class="schleier">
    <div class="fenster mittig" role="dialog" aria-modal="true" aria-label="Fertig gekocht">
      {#if hier}{@html stillleben(darsteller(hier, bilder))}{/if}
      <h2>{endeTitel}</h2>
      {#if endeText}<p>{endeText}</p>{/if}
      <div class="reihe">
        <Knopf icon="zurueck" name="Zurück zum letzten Schritt" class="gross" on:click={() => (fertig = false)} />
        <Knopf icon="haken" name={folge ? 'Zum Ablauf' : 'Zum Rezept'} class="gross haupt" on:click={ende} />
      </div>
    </div>
  </div>
{/if}
