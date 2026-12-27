<script lang="ts">
  import { onMount } from 'svelte';
  import type { Ergebnis } from '../../lib/bilderbuch/auswahl';
  import { fuerPersonen } from '../../lib/bilderbuch/einkauf';
  import { aufZettel, ladeEinkauf, ladePlan, montag, plane, planWeg, plus, posten, skaliere, tagText, vomZettel, type Geplant } from '../../lib/bilderbuch/mein';
  import { darsteller, svg, titelTeile, type Bilder } from '../../lib/bilderbuch/rezept';
  import { ICON } from '../../lib/bilderbuch/symbole.js';
  import { ladeBilder } from '../../lib/bilderbuch/woerterbuch';
  import { ausweis, pb } from '../../lib/pocketbase';
  import LoginButton from '../LoginButton.svelte';
  import Knopf from './Knopf.svelte';
  import Kopf from './Kopf.svelte';

  let bereit = false, angemeldet = false, start = new Date(), plan: Geplant[] = [], menues: { id: string; datum: string; menue: string; expand?: { menue?: { titel: string } } }[] = [], bilder: Bilder = {}, fehler = '', meldung = '';
  let wahl: string | null = null, q = '', treffer: Ergebnis['karten'] = [], takt: ReturnType<typeof setTimeout>, laedtZettel = false;

  const heute = tagText(new Date());
  $: tage = Array.from({ length: 7 }, (_, i) => { const d = plus(montag(start), i); return { k: tagText(d), name: d.toLocaleDateString('de-DE', { weekday: 'long' }), datum: d.toLocaleDateString('de-DE', { day: 'numeric', month: 'long' }) }; });
  $: dieseWoche = tage.some((t) => t.k === heute);
  $: aufDemZettel = new Set($posten.map((p) => p.quelle));
  // Steht das Rezept schon für sich auf dem Zettel, gilt damit der erste geplante Tag als versorgt
  $: versorgt = plan.filter((p, i) => aufDemZettel.has(`rezept:${p.rezept}`) && plan.findIndex((x) => x.rezept === p.rezept && x.tag >= heute) === i);
  $: fehlen = plan.filter((p) => p.tag >= heute && p.expand?.rezept && !aufDemZettel.has(`plan:${p.id}`) && !versorgt.includes(p));

  async function lade() {
    angemeldet = pb.authStore.isValid;
    if (angemeldet) {
      try {
        [plan, menues] = await Promise.all([ladePlan(tage[0].k, tage[6].k), pb.collection('ablauf').getFullList<(typeof menues)[number]>({ filter: pb.filter('datum >= {:von} && datum <= {:bis}', { von: tage[0].k, bis: tage[6].k }), expand: 'menue', fields: 'id,datum,menue,expand.menue.titel', requestKey: null })]); fehler = '';
        bilder = await ladeBilder(plan.flatMap((p) => p.expand?.rezept?.zutaten ?? []));
      } catch { fehler = 'Der Plan ist gerade nicht erreichbar.'; }
    }
    bereit = true;
  }
  onMount(() => { void lade(); void ladeEinkauf(); return pb.authStore.onChange(() => { void lade(); void ladeEinkauf(); }); });
  const blaettre = async (d: number) => { start = plus(start, d * 7); plan = []; menues = []; await Promise.resolve(); await lade(); };

  async function suche() {
    const a = await fetch(`/sammlung.json?q=${encodeURIComponent(q)}`, { headers: ausweis() }).catch(() => null);
    if (a?.ok) treffer = ((await a.json()) as Ergebnis).karten;
  }
  const oeffne = (tag: string) => { wahl = tag; q = ''; void suche(); };
  async function waehle(id: string) {
    const tag = wahl!; wahl = null;
    try {
      const r = await pb.collection('recipes').getOne<{ portionen: number }>(id, { fields: 'portionen', requestKey: null });
      await plane(tag, id, r.portionen || 4); await lade();
    } catch { fehler = 'Das Rezept ließ sich nicht einplanen. Bitte noch einmal versuchen.'; }
  }
  async function entferne(id: string) { try { await planWeg(id); plan = plan.filter((p) => p.id !== id); await vomZettel((p) => p.quelle === `plan:${id}`); } catch { fehler = 'Das ließ sich nicht entfernen. Bitte noch einmal versuchen.'; } }
  let kette = Promise.resolve(); // schnelles Tippen: eins nach dem anderen
  function personen(p: Geplant, d: number) {
    const alt = p.personen, neu = Math.min(40, Math.max(1, alt + d));
    if (neu === alt) return;
    p.personen = neu; plan = plan;
    kette = kette.then(async () => {
      try { await pb.collection('plan').update(p.id, { personen: neu }, { requestKey: null }); await skaliere(`plan:${p.id}`, neu / alt); } catch { fehler = 'Die Personenzahl ist nicht gespeichert. Bitte lade die Seite neu.'; }
    });
  }
  async function einkaufen() {
    laedtZettel = true; fehler = ''; await kette; const anzahl = fehlen.length;
    try {
      for (const p of fehlen) { const r = p.expand!.rezept!; await aufZettel(fuerPersonen(r.zutaten, p.personen / (r.portionen || 4)), `plan:${p.id}`, `${titelTeile(r.titel)[0]} (${new Date(`${p.tag}T12:00`).toLocaleDateString('de-DE', { weekday: 'long' })})`); }
      meldung = `${anzahl} ${anzahl === 1 ? 'Gericht steht' : 'Gerichte stehen'} auf dem Zettel.`;
    } catch { fehler = 'Der Einkauf ist nur teilweise übernommen. Tippe noch einmal darauf, der Rest folgt.'; }
    laedtZettel = false;
  }
