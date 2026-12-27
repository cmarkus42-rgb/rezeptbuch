<script lang="ts">
  import { onMount, tick } from 'svelte';
  import { antworte, eingang, STAND, type Eingegangen, type Meldung } from '../../lib/bilderbuch/meldungen';
  import { eigenerPfad } from '../../lib/bilderbuch/pfad';
  import { ICON } from '../../lib/bilderbuch/symbole.js';

  let liste: Eingegangen[] = [], antworten: Record<string, string> = {}, fehler = '', arbeitet = '', alle = false, ziel = '';
  $: offen = liste.filter((m) => alle || !m.stand || m.stand === 'geplant' || m.id === ziel);
  const lade = async () => { try { liste = await eingang(); antworten = Object.fromEntries(liste.map((m) => [m.id, m.antwort])); } catch { fehler = 'Das Postfach ist gerade nicht erreichbar.'; } };
  onMount(async () => { ziel = location.hash.slice(1); await lade(); await tick(); if (/^[a-z0-9]{15}$/.test(ziel)) document.getElementById(ziel)?.scrollIntoView({ block: 'center' }); });
  async function setze(m: Eingegangen, stand: Exclude<Meldung['stand'], ''>) {
    arbeitet = m.id; fehler = '';
    try { await antworte(m.id, stand, antworten[m.id] ?? ''); await lade(); } catch { fehler = 'Die Antwort ist nicht gespeichert. Bitte noch einmal versuchen.'; }
    arbeitet = '';
  }
</script>

<section id="postfach"><h2>Postfach</h2>
  {#if fehler}<p class="n-fehler" role="alert">{fehler}</p>{/if}
  {#if !offen.length && !fehler}<p class="an-klein">Nichts offen.</p>{/if}
  <ul class="m-liste">{#each offen as m (m.id)}
    <li id={m.id} class:m-ziel={m.id === ziel}><svg class="ic" viewBox="0 0 24 24" role="img" aria-label={m.art === 'wunsch' ? 'Wunsch' : 'Fehler'}><path d={m.art === 'wunsch' ? ICON.birne : ICON.achtung} /></svg>
      <div><p>{m.text}</p>
        <small>{m.wer}, {new Date(m.created.replace(' ', 'T')).toLocaleDateString('de-DE', { day: 'numeric', month: 'long' })}, {STAND[m.stand].toLowerCase()}{#if eigenerPfad(m.seite)}, <a href={eigenerPfad(m.seite)}>Seite ansehen</a>{/if}</small>
        {#if m.bilder.length}<div class="m-bilder">{#each m.bilder as b, i}<a href={b} target="_blank" rel="noopener"><img src={b} alt="Bild {i + 1}" /></a>{/each}</div>{/if}
        <textarea rows="2" maxlength="1000" bind:value={antworten[m.id]} aria-label="Antwort an {m.wer}" placeholder="Antwort, die {m.wer} sieht"></textarea>
        <div class="m-knoepfe"><button type="button" class="text-kn" disabled={arbeitet === m.id} on:click={() => setze(m, 'geplant')}>Geplant</button><button type="button" class="text-kn" disabled={arbeitet === m.id} on:click={() => setze(m, 'erledigt')}>Erledigt</button><button type="button" class="text-kn" disabled={arbeitet === m.id} on:click={() => setze(m, 'abgelehnt')}>Machen wir nicht</button></div>
      </div></li>
  {/each}</ul>
  {#if liste.some((m) => m.stand === 'erledigt' || m.stand === 'abgelehnt')}<div><button type="button" class="text-kn" aria-pressed={alle} on:click={() => (alle = !alle)}>{alle ? 'Nur Offenes' : 'Auch Erledigtes'}</button></div>{/if}
</section>
