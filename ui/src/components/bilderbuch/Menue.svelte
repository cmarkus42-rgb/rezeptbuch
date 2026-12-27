<script lang="ts">
  import { onMount } from 'svelte';
  import type { Gang, Menue } from '../../lib/menue';
  import { fuerPersonen } from '../../lib/bilderbuch/einkauf';
  import { aufZettel, ladeEinkauf, posten, vomZettel } from '../../lib/bilderbuch/mein';
  import { darsteller, farbe, stillleben, titelTeile, type Bilder } from '../../lib/bilderbuch/rezept';
  import { ICON } from '../../lib/bilderbuch/symbole.js';
  import { namenZeigen, portionen } from '../../lib/bilderbuch/zustand';
  import { pb } from '../../lib/pocketbase';
  import Knopf from './Knopf.svelte';
  import Kopf from './Kopf.svelte';

  export let menue: Menue;
  export let gaenge: Gang[];
  export let bilder: Bilder;

  const quelle = `menue:${menue.id}`;
  let angemeldet = false, arbeitet = false, hinweis: { text: string; href?: string; wort?: string } | null = null;
  $: p = $portionen[quelle] || menue.personen || 4;
  $: imKorb = $posten.some((x) => x.quelle === quelle);
  onMount(() => { portionen.lade(); namenZeigen.lade(); angemeldet = pb.authStore.isValid; void ladeEinkauf(); });

  const personen = (d: number) => portionen.update((x) => ({ ...x, [quelle]: Math.min(40, Math.max(1, p + d)) }));
  async function korb() {
    if (!angemeldet) { hinweis = { text: 'Der Einkaufszettel gehört zu deinem Konto.', href: '/ich', wort: 'Anmelden' }; return; }
    if (arbeitet) return;
    arbeitet = true;
    try {
      if (imKorb) { await vomZettel((x) => x.quelle === quelle); hinweis = { text: 'Vom Einkaufszettel genommen.' }; }
      else {
        await aufZettel(gaenge.flatMap(({ rezept: r }) => (r ? fuerPersonen(r.zutaten ?? [], p / (r.portionen || 4)) : [])), quelle, menue.titel);
        hinweis = { text: `Alle Gänge für ${p} ${p === 1 ? 'Person' : 'Personen'} auf dem Einkaufszettel.`, href: '/einkauf', wort: 'Ansehen' };
      }
    } catch { hinweis = { text: 'Das hat nicht geklappt. Bitte noch einmal versuchen.' }; }
    arbeitet = false;
  }
</script>

<div class="e-seite z-seite" class:namen={$namenZeigen}>
  <Kopf titel={menue.titel} zurueck="/menue" />
  <div class="m-leiste">
    <Knopf icon="minus" name="Weniger Personen" class="ton" on:click={() => personen(-1)} />
    <span class="m-zahl" aria-label="{p} Personen"><svg class="ic" viewBox="0 0 24 24" aria-hidden="true"><path d={ICON.leute} /></svg>{p}</span>
    <Knopf icon="plus" name="Mehr Personen" class="ton" on:click={() => personen(1)} />
    <span class="luft"></span>
    <Knopf icon="korb" name={imKorb ? 'Vom Einkaufszettel nehmen' : 'Alle Gänge auf den Einkaufszettel'} an={imKorb} on:click={korb} />
    <a class="text-kn haupt m-ablauf" href="/menue/{menue.id}/ablauf"><svg class="ic" viewBox="0 0 24 24" aria-hidden="true"><path d={ICON.ablauf} /></svg>Ablauf planen</a>
  </div>
  {#if hinweis}<p class="a-hinweis m-hinweis" role="status">{hinweis.text}{#if hinweis.href}{' '}<a href={hinweis.href}>{hinweis.wort}</a>{/if}</p>{/if}
  <ol class="m-gaenge">
    {#each gaenge as { gang, rezept }}
      <li>
        <h2>{gang}</h2>
        {#if rezept}
          {@const [haupt, unter] = titelTeile(rezept.titel)}
          <a class="karte" href="/rezept/{rezept.id}" style={farbe(rezept.id, rezept.kapitel)}>{@html stillleben(darsteller(rezept, bilder))}<strong>{haupt}</strong><span>{unter}</span></a>
        {:else}<p class="leer">Dieses Rezept gibt es nicht mehr.</p>{/if}
      </li>
    {/each}
  </ol>
  {#if menue.notizen}<section class="m-notizen"><h2>Notizen</h2><p>{menue.notizen}</p></section>{/if}
</div>
