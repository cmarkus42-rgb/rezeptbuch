<script lang="ts">
  import { onMount } from 'svelte';
  import { svg } from '../../lib/bilderbuch/rezept';
  import { kochtGerade, offeneUhr, piep, restVon, uhrHalt, uhrPlus, uhrWeg, uhren, weckeTon } from '../../lib/bilderbuch/zustand';
  import Knopf from './Knopf.svelte';

  export let mitte = false; // im Kochmodus zwischen den beiden großen Pfeilen

  const UMFANG = 2 * Math.PI * 46;
  let jetzt = Date.now(), takte = 0;
  const abgelaufenSeit = new Map<string, number>();

  const mmss = (s: number) => {
    s = Math.ceil(s);
    const h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60), k = String(s % 60).padStart(2, '0');
    return h ? `${h}:${String(m).padStart(2, '0')}:${k}` : `${m}:${k}`;
  };
  const dauer = (s: number) => {
    const teile = [[Math.floor(s / 3600), 'Stunde', 'Stunden'], [Math.floor((s % 3600) / 60), 'Minute', 'Minuten'], [s % 60, 'Sekunde', 'Sekunden']] as const;
    return teile.filter(([n]) => n).map(([n, e, m]) => `${n} ${n === 1 ? e : m}`).join(' ');
  };

  onMount(() => {
    uhren.lade();
    const takt = setInterval(() => {
      if (!$uhren.length) return;
      jetzt = Date.now();
      takte++;
      for (const u of $uhren) if (restVon(u, jetzt) > 0) abgelaufenSeit.delete(u.id); else if (!abgelaufenSeit.has(u.id)) abgelaufenSeit.set(u.id, jetzt);
      if (takte % 6 === 0 && um && jetzt - (abgelaufenSeit.get(um.id) ?? jetzt) < 45000) piep();
    }, 250);
    addEventListener('pointerdown', weckeTon);
    return () => { clearInterval(takt); removeEventListener('pointerdown', weckeTon); };
  });

  $: um = $uhren.find((u) => restVon(u, jetzt) <= 0);
  $: offen = um ?? $uhren.find((u) => u.id === $offeneUhr);
  $: if ($uhren) jetzt = Date.now();
</script>

<svelte:window on:keydown={(e) => { if (e.key === 'Escape' && !um) offeneUhr.set(null); }} />

