<script lang="ts">
  import { onMount } from 'svelte';
  import { ICON } from '../../lib/bilderbuch/symbole.js';
  import { worteVon, type Anfrage, type Ergebnis } from '../../lib/bilderbuch/auswahl';
  import { findeTechniken, offeneTechnik, suchbar } from '../../lib/bilderbuch/techniken';
  import { DAUER, farbe, stillleben, svg } from '../../lib/bilderbuch/rezept';
  import { FACH, FACH_VON, TAG_BILD, tagName } from '../../lib/bilderbuch/tags';
  import { ladeEinkauf, posten } from '../../lib/bilderbuch/mein';
  import { ausweis } from '../../lib/pocketbase';
  import { namenZeigen } from '../../lib/bilderbuch/zustand';
  import Dauer from './Dauer.svelte';
  import Knopf from './Knopf.svelte';

  export let erstes: Ergebnis;

  let e = erstes, karten = erstes.karten, q = erstes.anfrage.q, bis = erstes.anfrage.seite;
  let fach: string | null = null, laedt = false, fehler = !!erstes.fehler;
  let lauf = 0, takt: ReturnType<typeof setTimeout>;

  $: gewaehlt = e.anfrage.tags;
  $: handgriffe = q.trim() ? findeTechniken($suchbar, worteVon(q)) : [];
  $: offen = $posten.filter((p) => !p.erledigt).length;
  $: imFach = (id: string) => gewaehlt.filter((t) => FACH_VON[t] === id).length;
  /** Tags eines Fachs: gewählte und solche mit Treffern, die häufigsten zuerst. */
  $: tagsVon = (f: (typeof FACH)[number]) => f.tags.filter((t) => e.zahlen[t] || gewaehlt.includes(t)).sort((a, b) => (e.zahlen[b] ?? 0) - (e.zahlen[a] ?? 0));

  function adresse(a: Partial<Anfrage>): string {
    const voll = { ...e.anfrage, q, seite: 1, ...a }, p = new URLSearchParams();
    if (voll.q.trim()) p.set('q', voll.q.trim());
    for (const t of voll.tags) p.append('tag', t);
    if (voll.seite > 1) p.set('seite', String(voll.seite));
    return p.size ? `/?${p}` : '/';
  }
  const mit = (t: string) => adresse({ tags: gewaehlt.includes(t) ? gewaehlt.filter((x) => x !== t) : [...gewaehlt, t] });

  /** Holt ein Ergebnis; mehr = weitere Karten anhängen statt neu anfangen. */
  async function hole(ziel: string, art: 'neu' | 'ersetzen' | 'zurueck' | 'mehr' = 'neu') {
    const nr = ++lauf;
    laedt = true;
    try {
      const antwort = await fetch('/sammlung.json' + ziel.slice(1), { headers: ausweis() });
      if (!antwort.ok) throw new Error(String(antwort.status));
      const neu: Ergebnis = await antwort.json();
      if (nr !== lauf) return; // inzwischen wurde weitergetippt
      e = neu; bis = neu.anfrage.seite; fehler = !!neu.fehler;
      karten = art === 'mehr' ? [...karten, ...neu.karten.filter((k) => !karten.some((x) => x.id === k.id))] : neu.karten;
      if (art === 'neu') history.pushState(null, '', ziel); else if (art === 'ersetzen') history.replaceState(null, '', ziel);
    } catch {
      if (nr === lauf) fehler = true;
    } finally {
      if (nr === lauf) laedt = false;
    }
  }
  const tippen = () => { clearTimeout(takt); takt = setTimeout(() => hole(adresse({}), 'ersetzen'), 180); };
  /** Links bleiben Links (neuer Reiter, ohne Skript); ein normaler Tipp lädt nur die Treffer nach. */
  const folge = (ev: MouseEvent, ziel: string) => {
    if (ev.metaKey || ev.ctrlKey || ev.shiftKey) return;
    ev.preventDefault(); clearTimeout(takt); void hole(ziel);
  };
  function wuerfeln() { if (karten.length) location.href = `/rezept/${karten[Math.floor(Math.random() * karten.length)].id}`; }

  onMount(() => {
    namenZeigen.lade();
    void ladeEinkauf();
    const zurueck = () => { q = new URLSearchParams(location.search).get('q') ?? ''; void hole('/' + location.search, 'zurueck'); };
    addEventListener('popstate', zurueck);
    return () => removeEventListener('popstate', zurueck);
  });

  const WEBSITE = import.meta.env.PUBLIC_WEBSITE || 'https://github.com/cmarkus42-rgb/rezeptbuch';
</script>

