<script lang="ts">
  import { onMount } from 'svelte';
  import type { Karte } from '../../lib/bilderbuch/auswahl';
  import { farbe, stillleben, svg } from '../../lib/bilderbuch/rezept';
  import { GRUPPEN, KAPITEL } from '../../lib/bilderbuch/schule';
  import { ladeTechniken, offeneTechnik, techniken } from '../../lib/bilderbuch/techniken';
  import { namenZeigen } from '../../lib/bilderbuch/zustand';
  import Kopf from './Kopf.svelte';

  export let karten: Karte[];
  export let fehler = false;
  let technikFehler = false, beiRezepten = false;
  let grund: HTMLElement;

  const kapitel = KAPITEL.map(([id, name, bild]) => ({ id, name, bild, karten: karten.filter((k) => k.kapitel === id) })).filter((k) => k.karten.length);
  $: gruppen = GRUPPEN.map(([id, name]) => ({ id, name, techniken: $techniken.filter((t) => t.gruppe === id) })).filter((g) => g.techniken.length);

  onMount(() => {
    namenZeigen.lade();
    ladeTechniken().catch(() => (technikFehler = true));
    // markiert im Wechsel oben, welcher Teil gerade zu lesen ist
    const blick = new IntersectionObserver(([x]) => (beiRezepten = x.isIntersecting), { rootMargin: '-30% 0px -70% 0px' });
    blick.observe(grund);
    return () => blick.disconnect();
  });
</script>

<div class="e-seite z-seite ks-seite" class:namen={$namenZeigen}>
  <Kopf titel="Kochschule" />
  <p class="ks-gruss">Handgriffe und Grundrezepte, auf denen fast alles andere aufbaut.</p>

  <nav class="ks-wechsel" aria-label="Techniken oder Grundrezepte">
    <a href="#techniken" class:an={!beiRezepten} aria-current={beiRezepten ? undefined : 'true'}>{@html svg('brokkoli')}Techniken</a>
    <a href="#grundrezepte" class:an={beiRezepten} aria-current={beiRezepten ? 'true' : undefined}>{@html svg('teig')}Grundrezepte</a>
  </nav>

  <section id="techniken" class="ks-techniken">
    <h2>Techniken</h2>
    {#each gruppen as g (g.id)}
      <h3>{g.name}</h3>
      <ul>
        {#each g.techniken as t (t.thema)}
          <li><button type="button" class="ks-technik" aria-haspopup="dialog" on:click={() => offeneTechnik.set(t.thema)}>{@html svg(t.bild)}<span><b>{t.name}</b>{t.kurz}</span></button></li>
        {/each}
      </ul>
    {/each}
    {#if technikFehler}<p class="n-fehler" role="alert">Die Techniken lassen sich gerade nicht laden.</p>{/if}
  </section>

  <section id="grundrezepte" bind:this={grund}>
  <h2>Grundrezepte</h2>
  {#if kapitel.length}
    <nav class="ks-wege" aria-label="Kapitel">
      {#each kapitel as k (k.id)}<a class="tag" href="#{k.id}"><span class="tag-bild">{@html svg(k.bild)}</span>{k.name}</a>{/each}
    </nav>
  {/if}
  {#each kapitel as k (k.id)}
    <section id={k.id}>
      <h3 class="ks-kapitel">{k.name}</h3>
      <ul class="regal">
        {#each k.karten as r (r.id)}
          <li><a class="karte" href="/rezept/{r.id}" style={farbe(r.id, r.kapitel)}>{@html stillleben(r.bilder)}<strong>{r.haupt}</strong><span class="ks-kurz">{r.lehre || r.unter}</span></a></li>
        {/each}
      </ul>
    </section>
  {:else}
    <p class="leer">{fehler ? 'Die Grundrezepte sind gerade nicht erreichbar.' : 'Hier stehen bald die ersten Grundrezepte.'}</p>
  {/each}
  </section>
</div>
