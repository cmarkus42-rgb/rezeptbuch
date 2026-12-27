<script lang="ts">
  import { onMount } from 'svelte';
  import { ICON } from '../../lib/bilderbuch/symbole.js';
  import type { Recipe } from '../../lib/pocketbase';
  import { DAUER, bildVon, darsteller, dauer, kurz, menge, schritte, stillleben, svg, titelTeile, type Bilder } from '../../lib/bilderbuch/rezept';
  import { fuerPersonen } from '../../lib/bilderbuch/einkauf';
  import { aufZettel, ladeEinkauf, plane, plus, posten, tagText, vomZettel } from '../../lib/bilderbuch/mein';
  import { pb } from '../../lib/pocketbase';
  import { FACH_VON, tagName } from '../../lib/bilderbuch/tags';
  import { abgehakt, namenZeigen, portionen } from '../../lib/bilderbuch/zustand';
  import DeleteButton from '../DeleteButton.svelte';
  import LoginButton from '../LoginButton.svelte';
  import TagManager from '../TagManager.svelte';
  import { letzteFassung, wann, werWar, type Fassung } from '../../lib/bilderbuch/fassungen';
  import Dauer from './Dauer.svelte';
  import Fassungen from './Fassungen.svelte';
  import { kapitelName } from '../../lib/bilderbuch/schule';
  import Lehre from './Lehre.svelte';
  import Knopf from './Knopf.svelte';
  import type { Naehrwerte as Werte } from '../../lib/bilderbuch/naehrwerte';
  import Naehrwerte from './Naehrwerte.svelte';
  import Notizen from './Notizen.svelte';
  import Recherche from './Recherche.svelte';
  import SchrittText from './SchrittText.svelte';
  import TechnikText from './TechnikText.svelte';
  import SchrittZutaten from './SchrittZutaten.svelte';

  export let rezept: Recipe;
  export let bilder: Bilder;
  export let foto = '';
  export let naehr: Werte | null = null;

  let zuletzt: Fassung | null = null, fassungenOffen = false, rechercheOffen = false, notizStand = 0;
  async function merke(text: string) {
    await pb.collection('notizen').create({ rezept: rezept.id, autor: pb.authStore.model?.id, text, geteilt: false });
    notizStand++;
  }
  let naehrOffen = false, dunkel = false, angemeldet = false, wochenwahl = false, arbeitet = false, hinweis: { text: string; href?: string; wort?: string } | null = null;
  const basis = rezept.portionen || 4, [haupt, unter] = titelTeile(rezept.titel), lang = dauer(rezept.tags);
  $: tags = (rezept.tags ?? []).filter((t) => t in FACH_VON);
  const fleischlos = (rezept.tags ?? []).some((t) => t === 'vegetarisch' || t === 'vegan');

  onMount(() => {
    portionen.lade(); abgehakt.lade(); namenZeigen.lade();
    dunkel = document.documentElement.classList.contains('dark');
    angemeldet = pb.authStore.isValid;
    void ladeEinkauf();
    if (angemeldet) letzteFassung(rezept.id).then((f) => (zuletzt = f), () => {});
  });
  let alleTags = rezept.tags ?? [];
  $: rezept.tags = alleTags;
  $: p = $portionen[rezept.id] || basis;
  $: f = p / basis;
  $: alleSchritte = schritte(rezept, bilder, f);
  $: imKorb = $posten.some((x) => x.quelle === `rezept:${rezept.id}`);

  const naechste = Array.from({ length: 8 }, (_, i) => { const d = plus(new Date(), i); return { k: tagText(d), name: i === 0 ? 'Heute' : i === 1 ? 'Morgen' : d.toLocaleDateString('de-DE', { weekday: 'long' }), datum: d.toLocaleDateString('de-DE', { day: 'numeric', month: 'long' }) }; });
  const ANMELDEN = { text: 'Einkaufszettel und Wochenplan gehören zu deinem Konto.', href: '/ich', wort: 'Anmelden' };
  async function korb() {
    if (!angemeldet) { hinweis = ANMELDEN; return; }
    if (arbeitet) return;
    arbeitet = true;
    try {
      if (imKorb) { await vomZettel((x) => x.quelle === `rezept:${rezept.id}`); hinweis = { text: 'Vom Einkaufszettel genommen.' }; }
      else { await aufZettel(fuerPersonen(rezept.zutaten ?? [], f), `rezept:${rezept.id}`, haupt); hinweis = { text: `Für ${p} ${p === 1 ? 'Person' : 'Personen'} auf dem Einkaufszettel.`, href: '/einkauf', wort: 'Ansehen' }; }
    } catch { hinweis = { text: 'Das hat nicht geklappt. Bitte noch einmal versuchen.' }; }
    arbeitet = false;
  }
  async function einplanen(t: (typeof naechste)[number]) {
    wochenwahl = false;
    try { await plane(t.k, rezept.id, p); hinweis = { text: `Eingeplant: ${t.name}, ${t.datum}.`, href: '/woche', wort: 'Woche ansehen' }; } catch { hinweis = { text: 'Das Einplanen hat nicht geklappt. Bitte noch einmal versuchen.' }; }
  }

  const personen = (d: number) => portionen.update((x) => ({ ...x, [rezept.id]: Math.min(40, Math.max(1, p + d)) }));
  const hake = (i: number) => abgehakt.update((x) => { const k = `${rezept.id}:${i}`, neu = { ...x }; if (neu[k]) delete neu[k]; else neu[k] = true; return neu; });
  function hell() {
    dunkel = document.documentElement.classList.toggle('dark');
    localStorage.setItem('theme', dunkel ? 'dark' : 'light');
  }
  const quelle = (() => { try { return rezept.quell_url ? new URL(rezept.quell_url) : null; } catch { return null; } })();
