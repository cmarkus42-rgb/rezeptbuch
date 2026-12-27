<script lang="ts">
  // Die Möhre: Erklärungen hinter dem Fragezeichen (.hilfe-kn) und der Rundgang (.rundgang-los). Läuft auf jeder Seite einmal.
  import { onMount, tick } from 'svelte';
  import { HILFE, platziere, RUNDGANG, seiteVon, type Halt, type Platz, type Rechteck, type RundHalt, type Seite } from '../../lib/bilderbuch/hilfe';
  import Knopf from './Knopf.svelte';

  const STAND = 'rezeptbuch-rundgang', GESEHEN = 'rezeptbuch-rundgang-gesehen';
  const speicher = (wo: 'sessionStorage' | 'localStorage', name: string, wert?: string | null): string | null => {
    try { if (wert === undefined) return window[wo].getItem(name); if (wert === null) window[wo].removeItem(name); else window[wo].setItem(name, wert); } catch { /* kein Speicher */ }
    return null;
  };

  let art: '' | 'seite' | 'rundgang' = '', halte: Halt[] = [], nr = 0, seite: Seite | null = null, laedtEin = false;
  let ebene: HTMLElement, blase: HTMLElement, vorher: HTMLElement | null = null;
  let B = 0, H = 0, bb = 380, lang = 104, ringe: (Rechteck & { rund: number; i: number })[] = [], platz: Platz | null = null, springt = false, bild = 0, stand = '';

  $: halt = halte[nr];
  $: rund = art === 'rundgang' ? (halt as RundHalt) : null;
  $: offen = !!rund && (!!rund.tu || !!rund.frei);
  $: loecher = ringe.map((z) => { const w = z.r - z.l, h = z.u - z.o, k = z.rund; return `M${z.l + k} ${z.o}h${w - 2 * k}a${k} ${k} 0 0 1 ${k} ${k}v${h - 2 * k}a${k} ${k} 0 0 1 ${-k} ${k}h${2 * k - w}a${k} ${k} 0 0 1 ${-k} ${-k}v${2 * k - h}a${k} ${k} 0 0 1 ${k} ${-k}z`; }).join('');

  function finde(ziel: Halt['ziel']): HTMLElement[] {
    return [ziel ?? []].flat().flatMap((s) => [...document.querySelectorAll<HTMLElement>(s)].find((e) => e.getClientRects().length && e.offsetWidth > 1) ?? []);
  }
  function messe(ziel: Halt['ziel']): (Rechteck & { rund: number }) | null {
    const e = finde(ziel); if (!e.length) return null;
    const k = e.map((x) => x.getBoundingClientRect()), knopf = e.every((x) => x.classList.contains('kn')), luft = knopf ? -2 : 7;
    const z = { l: Math.min(...k.map((x) => x.left)) - luft, r: Math.max(...k.map((x) => x.right)) + luft, o: Math.min(...k.map((x) => x.top)) - luft, u: Math.max(...k.map((x) => x.bottom)) + luft };
    // Kleben Ziele am Rand, soll der Ring trotzdem ganz zu sehen sein
    z.l = Math.max(z.l, 4); z.r = Math.min(z.r, B - 4);
    return { ...z, rund: Math.max(0, Math.min(knopf ? 60 : 22, (z.r - z.l) / 2, (z.u - z.o) / 2)) };
  }
  function lege() {
    if (!art) return;
    B = document.documentElement.clientWidth; H = innerHeight;
    bb = Math.min(B - 24, B > 760 ? 420 : 380); lang = B > 760 && H > 600 ? 116 : 88;
    const alle = art === 'seite' ? halte : [halt];
    const neu = alle.flatMap((h, i) => { const z = h.ziel ? messe(h.ziel) : null; return z && z.u > -40 && z.o < H + 40 ? [{ ...z, i: art === 'seite' ? i : nr }] : []; });
    const p = platziere(neu.find((z) => z.i === nr) ?? null, B, H, bb, blase?.offsetHeight ?? 220, lang);
    const s = JSON.stringify([neu, p, B, H]);
    if (s !== stand) { stand = s; ringe = neu; platz = p; }
    bild = requestAnimationFrame(lege);
  }

  async function zeige(k: number, sanft = true) {
    nr = k; springt = sanft;
    setTimeout(() => (springt = false), 520);
    await tick();
    const e = finde(halte[nr]?.ziel)[0];
    if (!e) return;
    const z = e.getBoundingClientRect(), brauche = lang + (blase?.offsetHeight ?? 220), da = z.top > 4 && z.bottom < innerHeight - 4;
    const hoch = z.height > innerHeight * 0.6;
    if (da && (z.top > brauche || innerHeight - z.bottom > brauche || hoch)) return;
    if (hoch && z.top < innerHeight * 0.4 && z.bottom > innerHeight * 0.6) return;
    e.scrollIntoView({ block: hoch ? 'start' : 'center', behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
  }
  async function auf(neu: 'seite' | 'rundgang', k = 0) {
    vorher ??= document.activeElement as HTMLElement | null;
    laedtEin = false; art = neu;
    if (neu === 'seite') halte = (seite ? HILFE[seite] : []).filter((h) => !h.ziel || finde(h.ziel).length);
    else halte = RUNDGANG;
    await zeige(k, false);
    // Erklären heißt anschauen: Der Rest der Seite macht solange Pause. Im Rundgang darf man mitmachen.
    ruhe(neu === 'seite');
    cancelAnimationFrame(bild); stand = ''; lege();
    blase?.querySelector<HTMLElement>('.hi-weiter')?.focus({ preventScroll: true });
  }
  function ruhe(an: boolean) { for (const k of document.body.children) if (!k.contains(ebene) && k.id !== 'uhren') (k as HTMLElement).inert = an; }
  function zu() {
    if (art === 'rundgang') { speicher('sessionStorage', STAND, null); speicher('localStorage', GESEHEN, '1'); }
    art = ''; ringe = []; cancelAnimationFrame(bild); ruhe(false);
    vorher?.focus?.({ preventScroll: true }); vorher = null;
  }

  function starte() {
    speicher('localStorage', GESEHEN, '1');
    geheZu(0);
  }
  /** Zum Halt k oder zum nächsten danach, der hier zu sehen ist oder eine eigene Adresse hat. */
  function geheZu(k: number) {
    for (; RUNDGANG[k]; k++) {
      const h = RUNDGANG[k];
      if (h.seite === seite && (!h.ziel || finde(h.ziel).length || !h.tu)) {
        speicher('sessionStorage', STAND, String(k));
        if (art === 'rundgang') void zeige(k); else void auf('rundgang', k);
        return;
      }
      if (h.seite !== seite && h.href) { speicher('sessionStorage', STAND, String(k)); location.href = h.href; return; }
    }
    zu();
  }
  function weiter() {
    if (nr === halte.length - 1) return zu();
    if (!rund) return void zeige(nr + 1);
    const e = rund.tu ? finde(rund.tu)[0] : null;
    if (e) e.click(); else geheZu(nr + 1);
  }
  $: zurueckGeht = nr > 0 && (!rund || RUNDGANG[nr - 1].seite === rund.seite);
  const zurueck = () => { if (rund) speicher('sessionStorage', STAND, String(nr - 1)); void zeige(nr - 1); };

  onMount(() => {
    const wo = () => seiteVon(location.pathname, !!document.querySelector('.a-kochen'));
    /** Nach dem Seitenwechsel dort weitermachen, wo der Rundgang war; wer zurückblättert, landet beim passenden Halt. */
    const setzeFort = () => {
      seite = wo();
      const k = Number(speicher('sessionStorage', STAND) ?? NaN);
      if (Number.isNaN(k)) return false;
      const hier = RUNDGANG[k]?.seite === seite ? k : RUNDGANG.findLastIndex((h, i) => h.seite === seite && i < k);
      if (hier >= 0) { speicher('sessionStorage', STAND, String(hier)); void auf('rundgang', hier); }
      return true;
    };
    if (!setzeFort() && seite === 'sammlung' && !location.search && !speicher('localStorage', GESEHEN) && !document.querySelector('.uhren')) laedtEin = true;

    const klick = (e: MouseEvent) => {
      const t = e.target as Element;
      if (!t.closest || ebene?.contains(t)) return;
      if (t.closest('.hilfe-kn') && art !== 'rundgang') { e.preventDefault(); seite = wo(); void auf('seite'); return; }
      if (t.closest('.rundgang-los')) { e.preventDefault(); seite = wo(); starte(); return; }
      if (rund?.tu && t.closest(rund.tu) && !e.metaKey && !e.ctrlKey) speicher('sessionStorage', STAND, String(nr + 1)); // die Seite wechselt gleich
    };
    const taste = (e: KeyboardEvent) => {
      if (!art) return;
      const imFeld = (e.target as Element)?.matches?.('input, textarea');
      if (e.key === 'Escape') zu(); else if (e.key === 'ArrowRight' && !imFeld) weiter(); else if (e.key === 'ArrowLeft' && !imFeld) { if (zurueckGeht) zurueck(); } else return;
      e.preventDefault(); e.stopPropagation();
    };
    const wieder = (e: PageTransitionEvent) => { if (e.persisted) { art = ''; if (!setzeFort()) ruhe(false); } };
    document.addEventListener('click', klick, true); document.addEventListener('keydown', taste, true); addEventListener('pageshow', wieder);
    return () => { cancelAnimationFrame(bild); document.removeEventListener('click', klick, true); document.removeEventListener('keydown', taste, true); removeEventListener('pageshow', wieder); };
  });

  /** Kraut und Rübe aus dem Zeichensatz, das Gesicht bleibt immer aufrecht. */
  const TEILE = [['#8db255', 'M50 32C37 28 30.300 15.300 35 3.700C47.200 6.300 54 19 50 32Z'], ['#8db255', 'M50 32C46 19 52.800 6.300 65 3.700C69.700 15.300 63 28 50 32Z'], ['#5f8f3e', 'M50 33C41 23.400 41 9 50 1C59 9 59 23.400 50 33Z'], ['#ea7f2c', 'M50 29C64 26 70 36 65 49L53 92Q50 97 47 92L35 49C30 36 36 26 50 29Z']];
</script>

{#snippet moehre(winkel: number)}
  <svg viewBox="0 0 100 100" aria-hidden="true">
    {#each TEILE as [farbe, d]}<path fill={farbe} {d} />{/each}
    <path class="hi-rille" d="M43 71L50 72M57 79L52 80" />
    <g class="hi-gesicht" style="transform: rotate({-winkel}deg)"><g class="hi-augen"><circle cx="43.500" cy="44" r="3.100" /><circle cx="56.500" cy="44" r="3.100" /></g><path d="M45 51.500Q50 56.500 55 51.500" /></g>
  </svg>
{/snippet}

<div class="hi" bind:this={ebene}>
  {#if art && halt}
    <svg class="hi-schleier" width={B} height={H} aria-hidden="true"><path fill-rule="evenodd" d="M0 0H{B}V{H}H0Z{loecher}" /></svg>
    {#each ringe as z (z.i)}
      {@const stil = `left:${z.l}px;top:${z.o}px;width:${z.r - z.l}px;height:${z.u - z.o}px;border-radius:${z.rund}px`}
      {#if art === 'seite'}<button type="button" class="hi-ring" class:an={z.i === nr} style={stil} aria-label={halte[z.i].titel} on:click={() => zeige(z.i)}></button>
      {:else}<i class="hi-ring an" class:offen style={stil}></i>{/if}
    {/each}
    <div class="hi-blase" class:springt class:da={!!platz} bind:this={blase} role="dialog" aria-label={art === 'rundgang' ? 'Rundgang' : 'Erklärungen'} style="width:{bb}px;left:{platz?.links ?? 0}px;top:{platz?.oben ?? 0}px">
      <div aria-live="polite"><h2>{halt.titel}</h2><p>{halt.text}</p></div>
      {#if art === 'seite' && seite === 'sammlung' && !nr}<button type="button" class="text-kn" on:click={starte}>Lieber ein Rundgang</button>{/if}
      <footer>
        <Knopf icon="zu" name={art === 'rundgang' ? 'Rundgang beenden' : 'Erklärungen schließen'} class="klein" on:click={zu} />
        <span>{nr + 1} von {halte.length}</span>
        <Knopf icon="zurueck" name="Davor" class="klein" disabled={!zurueckGeht} on:click={zurueck} />
        <Knopf icon={nr === halte.length - 1 ? 'haken' : 'weiter'} name={nr === halte.length - 1 ? 'Fertig' : 'Weiter'} class="klein haupt hi-weiter" on:click={weiter} />
      </footer>
    </div>
    {#if platz}<div class="hi-moehre" class:springt style="width:{lang}px;height:{lang}px;left:{platz.x - lang / 2}px;top:{platz.y - lang * 0.95}px;transform:rotate({platz.winkel}deg)">{@render moehre(platz.winkel)}</div>{/if}
  {:else if laedtEin}
    <aside class="hi-karte" aria-label="Rundgang">
      <div class="hi-guckt">{@render moehre(0)}</div>
      <p><b>Neu hier?</b> Ich zeig dir das Buch.</p>
      <div><button type="button" class="text-kn haupt" on:click={starte}>Zeig her</button><button type="button" class="text-kn" on:click={() => { laedtEin = false; speicher('localStorage', GESEHEN, '1'); }}>Nein danke</button></div>
    </aside>
  {/if}
</div>

<style>
  .hi-schleier { position: fixed; inset: 0; z-index: 60; pointer-events: none; }
  .hi-schleier path { fill: rgba(31, 15, 36, 0.62); pointer-events: auto; }
  .hi-ring { position: fixed; z-index: 61; border: 2.5px dashed #ffe3b0; cursor: help; }
  .hi-ring:focus-visible { outline: 4px solid #fff; outline-offset: 2px; }
  .hi-ring.an { border: 5px solid #ea7f2c; box-shadow: 0 0 0 2px #fcf8ef; }
  .hi-ring.offen { pointer-events: none; animation: hi-locke 1.6s ease-in-out infinite; }
  /* Auch im Dunkeln ein heller Zettel, sonst geht er im Schleier unter */
  .hi-blase { --flaeche: #fcf8ef; --text: #2c1730; --muted: #66536b; --tag-bg: #e9dfcb; position: fixed; z-index: 62; display: grid; gap: 12px; max-height: calc(100dvh - 24px); overflow: auto; padding: 24px 24px 14px; border-radius: 26px; background: var(--flaeche); color: var(--text); --fokus: #e0561b; visibility: hidden; }
  .hi-blase.da { visibility: visible; }
  .hi-blase h2 { font: 400 29px/1.15 var(--serife); }
  .hi-blase p { font-size: 20px; line-height: 1.42; margin-top: 8px; }
  .hi-blase > .text-kn { justify-self: start; }
  .hi-blase footer { display: flex; align-items: center; gap: 4px; margin: 0 -10px; }
  .hi-blase footer span { flex: 1; color: var(--muted); font-size: 17px; font-variant-numeric: tabular-nums; }
  .hi-moehre { position: fixed; z-index: 63; transform-origin: 50% 95%; pointer-events: none; }
  .hi-moehre svg, .hi-guckt svg { display: block; width: 100%; height: 100%; overflow: visible; }
  .springt { transition: left 0.5s cubic-bezier(0.3, 1.35, 0.5, 1), top 0.5s cubic-bezier(0.3, 1.35, 0.5, 1), transform 0.5s cubic-bezier(0.3, 1.35, 0.5, 1); }
  .hi-blase.springt { transition: left 0.38s ease-out, top 0.38s ease-out; }
  .hi-rille { fill: none; stroke: rgba(40, 20, 20, 0.36); stroke-width: 2.4; stroke-linecap: round; }
  .hi-gesicht { transform-origin: 50px 46px; fill: #2c1730; }
  .hi-gesicht > path { fill: none; stroke: #2c1730; stroke-width: 2.4; stroke-linecap: round; }
  .hi-augen { transform-origin: 50px 44px; animation: hi-blinzeln 4.6s infinite; }
  .hi-karte { position: fixed; z-index: 30; left: 50%; bottom: calc(18px + env(safe-area-inset-bottom)); translate: -50% 0; width: min(440px, calc(100vw - 28px)); display: grid; gap: 12px; padding: 20px 22px 20px 112px; border-radius: 26px; background: var(--text); color: var(--flaeche); }
  .hi-karte p { font-size: 20px; line-height: 1.35; }
  .hi-karte > div:last-child { display: flex; flex-wrap: wrap; gap: 8px; }
  .hi-karte .text-kn { border-color: currentColor; color: var(--flaeche); background: none; }
  .hi-karte .text-kn.haupt { background: var(--flaeche); color: var(--text); }
  .hi-guckt { position: absolute; left: 4px; bottom: 14px; width: 112px; height: 112px; rotate: -9deg; }
  @keyframes hi-blinzeln { 0%, 95%, 100% { transform: none; } 97.500% { transform: scaleY(0.1); } }
  @keyframes hi-locke { 50% { box-shadow: 0 0 0 2px #fcf8ef, 0 0 0 11px rgba(234, 127, 44, 0.45); } }
  @media (max-width: 760px) { .hi-blase { padding: 20px 20px 10px; } .hi-blase h2 { font-size: 25px; } .hi-blase p { font-size: 18px; } }
</style>
