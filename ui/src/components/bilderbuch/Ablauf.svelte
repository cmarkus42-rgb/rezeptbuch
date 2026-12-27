<script lang="ts">
  import { onMount } from 'svelte';
  import type { Gang, Menue } from '../../lib/menue';
  import { bausteine, eingang, ersteZeiten, nach, plane, setzeTag, setzeZeit, spanne, tagGeht, titelTeil, uhrzeit, verteile, type Baustein, type Geplantes, type Plan, type Teil, type Verteilung } from '../../lib/bilderbuch/ablauf';
  import { plus, tagText } from '../../lib/bilderbuch/mein';
  import { bildVon, darsteller, farbe, schritte, svg, type Bilder, type Schritt } from '../../lib/bilderbuch/rezept';
  import { ICON } from '../../lib/bilderbuch/symbole.js';
  import { kochstand, kochtGerade, portionen } from '../../lib/bilderbuch/zustand';
  import { DIENST, pb } from '../../lib/pocketbase';
  import LoginButton from '../LoginButton.svelte';
  import Kochen from './Kochen.svelte';
  import { koennen } from '../../lib/bilderbuch/koennen';
  import Knopf from './Knopf.svelte';
  import SchrittText from './SchrittText.svelte';
  import Zeitbild from './Zeitbild.svelte';

  export let menue: Menue;
  export let gaenge: Gang[];
  export let bilder: Bilder;

  const FARBEN = [['#8a4a80', '#fff'], ['#2f8a70', '#fff'], ['#e07a6e', '#3a1230'], ['#3f78b5', '#fff'], ['#d9a02a', '#2c1a02'], ['#6f9c45', '#13240a'], ['#b5552f', '#fff'], ['#6a66b5', '#fff']];
  const koepfe = gaenge.map((g, i) => ({ name: g.gang, bild: (g.rezept && darsteller(g.rezept, bilder)[0]) || 'teller', stil: `--d:${FARBEN[i % FARBEN.length][0]};--dt:${FARBEN[i % FARBEN.length][1]}` }));
  const ARTEN: [Verteilung, 'kochen' | 'ablauf' | 'kuehl', string][] = [['tag', 'kochen', 'Alles am selben Tag'], ['ausgewogen', 'ablauf', 'Ausgewogen verteilt'], ['vorher', 'kuehl', 'So viel wie möglich vorher']];

  let stand: 'laedt' | 'anmelden' | 'da' = 'laedt', fertig = 0, teile: (Teil[] | undefined)[] = gaenge.map(() => undefined), maengel: string[] = [], fehlend: number[] = [];
  let plan: Plan = { personen: menue.personen || 4, zeit: ersteZeiten(gaenge), tag: {}, fest: {} }, datum = tagText(plus(new Date(), 1)), id = '';
  let wahl: string | null = null, breite = 1000, mitZutaten = true, hinweis = '', ungesichert = false;

  $: roh = bausteine(gaenge, teile, plan.personen, bilder);
  $: pl = plane(roh, plan);
  $: gewaehlt = pl.l.find((b) => b.id === wahl) ?? null;
  $: gefuellt = pl.tage.filter((t) => t.l.length);
  $: art = ARTEN.find(([a]) => JSON.stringify(sortiert(verteile(roh, a))) === JSON.stringify(sortiert(plan.tag)))?.[0];
  $: serviert = plan.zeit.filter((_, i) => teile[i]);
  const sortiert = (x: Record<string, number>) => Object.entries(x).filter(([, t]) => t).sort();
  const heute = tagText(new Date());
  const amTag = (t: number, d = datum) => { const x = plus(new Date(`${d}T12:00`), -t), k = tagText(x); return { lang: x.toLocaleDateString('de-DE', { weekday: 'long' }), kurz: x.toLocaleDateString('de-DE', { weekday: 'short', day: 'numeric', month: 'numeric' }), datum: x.toLocaleDateString('de-DE', { day: 'numeric', month: 'long' }), heute: k === heute, vorbei: k < heute }; };

  // ---------- Laden und Merken ----------
  /** Ändert sich ein Rezept, heißen seine Bausteine anders; ein alter Plan passt dann nicht mehr. */
  const kennung = () => teile.map((l) => l?.map((b) => `${b.id} ${b.titel}`).join('/') ?? '').join('|');
  async function zerlege(rezept: string): Promise<{ teile: Teil[]; maengel: string[] }> {
    const a = await fetch(`${DIENST}/api/bausteine`, { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: pb.authStore.token }, body: JSON.stringify({ rezept }), signal: AbortSignal.timeout(400000) });
    if (!a.ok) throw new Error(`HTTP ${a.status}`);
    return a.json();
  }
  async function lade() {
    if (!pb.authStore.isValid) { stand = 'anmelden'; return; }
    stand = 'laedt'; fertig = 0; maengel = []; fehlend = [];
    const alt = await pb.collection('ablauf').getFullList<{ id: string; datum: string; plan: Plan & { kennung?: string } }>({ filter: pb.filter('menue = {:m}', { m: menue.id }), requestKey: null }).catch(() => []);
    const ids = [...new Set(gaenge.flatMap((g) => (g.rezept?.schritte?.length ? [g.rezept.id] : [])))], neu = [...teile];
    await Promise.all(ids.map(async (r) => {
      try {
        const x = await zerlege(r);
        gaenge.forEach((g, i) => { if (g.rezept?.id === r) neu[i] = x.teile; });
        if (x.maengel.length) maengel = [...maengel, ...x.maengel.map((m) => `${titelTeil(gaenge.find((g) => g.rezept?.id === r)!)}: ${m}`)];
      } catch { /* fehlt dann im Plan */ }
      fertig++;
    }));
    teile = neu; fehlend = gaenge.flatMap((_, i) => (neu[i] ? [] : [i]));
    const frisch = bausteine(gaenge, neu, plan.personen, bilder), p = alt[0]?.plan;
    if (alt[0]) { id = alt[0].id; if (alt[0].datum >= heute) datum = alt[0].datum; }
    if (p?.zeit?.length === gaenge.length) {
      plan = { personen: p.personen, zeit: p.zeit, tag: p.tag, fest: p.fest };
      if (p.kennung !== kennung()) { plan = { ...plan, tag: verteile(frisch, 'ausgewogen'), fest: {} }; hinweis = 'Ein Rezept hat sich geändert. Der Ablauf ist deshalb neu verteilt.'; }
    } else plan = { ...plan, personen: $portionen[`menue:${menue.id}`] || plan.personen, tag: verteile(frisch, 'ausgewogen') };
    stand = 'da';
  }
  let takt: ReturnType<typeof setTimeout>, kette = Promise.resolve();
  function sichere() {
    clearTimeout(takt);
    takt = setTimeout(() => {
      const daten = { nutzer: pb.authStore.model?.id, menue: menue.id, datum, plan: { ...plan, kennung: kennung() } };
      kette = kette.then(async () => {
        try { if (id) await pb.collection('ablauf').update(id, daten, { requestKey: null }); else id = (await pb.collection('ablauf').create(daten, { requestKey: null })).id; ungesichert = false; }
        catch { ungesichert = true; }
      });
    }, 400);
  }
  function aendere(neu: Partial<Plan>) { plan = { ...plan, ...neu }; hinweis = ''; sichere(); }

  onMount(() => {
    portionen.lade(); kochstand.lade();
    mitZutaten = innerWidth >= 760;
    void lade();
    const ausAdresse = () => { const m = location.hash.match(/^#kochen-(\d)$/); kocht = m ? +m[1] : null; };
    ausAdresse(); addEventListener('hashchange', ausAdresse);
    const ab = pb.authStore.onChange(() => { if (stand === 'anmelden') void lade(); });
    return () => { removeEventListener('hashchange', ausAdresse); ab(); kochtGerade.set(false); };
  });

  // ---------- Bedienen ----------
  const wochentag = (t: number) => amTag(t, datum).lang;
  function ziehe({ id: b, minuten, tag }: { id: string; minuten: number; tag: number | null }) {
    const x = pl.l.find((y) => y.id === b)!, r = roh.find((y) => y.id === b)!;
    wahl = b;
    if (tag === null) aendere(setzeZeit(roh, plan, b, x.start + minuten));
    else if (tagGeht(roh, plan.tag, r, tag)) aendere(setzeTag(roh, plan, b, tag));
    else hinweis = `„${x.titel}“ muss frisch sein: Das Ergebnis hält nicht bis zum nächsten Schritt.`;
  }
  const verschiebe = (d: number) => { const neu = tagText(plus(new Date(`${datum}T12:00`), d)); if (neu >= heute) { datum = neu; sichere(); } };
  const reiheVon = (b: Geplantes) => pl.tage.find((t) => t.t === b.tag)!.l;
  const urbild = (b: Geplantes) => (b.warm ? b.id.slice(0, -1) : b.id);
  const textVon = (b: Baustein, i: number): Schritt => schritte({ zutaten: gaenge[b.gang].rezept?.zutaten ?? [], schritte: [b.text] }, bilder, plan.personen / (gaenge[b.gang].rezept?.portionen || 4))[0];

  // ---------- Kochen nach Plan ----------
  let kocht: number | null = null;
  $: kochTag = stand === 'da' && kocht !== null ? pl.tage.find((t) => t.t === kocht && t.l.length) ?? null : null;
  $: kochtGerade.set(!!kochTag);
  $: folge = kochTag?.l.map((b, i) => {
    const k = nach(pl.l, b), r = gaenge[b.gang].rezept!;
    return {
      ...textVon(b, i), kopf: '', rezept: r, farbe: farbe(r.id, r.kapitel), zeit: uhrzeit(b.start), titel: b.titel, bild: koepfe[b.gang].bild, gericht: titelTeil(gaenge[b.gang]),
      zutaten: eingang(b, pl.l).map((e, nr) => ({ nr, name: e.name, bild: e.bild, menge: e.menge || null, einheit: null, vor: !!e.von, kuehl: e.kuehl })),
      ergibt: b.schluss ? '' : b.ergebnis, ergibtBild: b.bild, danach: b.kalt ? `Kalt stellen bis ${wochentag(k?.tag ?? 0)}.` : '',
    };
  }) ?? null;
</script>

<svelte:window on:keydown={(e) => { if (e.key === 'Escape') wahl = null; }} />

{#if folge && kochTag}
  <Kochen {folge} {bilder} schluessel="ablauf:{menue.id}:{datum}:{kochTag.t}" zurueck="#" endeTitel={kochTag.t ? 'Für diesen Tag fertig' : 'Guten Appetit!'} endeText={kochTag.t ? 'Stell alles Vorbereitete kalt. Der Rest steht im Ablauf.' : ''} />
{:else}
  <div class="e-seite z-seite ablauf">
    <header class="e-oben"><Knopf icon="zurueck" name="Zum Menü" href="/menue/{menue.id}" /><h1>Ablauf</h1><span class="luft"></span>
      {#if stand === 'da'}<Knopf icon="karotte" name={mitZutaten ? 'Zutaten ausblenden' : 'Zutaten einblenden'} an={mitZutaten} on:click={() => (mitZutaten = !mitZutaten)} />{/if}<Knopf icon="frage" name="Erklärungen" class="hilfe-kn" />
    </header>
    {#if stand === 'anmelden'}<div class="leer"><p>Melde dich an, um den Ablauf zu planen. Deinen Plan siehst nur du.</p><LoginButton /></div>
    {:else if stand === 'laedt'}<p class="leer" role="status">{fertig ? `${fertig} von ${new Set(gaenge.map((g) => g.rezept?.id)).size} Gerichten sind fertig zerlegt.` : 'Die Gerichte werden in Arbeitsschritte zerlegt.'} Beim ersten Mal dauert das ein bis zwei Minuten, danach ist es für alle gemerkt.</p>
    {:else}
      <div class="ab-steuer">
        <div class="ab-wahl"><Knopf icon="zurueck" name="Ein Tag früher" disabled={datum <= heute} on:click={() => verschiebe(-1)} /><span>{amTag(0, datum).kurz}</span><Knopf icon="weiter" name="Ein Tag später" on:click={() => verschiebe(1)} /></div>
        <div class="ab-wahl"><Knopf icon="minus" name="Weniger Personen" on:click={() => aendere({ personen: Math.max(1, plan.personen - 1) })} /><span class="m-zahl" aria-label="{plan.personen} Personen"><svg class="ic" viewBox="0 0 24 24" aria-hidden="true"><path d={ICON.leute} /></svg>{plan.personen}</span><Knopf icon="plus" name="Mehr Personen" on:click={() => aendere({ personen: Math.min(40, plan.personen + 1) })} /></div>
        <div class="ab-wahl" role="group" aria-label="Verteilung">{#each ARTEN as [a, icon, name]}<Knopf {icon} {name} an={art === a} on:click={() => aendere({ tag: verteile(roh, a), fest: {} })} />{/each}</div>
      </div>
      <p class="ab-satz">{#each gefuellt as t (t.t)}<span>{amTag(t.t, datum).lang} <b>ab {uhrzeit(t.von)}</b></span>{/each}{#if serviert.length}<span>{amTag(0, datum).lang} <b>{uhrzeit(Math.min(...serviert))} essen</b></span>{/if}</p>
      <div class="ab-gaenge">
        {#each gaenge as g, i}{#if teile[i]}<div style={koepfe[i].stil}>{@html svg(koepfe[i].bild)}<span>{g.gang}</span><Knopf icon="minus" name="{g.gang} früher" class="klein" on:click={() => aendere({ zeit: plan.zeit.map((z, k) => (k === i ? Math.max(480, z - 15) : z)) })} /><b>{uhrzeit(plan.zeit[i])}</b><Knopf icon="plus" name="{g.gang} später" class="klein" on:click={() => aendere({ zeit: plan.zeit.map((z, k) => (k === i ? Math.min(1410, z + 15) : z)) })} /></div>{/if}{/each}
      </div>
      {#if hinweis}<p class="a-hinweis m-hinweis" role="status">{hinweis}</p>{/if}
      {#if ungesichert}<p class="n-fehler" role="alert">Der Plan ist noch nicht gespeichert. Er wird bei der nächsten Änderung noch einmal gesichert.</p>{/if}
      {#if fehlend.length}<p class="a-hinweis m-hinweis">Nicht im Plan: {fehlend.map((i) => (gaenge[i].rezept ? titelTeil(gaenge[i]) : gaenge[i].gang)).join(', ')}. {#if $koennen.ki}<button type="button" class="ab-link" on:click={lade}>Noch einmal versuchen</button>{:else}Den Zeitplan rechnet eine KI, und in diesem Rezeptbuch ist keine eingerichtet.{/if}</p>{/if}
      {#if maengel.length}<details class="a-hinweis m-hinweis"><summary>Beim Zerlegen blieb etwas unklar. Schau beim Kochen auch ins Rezept.</summary><ul>{#each maengel as m}<li>{m}</li>{/each}</ul></details>{/if}

      <div bind:clientWidth={breite}>
        {#each roh.length ? pl.tage : [] as t (t.t)}
          {@const n = amTag(t.t, datum)}
          <section class="ab-tag">
            <header>
              <h2>{n.lang}<small>{n.datum}{n.heute ? ', heute' : ''}</small></h2>
              {#if t.l.length}
                <p><svg class="ic" viewBox="0 0 24 24" aria-hidden="true"><path d={ICON.uhr} /></svg>{uhrzeit(t.von)} bis {uhrzeit(t.bis)}</p>
                <p title="So lange brauchst du die Hände"><svg class="ic" viewBox="0 0 24 24" aria-hidden="true"><path d={ICON.hand} /></svg>{spanne(t.hand)}</p>
                <span class="luft"></span><Knopf icon="kochen" name="Am {n.lang} loskochen" class="ab-los" href="#kochen-{t.t}" />
              {/if}
            </header>
            {#if n.vorbei && t.l.length}<p class="pk-warnt"><svg class="ic" viewBox="0 0 24 24" aria-hidden="true"><path d={ICON.achtung} /></svg><span>Dieser Tag ist schon vorbei. <button type="button" class="ab-link" on:click={() => aendere({ tag: {}, fest: {} })}>Alles auf {amTag(0, datum).lang} legen</button></span></p>{/if}
            {#if t.l.length}<Zeitbild tag={t} l={pl.l} {breite} {mitZutaten} {serviert} gaenge={koepfe} {wahl} heute={n.heute} on:waehle={(e) => (wahl = wahl === e.detail ? null : e.detail)} on:ziehe={(e) => ziehe(e.detail)} />
            {:else}<div class="zb-leer" data-tag={t.t}>Noch nichts vorgesehen. Zieh einen Baustein hierher.</div>{/if}
            {#if gewaehlt && gewaehlt.tag === t.t}
              {@const b = gewaehlt}
              {@const reihe = reiheVon(b)}
              {@const i = reihe.indexOf(b)}
              {@const k = nach(pl.l, b)}
              {@const ur = roh.find((x) => x.id === urbild(b))}
              <section class="pk" style={koepfe[b.gang].stil} aria-label="Gewählter Baustein">
                <header>
                  <span class="pk-zeit">{uhrzeit(b.start)}</span><div><h3>{b.titel}</h3><p>für {titelTeil(gaenge[b.gang])}</p></div>
                  <Knopf icon="zurueck" name="Baustein davor" disabled={!i} on:click={() => (wahl = reihe[i - 1].id)} /><Knopf icon="weiter" name="Baustein danach" disabled={i === reihe.length - 1} on:click={() => (wahl = reihe[i + 1].id)} />
                </header>
                <div class="pk-fluss">
                  <ul class="pk-rein">{#each eingang(b, pl.l) as e}<li class:vorprodukt={e.von}><span class="inb">{@html svg(e.bild)}{#if e.kuehl}<svg class="ic kuehlmarke" viewBox="0 0 24 24" aria-hidden="true"><path d={ICON.kuehl} /></svg>{/if}</span><span>{#if e.menge}<b>{e.menge}</b>{/if}{e.name}</span></li>{/each}</ul>
                  <svg class="ic pfeil" viewBox="0 0 24 24" aria-hidden="true"><path d={ICON.weiter} /></svg>
                  <div class="pk-tun">
                    <p><SchrittText schritt={textVon(b, i)} nr={i} rezeptId="ablauf:{menue.id}:{b.id}" titel={titelTeil(gaenge[b.gang])} /></p>
                    <ul class="angaben">
                      <li title="Hände"><svg class="ic" viewBox="0 0 24 24" aria-hidden="true"><path d={ICON.hand} /></svg>{b.aktiv} Min.</li>
                      {#if b.warten}<li title="Läuft allein"><svg class="ic" viewBox="0 0 24 24" aria-hidden="true"><path d={ICON.uhr} /></svg>{spanne(b.warten)}</li>{/if}
                      {#if b.temp}<li title="Ofen"><svg class="ic" viewBox="0 0 24 24" aria-hidden="true"><path d={ICON.ofen} /></svg>{b.temp} °C</li>{/if}
                    </ul>
                  </div>
                  <svg class="ic pfeil" viewBox="0 0 24 24" aria-hidden="true"><path d={ICON.weiter} /></svg>
                  <div class="pk-raus"><span class="inb">{@html svg(b.bild)}</span><b>{b.ergebnis}</b>{#if k}<small>{b.kalt ? `Kalt stellen bis ${amTag(k.tag, datum).lang}` : `${uhrzeit(k.start)} für: ${k.titel}`}</small>{/if}</div>
                </div>
                {#if b.zuLang}<p class="pk-warnt"><svg class="ic" viewBox="0 0 24 24" aria-hidden="true"><path d={ICON.achtung} /></svg><span>Steht danach {spanne(b.steht)}. Besser später anfangen oder warm halten.</span></p>{/if}
                <footer>
                  <div class="pk-tage" role="group" aria-label="Tag">{#each [2, 1, 0] as z}<button type="button" class:an={b.tag === z} aria-pressed={b.tag === z} disabled={b.tag !== z && (!!b.warm || !ur || !tagGeht(roh, plan.tag, ur, z))} on:click={() => aendere(setzeTag(roh, plan, urbild(b), z))}>{amTag(z, datum).lang}</button>{/each}</div>
                  {#if ur && !b.schluss && !b.warm && !b.tag && !tagGeht(roh, plan.tag, ur, 1)}<span class="pk-frisch">Muss frisch gemacht werden.</span>{/if}
                  <span class="luft"></span>
                  {#if !b.warm}
                    <Knopf icon="frueher" name="15 Minuten früher" on:click={() => aendere(setzeZeit(roh, plan, b.id, b.start - 15))} /><Knopf icon="spaeter" name="15 Minuten später" disabled={!b.fest} on:click={() => aendere(setzeZeit(roh, plan, b.id, b.start + 15))} />
                    {#if b.fest}<Knopf icon="nadel" name="Zeit wieder freigeben" an on:click={() => { const fest = { ...plan.fest }; delete fest[b.id]; aendere({ fest }); }} />{/if}
                  {/if}
                </footer>
              </section>
            {/if}
          </section>
        {/each}
      </div>
      {#if roh.length}<ul class="ab-legende"><li><i class="l-hand"></i>Hände gebraucht</li><li><i class="l-allein"></i>läuft allein</li><li><i class="l-ring">{@html svg(bildVon('Möhre', {}))}</i>Ergebnis, geht weiter</li><li><svg class="ic" viewBox="0 0 24 24" aria-hidden="true"><path d={ICON.glocke} /></svg>Servieren</li></ul>{/if}
    {/if}
  </div>
{/if}