</script>

<svelte:window on:keydown={(e) => { if (e.key === 'Escape') wochenwahl = false; }} />

<div class="a-rezept" class:namen={$namenZeigen}>
  <section class="a-bild">
    <div class="a-bild-o"><Knopf icon="zurueck" name={rezept.kapitel ? 'Kochschule' : 'Alle Rezepte'} href={rezept.kapitel ? `/kochschule#${rezept.kapitel}` : '/'} /><Knopf icon="frage" name="Erklärungen" class="hilfe-kn" /></div>
    {@html stillleben(darsteller(rezept, bilder))}
    <div class="a-titel">
      {#if rezept.kapitel}<a class="a-kapitel" href="/kochschule#{rezept.kapitel}">{kapitelName(rezept.kapitel)}</a>{/if}
      <h1>{haupt}</h1>
      {#if unter}<p>{unter}</p>{/if}
      {#if rezept.lehre?.kurz}<p>{rezept.lehre.kurz}</p>{/if}
      <ul class="angaben">
        {#if lang}<li title="Dauer: {DAUER[lang]}"><Dauer stufe={lang} /><span>{DAUER[lang]}</span></li>{/if}
        {#if naehr}<li><button type="button" class="a-kcal" title="Nährwerte je Portion" aria-haspopup="dialog" on:click={() => (naehrOffen = true)}><svg class="ic" viewBox="0 0 24 24" aria-hidden="true"><path d={ICON.flamme} /></svg><span>{rezept.kalorien || `≈ ${Math.round(naehr.je.kcal / 10) * 10}`}<small>&nbsp;kcal</small></span></button></li>
        {:else if rezept.kalorien}<li title="Kalorien je Portion"><svg class="ic" viewBox="0 0 24 24" aria-hidden="true"><path d={ICON.flamme} /></svg><span>{rezept.kalorien}<small>&nbsp;kcal</small></span></li>{/if}
        {#if fleischlos}<li title="Ohne Fleisch"><svg class="ic" viewBox="0 0 24 24" aria-hidden="true"><path d={ICON.blatt} /></svg><span class="nurvor">ohne Fleisch</span></li>{/if}
      </ul>
      {#if tags.length}<ul class="a-tags" aria-label="Tags">{#each tags as t}<li><a href="/?tag={t}">{tagName(t)}</a></li>{/each}</ul>{/if}
    </div>
    {#if rezept.schritte?.length}<Knopf icon="kochen" name="Kochen" class="a-los" href="/rezept/{rezept.id}/kochansicht" />{/if}
  </section>

  <section class="a-blatt">
    <div class="a-leiste">
      <div class="personen" role="group" aria-label="Portionen">
        <Knopf icon="minus" name="Weniger" on:click={() => personen(-1)} />
        <output aria-live="polite"><svg class="ic" viewBox="0 0 24 24" aria-hidden="true"><path d={ICON.leute} /></svg><b>{p}</b></output>
        <Knopf icon="plus" name="Mehr" on:click={() => personen(1)} />
      </div>
      <span class="luft"></span>
      <Knopf icon="korb" name={imKorb ? 'Vom Einkaufszettel nehmen' : 'Auf den Einkaufszettel'} an={imKorb} on:click={korb} />
      <Knopf icon="woche" name="Einplanen" on:click={() => { if (angemeldet) wochenwahl = true; else hinweis = ANMELDEN; }} />
      <Knopf icon="birne" name="Raffinessen" on:click={() => (rechercheOffen = true)} />
      <Knopf icon="stift" name="Bearbeiten" href="/rezept/{rezept.id}/bearbeiten" />
      <Knopf icon={dunkel ? 'sonne' : 'mond'} name={dunkel ? 'Hell' : 'Dunkel'} on:click={hell} />
    </div>

    {#if hinweis}<p class="a-hinweis" role="status">{hinweis.text}{#if hinweis.href}{' '}<a href={hinweis.href}>{hinweis.wort}</a>{/if}</p>{/if}

    <ul class="a-zutaten">
      {#each rezept.zutaten ?? [] as z, i}
        {@const weg = !!$abgehakt[`${rezept.id}:${i}`]}
        <li><button type="button" class:weg aria-pressed={weg} title={z.zutat} on:click={() => hake(i)}>{@html svg(bildVon(z.zutat, bilder))}<b>{menge(z.menge, z.einheit, f)}</b><span>{kurz(z.zutat)}</span></button></li>
      {/each}
    </ul>

    {#if foto}<img class="a-foto" src={foto} alt={rezept.titel} />{/if}

    {#key notizStand}<Notizen rezeptId={rezept.id} begriffe={(rezept.zutaten ?? []).map((z) => kurz(z.zutat))} />{/key}

    {#if rezept.lehre}<Lehre lehre={rezept.lehre} arten={['kern']} />{/if}

    <ol class="a-schritte">
      {#each alleSchritte as s, i}
        <li>
          <span>{i + 1}</span>
          <div>
            {#if s.kopf}<h2><TechnikText text={s.kopf} /></h2>{/if}
            {#if s.zutaten.length}<SchrittZutaten schritt={s} faktor={f} class="a-dazu" />{/if}
            <p><SchrittText schritt={s} nr={i} rezeptId={rezept.id} titel={haupt} /></p>
          </div>
        </li>
      {/each}
    </ol>

    {#if rezept.lehre}<Lehre lehre={rezept.lehre} arten={['zeichen', 'rettung', 'weiter', 'vorrat']} quellen />{/if}

    <footer class="a-fuss">
      <TagManager rezeptId={rezept.id} bind:tags={alleTags} bind:stand={rezept.updated} />
      <div class="a-fuss-u">
        {#if quelle}<a href={quelle.href} rel="noopener noreferrer" target="_blank">{quelle.hostname.replace(/^www\./, '')}</a>{/if}
        {#if angemeldet}<button type="button" class="text-kn" aria-haspopup="dialog" on:click={() => (fassungenOffen = true)}>{zuletzt && werWar(zuletzt) ? `Geändert von ${werWar(zuletzt)}` : 'Fassungen'}</button>{/if}
        <span class="luft"></span>
        {#if angemeldet}<a class="text-kn" href="/melden?art=fehler&seite=/rezept/{rezept.id}">Fehler melden</a>{/if}
        <DeleteButton rezeptId={rezept.id} />
        <LoginButton />
      </div>
    </footer>
  </section>
</div>

{#if rechercheOffen}<Recherche gericht={haupt} zutaten={(rezept.zutaten ?? []).map((z) => z.zutat)} {bilder} merke={angemeldet ? merke : null} on:zu={() => (rechercheOffen = false)} />{/if}
{#if fassungenOffen}<Fassungen {rezept} on:zu={() => (fassungenOffen = false)} />{/if}
{#if naehrOffen && naehr}<Naehrwerte n={naehr} angegeben={rezept.kalorien} ohnePortionen={!rezept.portionen} on:zu={() => (naehrOffen = false)} />{/if}

{#if wochenwahl}
  <!-- svelte-ignore a11y-click-events-have-key-events a11y-no-static-element-interactions -->
  <div class="schleier" on:click|self={() => (wochenwahl = false)}>
    <div class="fenster" role="dialog" aria-modal="true" aria-label="Einplanen">
      <Knopf icon="zu" name="Schließen" class="schliess klein" on:click={() => (wochenwahl = false)} />
      <h2>Wann kochst du das?</h2>
      <ul class="w-wann">{#each naechste as t (t.k)}<li><button type="button" on:click={() => einplanen(t)}>{t.name}<small>{t.datum}</small></button></li>{/each}</ul>
    </div>
  </div>
{/if}
