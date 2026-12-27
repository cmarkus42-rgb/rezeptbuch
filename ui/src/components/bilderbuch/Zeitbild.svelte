<script lang="ts">
  import { createEventDispatcher } from 'svelte';
  import { nach, spanne, uhrzeit, zeitbild, type Geplantes, type Tag } from '../../lib/bilderbuch/ablauf';
  import { svg } from '../../lib/bilderbuch/rezept';
  import { ICON } from '../../lib/bilderbuch/symbole.js';

  export let tag: Tag;
  export let l: Geplantes[];
  export let breite: number;
  export let mitZutaten: boolean;
  export let serviert: number[]; // Uhrzeit je Gang
  export let gaenge: { name: string; bild: string; stil: string }[];
  export let wahl: string | null;
  export let heute: boolean;
  const melde = createEventDispatcher<{ waehle: string; ziehe: { id: string; minuten: number; tag: number | null } }>();

  $: b = zeitbild(tag, l, breite, mitZutaten, serviert);
  $: kette = (() => {
    const k = new Set<string>(), von = tag.l.find((x) => x.id === wahl);
    if (!von) return k;
    const auf = (id: string) => { k.add(id); l.find((x) => x.id === id)?.vor.forEach(auf); };
    auf(von.id);
    for (let x = nach(l, von); x; x = nach(l, x)) k.add(x.id);
    return k;
  })();
  const jetzt = new Date().getHours() * 60 + new Date().getMinutes();
  const essen = Math.min(...serviert);
  const davor = (m: number) => (!tag.t && m < essen ? `${spanne(essen - m)} vorher` : '');

  // Ziehen: seitlich ändert die Zeit, auf einen anderen Tag den Tag
  let griff: { id: string; x: number; y: number; dx: number; dy: number; zog: boolean } | null = null, gezogen = false;
  const zielTag = (e: PointerEvent) => document.elementsFromPoint(e.clientX, e.clientY).find((x) => x instanceof HTMLElement && x.dataset.tag)?.closest<HTMLElement>('[data-tag]') ?? null;
  const markiere = (e: HTMLElement | null) => document.querySelectorAll('[data-tag].ziel').forEach((x) => { if (x !== e) x.classList.remove('ziel'); });
  function greife(e: PointerEvent, x: Geplantes) { gezogen = false; if (!x.warm && e.button === 0) griff = { id: x.id, x: e.clientX, y: e.clientY, dx: 0, dy: 0, zog: false }; }
  function bewege(e: PointerEvent) {
    if (!griff) return;
    const dx = e.clientX - griff.x, dy = e.clientY - griff.y;
    griff = { ...griff, dx, dy, zog: griff.zog || Math.hypot(dx, dy) > 8 };
    if (!griff.zog) return;
    const z = zielTag(e), fremd = z && +z.dataset.tag! !== tag.t ? z : null;
    markiere(fremd); fremd?.classList.add('ziel');
  }
  function lasse(e: PointerEvent) {
    const g = griff;
    griff = null; markiere(null);
    if (!g?.zog) return;
    gezogen = true;
    if (e.type !== 'pointerup') return;
    const z = zielTag(e), t = z ? +z.dataset.tag! : null;
    melde('ziehe', { id: g.id, minuten: g.dx / b.pm, tag: t !== null && t !== tag.t ? t : null });
  }
</script>

<svelte:window on:pointermove={bewege} on:pointerup={lasse} on:pointercancel={lasse} />

