<script lang="ts">
  import { onMount } from 'svelte';
  import { pb } from '../../lib/pocketbase';

  interface Zugang { id: string; name: string; zuletzt: string; created: string }
  let liste: Zugang[] = [], adresse = '', meldung = '', fehler = '';
  const lade = async () => { try { liste = await pb.collection('ki_zugaenge').getFullList<Zugang>({ sort: '-created', requestKey: null }); } catch { liste = []; } };
  onMount(() => { adresse = `${location.origin}/mcp`; void lade(); if (location.hash === '#ki') document.getElementById('ki')?.scrollIntoView(); });
  async function kopiere() {
    fehler = '';
    try { await navigator.clipboard.writeText(adresse); meldung = 'Adresse kopiert.'; } catch { meldung = 'Markiere die Adresse und kopiere sie von Hand.'; }
  }
  async function trenne(z: Zugang) {
    meldung = fehler = '';
    try { await pb.collection('ki_zugaenge').delete(z.id); meldung = `${z.name} ist getrennt.`; } catch { fehler = 'Das Trennen hat nicht geklappt. Bitte noch einmal versuchen.'; }
    await lade();
  }
  const tag = (t: string) => new Date(t.replace(' ', 'T')).toLocaleDateString('de-DE', { day: 'numeric', month: 'long' });
</script>

<section id="ki"><h2>Deine KI verbinden</h2>
  <p class="an-klein">Claude, ChatGPT oder Gemini können hier Rezepte suchen und anlegen, Menüs zusammenstellen und deine Einkaufsliste und deinen Wochenplan füllen. Leg dort in den Einstellungen eine eigene Verbindung an (sie heißt Connector oder MCP-Server), trag diese Adresse ein und melde dich mit deinem Konto von hier an.</p>
  <p class="an-klein">In der Gemini-App lässt Google eigene Verbindungen laut seiner Hilfe bisher nur in den USA zu (Stand Dezember 2026). Fehlt der Punkt in deinen Einstellungen, geht es dort noch nicht.</p>
  <div class="ki-adresse"><code>{adresse}</code><button type="button" class="text-kn" on:click={kopiere}>Adresse kopieren</button></div>
  {#if meldung}<p class="e-hinweis" role="status">{meldung}</p>{/if}
  {#if fehler}<p class="n-fehler" role="alert">{fehler}</p>{/if}
  {#if liste.length}<ul class="i-links">{#each liste as z (z.id)}<li><span>{z.name}<br /><small>Verbunden seit {tag(z.created)}{#if z.zuletzt}, zuletzt benutzt am {tag(z.zuletzt)}{/if}</small></span><button type="button" class="text-kn" on:click={() => trenne(z)}>Trennen</button></li>{/each}</ul>{/if}
</section>
