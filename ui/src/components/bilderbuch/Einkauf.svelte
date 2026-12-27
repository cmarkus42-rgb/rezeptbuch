<script lang="ts">
  import { onMount } from 'svelte';
  import { ausText, ordne } from '../../lib/bilderbuch/einkauf';
  import { aufZettel, hake, ladeEinkauf, ohneNetz, posten, vomZettel } from '../../lib/bilderbuch/mein';
  import { svg, type Bilder } from '../../lib/bilderbuch/rezept';
  import { ICON } from '../../lib/bilderbuch/symbole.js';
  import { ladeBilder } from '../../lib/bilderbuch/woerterbuch';
  import { pb } from '../../lib/pocketbase';
  import LoginButton from '../LoginButton.svelte';
  import Diktat from './Diktat.svelte';
  import Knopf from './Knopf.svelte';
  import Kopf from './Kopf.svelte';

  let bereit = false, angemeldet = false, bilder: Bilder = {}, bekannt = '', eingabe = '', fehler = '';
  $: regale = ordne($posten, bilder);
  $: offen = regale.flatMap((r) => r.zeilen).filter((z) => !z.erledigt).length;
  $: quellen = [...new Map($posten.filter((p) => p.quelle).map((p) => [p.quelle, p.herkunft]))];
  $: namen = $posten.map((p) => p.zutat).join('|');
  $: if (bereit && namen !== bekannt) { bekannt = namen; void ladeBilder($posten.map((p) => ({ menge: null, einheit: null, zutat: p.zutat, rohtext: '' }))).then((b) => (bilder = b)); }

  onMount(() => {
    const lade = () => { angemeldet = pb.authStore.isValid; void ladeEinkauf().then(() => (bereit = true)); };
    lade();
    const sichtbar = () => { if (document.visibilityState === 'visible') lade(); };
    document.addEventListener('visibilitychange', sichtbar); addEventListener('online', lade);
    const ab = pb.authStore.onChange(lade);
    return () => { document.removeEventListener('visibilitychange', sichtbar); removeEventListener('online', lade); ab(); };
  });
  async function versuche(tun: () => Promise<void>) {
    fehler = '';
    try { await tun(); } catch { fehler = 'Dafür brauchst du Empfang. Bitte noch einmal versuchen.'; }
  }
  const eintragen = (text: string) => versuche(async () => { const neu = ausText(text); if (neu.length) await aufZettel(neu); eingabe = ''; });
</script>

<div class="e-seite z-seite">
  <Kopf titel="Einkaufszettel">{#if $posten.some((p) => p.erledigt)}<button type="button" class="text-kn" on:click={() => versuche(() => vomZettel((p) => p.erledigt))}>Erledigtes löschen</button>{/if}</Kopf>
  {#if !bereit}<p class="leer">Einen Moment …</p>
  {:else if !angemeldet}<div class="leer"><p>Melde dich an, dann ist dein Zettel auf jedem Gerät derselbe.</p><LoginButton /></div>
  {:else}
    <form class="z-neu" on:submit|preventDefault={() => eintragen(eingabe)}>
      <input type="text" bind:value={eingabe} placeholder="2 l Milch, Eier, Brot" aria-label="Etwas auf den Zettel schreiben" enterkeyhint="done" />
      <Knopf icon="plus" name="Auf den Zettel" disabled={!eingabe.trim()} on:click={() => eintragen(eingabe)} />
      <Diktat on:text={(e) => eintragen(e.detail)} />
    </form>
    {#if $ohneNetz}<p class="e-hinweis" role="status">Kein Empfang. Abhaken geht trotzdem und wird nachgetragen.</p>{/if}
    {#if fehler}<p class="n-fehler" role="alert">{fehler}</p>{/if}
    {#if quellen.length}
      <ul class="z-quellen" aria-label="Dafür kaufst du ein">
        {#each quellen as [q, name] (q)}<li>{#if q.startsWith('rezept:') || q.startsWith('menue:')}<a href={`/${q.replace(':', '/')}`}>{name}</a>{:else}<span>{name}</span>{/if}<Knopf icon="zu" name="{name} vom Zettel nehmen" class="klein" on:click={() => versuche(() => vomZettel((p) => p.quelle === q))} /></li>{/each}
      </ul>
    {/if}
    {#if !regale.length}<p class="leer">Der Zettel ist leer. Tippe in einem Rezept auf den Korb oder übernimm deine Woche.</p>{/if}
    <div class="z-regale">
      {#each regale as r (r.name)}
        <section>
          <h2><svg class="ic" viewBox="0 0 24 24" aria-hidden="true"><path d={ICON[r.icon as keyof typeof ICON]} /></svg>{r.name}</h2>
          <ul>
            {#each r.zeilen as z (z.key)}
              <li><button type="button" class:weg={z.erledigt} aria-pressed={z.erledigt} title={z.herkunft.join(', ')} on:click={() => hake(z.ids, !z.erledigt)}>{@html svg(z.bild)}<span>{z.name}</span><b>{z.menge}</b></button></li>
            {/each}
          </ul>
        </section>
      {/each}
    </div>
    {#if regale.length && !offen}<p class="leer">Alles im Korb.</p>{/if}
  {/if}
</div>