<div class="zb" data-tag={tag.t}>
  <div class="zb-kopf" style="width:{b.kopf}px;height:{b.hoehe}px">
    {#each b.spuren as s (s.gang)}<div class="zb-gang" style={gaenge[s.gang].stil}><span style="top:{s.y}px;height:{s.h - 6}px">{@html svg(gaenge[s.gang].bild)}<small>{gaenge[s.gang].name}</small></span></div>{/each}
    <span class="zb-mittel" style="top:{b.H + 6}px" title="Deine Hände"><svg class="ic" viewBox="0 0 24 24" aria-hidden="true"><path d={ICON.hand} /></svg></span>
    {#if b.heiss.length}<span class="zb-mittel" style="top:{b.H + 46}px" title="Ofen"><svg class="ic" viewBox="0 0 24 24" aria-hidden="true"><path d={ICON.ofen} /></svg></span>{/if}
  </div>
  <div class="zb-roll">
    <div class="zb-feld" style="width:{b.W}px;height:{b.hoehe}px">
      {#each b.stunden as s (s.m)}<div class="zb-std" class:halb={s.m % 60} style="left:{s.x}px">{#if s.text}<span>{s.text}{#if davor(s.m)}<small>{davor(s.m)}</small>{/if}</span>{/if}</div>{/each}
      {#each b.spuren as s (s.gang)}<div class="zb-spur" style={gaenge[s.gang].stil}><i style="top:{s.y}px;height:{s.h - 6}px"></i></div>{/each}
      <svg class="zb-linien" width={b.W} height={b.H} aria-hidden="true">{#each b.linien as x (x.von)}<path class:kette={kette.has(x.von) && kette.has(x.zu)} style={gaenge[x.gang].stil} d={x.d} />{/each}</svg>
      {#each tag.l as x (x.id)}
        {@const p = b.pos.get(x.id)}
        {#if p}
          <button type="button" class="bs" class:an={x.id === wahl} class:fern={kette.size && !kette.has(x.id)} class:warnt={x.zuLang} class:zieht={griff?.zog && griff.id === x.id}
            style="{gaenge[x.gang].stil};--zug:translate({griff?.id === x.id ? griff.dx : 0}px,{griff?.id === x.id ? griff.dy : 0}px)" aria-pressed={x.id === wahl}
            aria-label="{uhrzeit(x.start)} {x.titel}, {spanne(x.dauer)}, für {gaenge[x.gang].name}" on:pointerdown={(e) => greife(e, x)} on:dragstart|preventDefault
            on:click={() => { if (gezogen) gezogen = false; else melde('waehle', x.id); }}>
            <span class="bs-t" style="left:{p.a}px;top:{p.y - 37}px">{#if x.fest}<svg class="ic" viewBox="0 0 24 24" aria-hidden="true"><path d={ICON.nadel} /></svg>{/if}{x.titel}</span>
            <span class="bs-b" style="left:{p.a}px;top:{p.y - 12}px;width:{Math.max(6, p.e - p.a)}px"><i style="width:{(x.aktiv / x.dauer) * 100}%"></i></span>
            <span class="bs-e" class:schluss={x.schluss} style="left:{p.e - 6}px;top:{p.y - 19}px">{#if x.schluss}<svg class="ic" viewBox="0 0 24 24" aria-hidden="true"><path d={ICON.glocke} /></svg>{:else}{@html svg(x.bild)}{/if}</span>
            {#if p.teile.length}<span class="bs-z" style="left:{p.a}px;top:{p.y + 19}px">{#each p.teile as t}<span title={t.name}>{@html svg(t.bild)}{#if t.kuehl}<svg class="ic" viewBox="0 0 24 24" aria-hidden="true"><path d={ICON.kuehl} /></svg>{/if}{#if t.menge}<b>{t.menge}</b>{/if}</span>{/each}</span>{/if}
          </button>
        {/if}
      {/each}
      <div class="zb-hand" style="top:{b.H + 8}px">
        {#each tag.l as x (x.id)}<i style="left:{b.px(x.start)}px;width:{x.aktiv * b.pm}px"></i>{/each}
        {#each b.tisch as t}<b style="left:{t.x}px;width:{t.w}px" title="Am Tisch"><svg class="ic" viewBox="0 0 24 24" aria-hidden="true"><path d={ICON.haupt} /></svg></b>{/each}
      </div>
      {#if b.heiss.length}<div class="zb-ofen" style="top:{b.H + 48}px">
        {#each b.heiss as o}{#if o.vor}<i class="vorheizen" style="left:{o.x - o.vor}px;width:{o.vor}px"></i>{/if}<i style="left:{o.x}px;width:{o.w}px"></i>{/each}
        {#each b.heiss as o}{#if o.grad}<b style="left:{o.x + 6}px">{o.grad}°</b>{/if}{/each}
      </div>{/if}
      {#if heute && jetzt > b.von && jetzt < b.bis}<div class="zb-jetzt" style="left:{b.px(jetzt)}px"></div>{/if}
    </div>
  </div>
</div>