{#if $uhren.length}
  <div class="uhren" class:mitte={mitte || $kochtGerade} role="group" aria-label="Laufende Uhren">
    {#each $uhren as u (u.id)}
      {@const rest = restVon(u, jetzt)}
      <button type="button" class="uhr" class:halt={u.ende === null} aria-label="Uhr {u.name}" on:click={() => offeneUhr.set(u.id)}>
        <span class="uhr-rund">
          <svg class="ring" viewBox="0 0 100 100" aria-hidden="true"><circle cx="50" cy="50" r="46" class="bahn" /><circle cx="50" cy="50" r="46" class="rest" stroke-dasharray={UMFANG} stroke-dashoffset={UMFANG * (1 - rest / u.ganz)} /></svg>
          <span class="uhr-bild">{@html svg(u.bild)}</span>
        </span>
        <span class="uhr-zeit">{mmss(rest)}</span>
      </button>
    {/each}
  </div>
{/if}

{#if offen}
  <!-- svelte-ignore a11y-click-events-have-key-events a11y-no-static-element-interactions -->
  <div class="schleier" class:alarm={!!um} on:click|self={() => { if (!um) offeneUhr.set(null); }}>
    <div class="fenster" role={um ? 'alertdialog' : 'dialog'} aria-modal="true" aria-label={um ? 'Uhr abgelaufen' : 'Uhr'}>
      {#if um}
        <span class="gross-bild">{@html svg(um.bild)}</span>
        <h2>{dauer(um.ganz)} um</h2>
      {:else}
        <h2>{mmss(restVon(offen, jetzt))}</h2>
      {/if}
      <p>{offen.name}</p>
      <div class="reihe">
        {#if !um}<Knopf icon={offen.ende === null ? 'los' : 'pause'} name={offen.ende === null ? 'Weiterlaufen' : 'Anhalten'} class="gross" on:click={() => uhrHalt(offen.id)} />{/if}
        <Knopf name="Eine Minute mehr" class="gross" on:click={() => uhrPlus(offen.id, 60)}><b>+1</b></Knopf>
        <Knopf name="Fünf Minuten mehr" class="gross" on:click={() => uhrPlus(offen.id, 300)}><b>+5</b></Knopf>
        <Knopf icon={um ? 'haken' : 'zu'} name={um ? 'Fertig' : 'Uhr entfernen'} class="gross {um ? 'haupt' : ''}" on:click={() => uhrWeg(offen.id)} />
        {#if !um}<Knopf icon="weiter" name="Zurück zum Kochen" class="gross haupt" on:click={() => offeneUhr.set(null)} />{/if}
      </div>
    </div>
  </div>
{/if}

<style>
  /* Eigene Werte, weil die Uhren auch auf den Seiten im alten Stil laufen */
  .uhren, .schleier { --u-flaeche: #fcf8ef; --u-text: #2c1730; --u-linie: #dccfb9; font: 400 20px/1.35 'Hanken Grotesk', system-ui, sans-serif; color: var(--u-text); }
  :global(.dark) .uhren, :global(.dark) .schleier { --u-flaeche: #2d1c36; --u-text: #f8eefb; --u-linie: #4b3656; }
  button { font: inherit; color: inherit; background: none; border: 0; padding: 0; cursor: pointer; }
  .uhren { position: fixed; right: 22px; bottom: 20px; z-index: 20; display: flex; gap: 14px; max-width: calc(100vw - 44px); overflow-x: auto; padding: 4px; }
  .uhren.mitte { right: auto; left: 50%; transform: translateX(-50%); max-width: calc(100vw - 340px); }
  .uhr { border-radius: 16px; display: grid; justify-items: center; gap: 2px; flex: none; }
  .uhr-rund { position: relative; width: 92px; height: 92px; display: grid; place-items: center; border-radius: 50%; background: var(--u-flaeche); }
  .ring { position: absolute; inset: 0; transform: rotate(-90deg); }
  .bahn, .rest { fill: none; stroke-width: 8; }
  .bahn { stroke: var(--u-linie); }
  .rest { stroke: #e0561b; transition: stroke-dashoffset 0.25s linear; }
  .uhr-bild { width: 46px; }
  .uhr-bild :global(svg), .gross-bild :global(svg) { display: block; width: 100%; height: auto; overflow: visible; }
  .uhr-zeit { font: 700 24px/1.1 'Hanken Grotesk', system-ui, sans-serif; font-variant-numeric: tabular-nums; background: var(--u-flaeche); border-radius: 8px; padding: 1px 8px; }
  .halt { opacity: 0.6; }
  .schleier { position: fixed; inset: 0; z-index: 10000; display: grid; place-items: center; padding: 20px; background: rgba(44, 23, 48, 0.55); }
  .fenster { width: min(640px, 100%); max-height: 88vh; overflow: auto; background: var(--u-flaeche); border-radius: 26px; padding: 34px; display: grid; gap: 14px; justify-items: center; text-align: center; }
  h2 { font: 400 38px/1.1 'Young Serif', Georgia, serif; font-variant-numeric: tabular-nums; margin: 0; }
  p { margin: 0; }
  .gross-bild { width: 150px; }
  .reihe { display: flex; flex-wrap: wrap; justify-content: center; gap: 20px; padding-top: 8px; }
  .reihe :global(.kn) { display: inline-grid; place-items: center; position: relative; width: 84px; height: 84px; border-radius: 50%; border: 3px solid currentColor; }
  .reihe :global(.kn.haupt) { background: var(--u-text); color: var(--u-flaeche); border-color: var(--u-text); }
  .reihe :global(.ic) { width: 42px; height: 42px; fill: none; stroke: currentColor; stroke-width: 2; stroke-linecap: round; stroke-linejoin: round; }
  .reihe b { font-size: 27px; font-weight: 700; }
  .alarm { background: #e0561b; animation: blitz 1s steps(2, jump-none) 12; }
  @keyframes blitz { to { background: #f3b52e; } }
  @media (max-width: 760px) {
    .uhren.mitte { max-width: calc(100vw - 210px); }
    .uhr-rund { width: 70px; height: 70px; } .uhr-bild { width: 34px; } .uhr-zeit { font-size: 19px; }
    .fenster { padding: 24px 20px; } .reihe { gap: 12px; } .reihe :global(.kn) { width: 68px; height: 68px; } .reihe :global(.ic) { width: 34px; height: 34px; }
  }
  @media (prefers-reduced-motion: reduce) { .alarm { animation: none; } .rest { transition: none; } }
</style>