<div class="s-seite" class:namen={$namenZeigen}>
  <header class="s-oben">
    <form class="suchfeld" role="search" action="/" on:submit|preventDefault={() => hole(adresse({}), 'ersetzen')}>
      <svg class="ic" viewBox="0 0 24 24" aria-hidden="true"><path d={ICON.lupe} /></svg>
      <input type="search" name="q" bind:value={q} on:input={tippen} placeholder="Gericht, Zutat oder Tag" aria-label="Gericht, Zutat oder Tag" autocomplete="off" enterkeyhint="search" />
    </form>
    <nav aria-label="Werkzeuge">
      <Knopf icon="plus" name="Neues Rezept" href="/rezept/neu" />
      <Knopf icon="buch" name="Kochschule" href="/kochschule" />
      <Knopf icon="menue" name="Menüs" href="/menue" />
      <Knopf icon="woche" name="Wochenplan" href="/woche" />
      <Knopf icon="korb" name="Einkaufszettel" href="/einkauf">{#if offen}<b class="marke">{offen}</b>{/if}</Knopf>
      <Knopf icon="wuerfel" name="Überrasch mich" on:click={wuerfeln} />
      <Knopf icon="ich" name="Ich" href="/ich" />
      <Knopf icon="frage" name="Erklärungen" class="hilfe-kn" />
    </nav>
  </header>

  <div class="faecher" role="group" aria-label="Nach Tags suchen">
    {#each FACH as f (f.id)}
      <button type="button" class="fach" class:an={fach === f.id} aria-expanded={fach === f.id} aria-controls="fach-tags" on:click={() => (fach = fach === f.id ? null : f.id)}>
        <svg class="ic" viewBox="0 0 24 24" aria-hidden="true"><path d={ICON[f.icon as keyof typeof ICON]} /></svg>
        <span>{f.name}</span>
        {#if imFach(f.id)}<b class="marke">{imFach(f.id)}</b>{/if}
      </button>
    {/each}
  </div>

  {#if fach}
    {@const f = FACH.find((x) => x.id === fach)}
    {#if f}
      <div class="fach-tags" id="fach-tags">
        {#each tagsVon(f) as t (t)}
          <a href={mit(t)} class="tag" class:an={gewaehlt.includes(t)} aria-current={gewaehlt.includes(t) ? 'true' : undefined} on:click={(ev) => folge(ev, mit(t))}>
            {#if TAG_BILD[t]}<span class="tag-bild">{@html svg(TAG_BILD[t])}</span>{/if}{tagName(t)}<small>{e.zahlen[t] ?? 0}</small>
          </a>
        {:else}
          <p>Zu dieser Auswahl gibt es hier keine weiteren Tags.</p>
        {/each}
      </div>
    {/if}
  {/if}

  {#if handgriffe.length}
    <div class="s-technik" role="group" aria-label="Passende Techniken">
      <strong>{handgriffe.length === 1 ? 'Technik' : 'Techniken'}</strong>
      {#each handgriffe.slice(0, 3) as t (t.thema)}<button type="button" class="tag" aria-haspopup="dialog" on:click={() => offeneTechnik.set(t.thema)}><span class="tag-bild">{@html svg(t.bild)}</span>{t.name}</button>{/each}
      <a class="alles" href="/kochschule?q={encodeURIComponent(q.trim())}">{handgriffe.length > 3 ? `Alle ${handgriffe.length} in der Kochschule` : 'In der Kochschule'}</a>
    </div>
  {/if}

  <div class="s-stand" aria-live="polite">
    <strong>{e.gesamt.toLocaleString('de-DE')} {e.gesamt === 1 ? 'Rezept' : 'Rezepte'}</strong>
    {#each gewaehlt as t (t)}
      <a href={mit(t)} class="tag an" aria-label="{tagName(t)} entfernen" on:click={(ev) => folge(ev, mit(t))}>{tagName(t)}<svg class="ic" viewBox="0 0 24 24" aria-hidden="true"><path d={ICON.zu} /></svg></a>
    {/each}
    {#if gewaehlt.length > 1}<a class="alles" href={adresse({ tags: [] })} on:click={(ev) => folge(ev, adresse({ tags: [] }))}>Alle Tags lösen</a>{/if}
  </div>

  {#if fehler}
    <p class="leer">Die Sammlung ist gerade nicht erreichbar. <button type="button" on:click={() => hole(adresse({}), 'ersetzen')}>Noch einmal versuchen</button></p>
  {:else if !karten.length}
    <p class="leer">{e.alle ? 'Dazu passt noch kein Rezept. Nimm einen Tag heraus oder suche etwas anderes.' : 'Das Kochbuch ist noch leer. Leg mit dem Plus das erste Rezept an.'}</p>
  {:else}
    <ul class="regal" class:laedt>
      {#if e.schule && !q.trim() && !gewaehlt.length}
        <li><a class="karte schule" href="/kochschule" style={farbe('', 'fonds')}>{@html stillleben(['ei', 'knochen', 'lauch', 'teig', 'zitrone', 'pfeffer'])}<strong>Kochschule</strong><span class="ks-kurz">Techniken und Grundrezepte</span></a></li>
      {/if}
      {#each karten as k (k.id)}
        <li>
          <a class="karte" href="/rezept/{k.id}" style={farbe(k.id, k.kapitel)}>
            {@html stillleben(k.bilder)}
            <strong>{k.haupt}</strong>
            <ul class="angaben">
              {#if k.dauer}<li title="Dauer: {DAUER[k.dauer]}"><Dauer stufe={k.dauer} /><span>{DAUER[k.dauer]}</span></li>{/if}
              {#if k.fleischlos}<li title="Ohne Fleisch"><svg class="ic" viewBox="0 0 24 24" aria-hidden="true"><path d={ICON.blatt} /></svg><span class="nurvor">ohne Fleisch</span></li>{/if}
            </ul>
          </a>
        </li>
      {/each}
    </ul>
    {#if bis < e.seiten}
      <p class="mehr"><a href={adresse({ seite: bis + 1 })} on:click={(ev) => { ev.preventDefault(); void hole(adresse({ seite: bis + 1 }), 'mehr'); }}>Weitere {Math.min(24, e.gesamt - bis * 24)} zeigen</a></p>
    {/if}
  {/if}

  <p class="s-fuss"><a href={WEBSITE}>Ein eigenes Rezeptbuch für deinen Freundeskreis</a></p>
</div>
