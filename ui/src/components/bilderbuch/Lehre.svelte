<script lang="ts">
  // Was ein Grundrezept der Kochschule über das Rezept hinaus erklärt.
  import { LEHRE_TEILE, type Lehre } from '../../lib/bilderbuch/schule';
  export let lehre: Lehre;
  /** Welche Teile hier stehen: Das Wichtigste vor den Schritten, der Rest danach. */
  export let arten: string[];
  export let quellen = false;
  const links = new Map((lehre.quellen ?? []).filter((q) => /^https:\/\//.test(q.url)).map((q) => [q.nr, q]));
  const teile = LEHRE_TEILE.filter(([k]) => arten.includes(k)).map(([k, name]) => ({ k, name, aussagen: (lehre.aussagen ?? []).filter((a) => a.art === k) })).filter((t) => t.aussagen.length);
</script>

{#each teile as t (t.k)}
  <section class="l-teil {t.k}">
    <h2>{t.name}</h2>
    <ul>
      {#each t.aussagen as a}
        {@const q = links.get(a.quelle)}
        <li>{a.text}{#if q}<a class="l-q" href={q.url} title={q.titel} aria-label="Quelle {q.nr}: {q.titel}" target="_blank" rel="noopener noreferrer nofollow">{q.nr}</a>{/if}</li>
      {/each}
    </ul>
  </section>
{/each}
{#if quellen && links.size}
  <details class="l-quellen">
    <summary>Quellen</summary>
    <ol>{#each [...links.values()] as q (q.nr)}<li value={q.nr}><a href={q.url} target="_blank" rel="noopener noreferrer nofollow">{q.titel}</a></li>{/each}</ol>
    <p>Mengen, Zeiten und Temperaturen sind aus mehreren dieser Quellen verglichen. Von Claude erarbeitet und gegengelesen, nicht von Claude gekocht.</p>
  </details>
{/if}
