<script lang="ts">
  import { createEventDispatcher } from 'svelte';
  import { rundeKcal, type Naehrwerte } from '../../lib/bilderbuch/naehrwerte';
  import { svg } from '../../lib/bilderbuch/rezept';
  import Knopf from './Knopf.svelte';

  export let n: Naehrwerte;
  /** Kalorien, die im Rezept selbst stehen. */
  export let angegeben: number | null = null;
  export let ohnePortionen = false;

  const zu = createEventDispatcher<{ zu: void }>();
  const gramm = (x: number) => `${(x < 10 ? x.toFixed(1) : x.toFixed(0)).replace('.', ',').replace(/,0$/, '')} g`;
  const energie = [['Eiweiß', n.je.eiweiss * 4, 'eiweiss'], ['Kohlenhydrate', n.je.kohlenhydrate * 4, 'kh'], ['Fett', n.je.fett * 9, 'fett']] as [string, number, string][];
  const summe = energie.reduce((a, [, x]) => a + x, 0) || 1;
  const groesste = n.anteile.slice(0, 8), rest = n.anteile.slice(8).reduce((a, x) => a + x.kcal, 0);
  const liste = (l: string[]) => (l.length > 1 ? `${l.slice(0, -1).join(', ')} und ${l[l.length - 1]}` : l[0]);
</script>

<svelte:window on:keydown={(e) => { if (e.key === 'Escape') zu('zu'); }} />
<!-- svelte-ignore a11y-click-events-have-key-events a11y-no-static-element-interactions -->
<div class="schleier" on:click|self={() => zu('zu')}>
  <div class="fenster naehr" role="dialog" aria-modal="true" aria-label="Nährwerte je Portion">
    <Knopf icon="zu" name="Schließen" class="schliess klein" on:click={() => zu('zu')} />
    <h2>Eine Portion</h2>
    <p class="nw-kcal"><b>≈ {rundeKcal(n.je.kcal)}</b> kcal{#if angegeben}<small>Im Rezept stehen {angegeben} kcal.</small>{/if}</p>
    <div class="nw-balken" aria-hidden="true">{#each energie as [, x, art]}<i class={art} style="flex:{x / summe}"></i>{/each}</div>
    <ul class="nw-energie">{#each energie as [name, x, art]}<li><i class={art} aria-hidden="true"></i>{name} <b>{Math.round((x / summe) * 100)} %</b></li>{/each}</ul>
    <dl class="nw-werte">
      <div><dt>Eiweiß</dt><dd>{gramm(n.je.eiweiss)}</dd></div>
      <div><dt>Kohlenhydrate</dt><dd>{gramm(n.je.kohlenhydrate)}</dd></div>
      <div class="davon"><dt>davon Zucker</dt><dd>{gramm(n.je.zucker)}</dd></div>
      <div><dt>Fett</dt><dd>{gramm(n.je.fett)}</dd></div>
      <div class="davon"><dt>davon gesättigt</dt><dd>{gramm(n.je.gesaettigt)}</dd></div>
      <div><dt>Ballaststoffe</dt><dd>{gramm(n.je.ballast)}</dd></div>
      <div><dt>Salz, soweit bemessen</dt><dd>{gramm(n.je.salz)}</dd></div>
    </dl>
    {#if n.reich.length}<p>Reich an {liste(n.reich)}.</p>{/if}
    <h3>Woher die Kalorien kommen</h3>
    <ul class="nw-woher">
      {#each groesste as a}<li>{@html svg(a.bild)}<span>{a.name}</span><i style="width:{(a.kcal / groesste[0].kcal) * 100}%" aria-hidden="true"></i><b>{a.ungefaehr ? '≈ ' : ''}{Math.round(a.kcal)}</b></li>{/each}
    </ul>
    {#if rest >= 1}<p class="an-klein">Alles Übrige zusammen: {Math.round(rest)} kcal.</p>{/if}
    {#if n.offen.length}<p>Nicht mitgezählt, weil Menge oder Nährwert fehlt: {liste(n.offen)}.</p>{/if}
    <p class="an-klein">Geschätzt aus den rohen Zutaten{ohnePortionen ? ', gerechnet für 4 Portionen' : ''}. Quellen: <a href="https://doi.org/10.25826/Data20251217-134202-0" target="_blank" rel="noopener noreferrer">Bundeslebensmittelschlüssel 4.0</a>, Max Rubner-Institut (<a href="https://creativecommons.org/licenses/by/4.0/deed.de" target="_blank" rel="noopener noreferrer">CC BY 4.0</a>, umgerechnet), und USDA FoodData Central.</p>
  </div>
</div>