</script>

<svelte:window on:keydown={(e) => { if (e.key === 'Escape') wahl = null; }} />

<div class="e-seite">
  <Kopf titel={dieseWoche ? 'Diese Woche' : `Ab ${tage[0].datum}`}>
    <Knopf icon="hoch" name="Woche davor" on:click={() => blaettre(-1)} /><Knopf icon="runter" name="Woche danach" on:click={() => blaettre(1)} />
  </Kopf>
  {#if !bereit}<p class="leer">Einen Moment …</p>
  {:else if !angemeldet}<div class="leer"><p>Melde dich an, um deine Woche zu planen. Deinen Plan siehst nur du.</p><LoginButton /></div>
  {:else}
    {#if fehler}<p class="n-fehler" role="alert">{fehler}</p>{/if}
    <ol class="w-tage">
      {#each tage as t (t.k)}
        <li class:heute={t.k === heute} class:vorbei={t.k < heute}>
          <span class="w-tag">{t.name}<small>{t.datum}</small></span>
          <ul>
            {#each menues.filter((m) => m.datum === t.k) as m (m.id)}<li><a href="/menue/{m.menue}/ablauf"><svg class="ic" viewBox="0 0 24 24" aria-hidden="true"><path d={ICON.ablauf} /></svg><span>{m.expand?.menue?.titel}</span></a></li>{/each}
            {#each plan.filter((p) => p.tag === t.k && p.expand?.rezept) as p (p.id)}
              {@const r = p.expand?.rezept}
              {#if r}
                <li>
                  <a href="/rezept/{r.id}">{@html svg(darsteller(r, bilder, 1)[0] ?? 'teller')}<span>{titelTeile(r.titel)[0]}</span></a>
                  <span class="w-kn"><Knopf icon="minus" name="Weniger Personen" class="klein" on:click={() => personen(p, -1)} /><b aria-label="{p.personen} Personen">{p.personen}</b><Knopf icon="plus" name="Mehr Personen" class="klein" on:click={() => personen(p, 1)} /><Knopf icon="zu" name="Aus dem Plan nehmen" class="klein" on:click={() => entferne(p.id)} /></span>
                </li>
              {/if}
            {/each}
          </ul>
          <Knopf icon="plus" name="Rezept für {t.name}" on:click={() => oeffne(t.k)} />
        </li>
      {/each}
    </ol>
    <div class="n-los w-los">
      {#if fehlen.length}<button type="button" class="text-kn haupt" disabled={laedtZettel} on:click={einkaufen}>{fehlen.length === 1 ? 'Ein Gericht' : `${fehlen.length} Gerichte`} auf den Einkaufszettel</button>{/if}
      <a class="text-kn" href="/einkauf">Zum Einkaufszettel</a>
      {#if meldung}<span role="status">{meldung}</span>{/if}
    </div>
  {/if}
</div>

{#if wahl}
  <!-- svelte-ignore a11y-click-events-have-key-events a11y-no-static-element-interactions -->
  <div class="schleier" on:click|self={() => (wahl = null)}>
    <div class="fenster w-wahl" role="dialog" aria-modal="true" aria-label="Rezept einplanen">
      <Knopf icon="zu" name="Schließen" class="schliess klein" on:click={() => (wahl = null)} />
      <!-- svelte-ignore a11y-autofocus -->
      <div class="suchfeld"><input type="search" autofocus bind:value={q} on:input={() => { clearTimeout(takt); takt = setTimeout(suche, 180); }} placeholder="Gericht, Zutat oder Tag" aria-label="Rezept suchen" /></div>
      <ul>{#each treffer as k (k.id)}<li><button type="button" on:click={() => waehle(k.id)}>{@html svg(k.bilder[0] ?? 'teller')}<span>{k.haupt}</span></button></li>{:else}<li class="leer">Dazu passt noch kein Rezept.</li>{/each}</ul>
    </div>
  </div>
{/if}
