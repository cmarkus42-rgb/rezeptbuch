<script lang="ts">
  import { createEventDispatcher, onDestroy } from 'svelte';
  import { DIENST, pb } from '../../lib/pocketbase';
  import { koennen } from '../../lib/bilderbuch/koennen';
  import Knopf from './Knopf.svelte';

  /** Wörter, die wahrscheinlich vorkommen (Zutaten): helfen beim Berichtigen von Verhörtem. */
  export let begriffe: string[] = [];

  /** text: nur Verhörtes berichtigen; schritt: als Rezeptschritt formulieren; rezept: ganzes Rezept, bis fünf Minuten */
  export let art: 'text' | 'schritt' | 'rezept' = 'text';
  export let name = 'Diktieren';
  export let klein = false;

  const melde = createEventDispatcher<{ text: string }>();
  let stand: 'bereit' | 'hoert' | 'denkt' = 'bereit', fehler = '', sekunden = 0;
  let geraet: MediaRecorder | null = null, takt: ReturnType<typeof setInterval> | undefined, weg = false;

  async function start() {
    fehler = '';
    let strom: MediaStream;
    try {
      strom = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true } });
    } catch {
      fehler = 'Das Mikrofon ist gesperrt. Erlaube es in den Einstellungen des Browsers.';
      return;
    }
    if (weg) { strom.getTracks().forEach((t) => t.stop()); return; }
    const typ = ['audio/webm;codecs=opus', 'audio/mp4'].find((t) => MediaRecorder.isTypeSupported(t)), teile: Blob[] = [];
    geraet = new MediaRecorder(strom, typ ? { mimeType: typ, audioBitsPerSecond: 48000 } : undefined);
    geraet.ondataavailable = (e) => { if (e.data.size) teile.push(e.data); };
    geraet.onstop = () => { clearInterval(takt); strom.getTracks().forEach((t) => t.stop()); if (!weg) void sende(new Blob(teile, { type: geraet?.mimeType })); };
    geraet.start();
    stand = 'hoert'; sekunden = 0;
    takt = setInterval(() => { if (++sekunden >= (art === 'rezept' ? 300 : 120)) geraet?.stop(); }, 1000);
  }
  async function sende(ton: Blob) {
    stand = 'denkt';
    try {
      const form = new FormData();
      form.append('ton', ton, 'diktat');
      form.append('begriffe', JSON.stringify(begriffe)); form.append('art', art);
      const antwort = await fetch(`${DIENST}/api/diktat`, { method: 'POST', headers: { Authorization: pb.authStore.token }, body: form, signal: AbortSignal.timeout(160000) });
      const daten = await antwort.json();
      if (!antwort.ok) throw new Error(typeof daten.detail === 'string' ? daten.detail : '');
      melde('text', daten.text);
    } catch (e) {
      fehler = (e instanceof Error && !(e instanceof TypeError) && e.name === 'Error' && e.message) || 'Das Diktat kam nicht an. Bitte noch einmal sprechen.';
    } finally {
      stand = 'bereit';
    }
  }
  onDestroy(() => { weg = true; clearInterval(takt); if (geraet?.state === 'recording') geraet.stop(); });
</script>

{#if $koennen.diktat}<span class="diktat {stand}">
  <Knopf icon={stand === 'hoert' ? 'haken' : 'mikro'} name={stand === 'hoert' ? 'Fertig gesprochen' : stand === 'denkt' ? 'Wird erkannt' : name} class={klein ? 'klein' : ''} disabled={stand === 'denkt'} on:click={() => (stand === 'hoert' ? geraet?.stop() : start())} />
  <span role="status">{#if stand === 'hoert'}Ich höre zu, {Math.floor(sekunden / 60)}:{String(sekunden % 60).padStart(2, '0')}{:else if stand === 'denkt'}Wird erkannt …{:else if fehler}{fehler}{/if}</span>
</span>{/if}
