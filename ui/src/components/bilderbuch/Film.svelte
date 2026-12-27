<script lang="ts">
  import { createEventDispatcher, onMount, tick } from 'svelte';
  import Knopf from './Knopf.svelte';

  /** Der Einladungsfilm (V37). Er entsteht in MotionComposer, projects/rezeptbuch-tablet. */
  const zu = createEventDispatcher<{ zu: void }>();
  let fenster: HTMLDialogElement, film: HTMLVideoElement;
  let hoch = true, stumm = true, steht = true;
  let bereit = false; // erst nach dem Startversuch ist klar, ob der Film von allein läuft

  const los = () => film.play().catch(() => {}); // Stromsparen kann den Start verbieten, dann bleibt der Abspielknopf
  const wechsel = () => (film.paused ? los() : film.pause());

  onMount(() => {
    const lage = matchMedia('(orientation: portrait)');
    const drehen = async () => {
      const stelle = film.currentTime, lief = !film.paused;
      hoch = lage.matches;
      await tick();
      film.currentTime = stelle;
      if (lief) los();
    };
    hoch = lage.matches;
    lage.addEventListener('change', drehen);
    fenster.showModal();
    (async () => {
      await tick();
      if (!matchMedia('(prefers-reduced-motion: reduce)').matches) await los();
      bereit = true;
    })();
    return () => lage.removeEventListener('change', drehen);
  });
</script>

<dialog bind:this={fenster} class="film" aria-label="Film: So funktioniert das Rezeptbuch" on:close={() => zu('zu')}>
  <div class="film-bild">
    <!-- svelte-ignore a11y-click-events-have-key-events a11y-no-noninteractive-element-interactions a11y-media-has-caption -->
    <video bind:this={film} bind:paused={steht} bind:muted={stumm} src="/film/einladung-{hoch ? 'hoch' : 'quer'}.mp4" poster={bereit && steht ? `/film/einladung-${hoch ? 'hoch' : 'quer'}.jpg` : undefined}
      playsinline preload="auto" on:click={wechsel} on:ended={() => fenster.close()}></video>
    {#if bereit && steht}<Knopf icon="los" name="Film abspielen" class="gross haupt" on:click={los} />{/if}
  </div>
  <div class="film-leiste">
    <Knopf icon={steht ? 'los' : 'pause'} name={steht ? 'Abspielen' : 'Anhalten'} on:click={wechsel} />
    <Knopf icon={stumm ? 'stumm' : 'ton'} name={stumm ? 'Ton einschalten' : 'Ton ausschalten'} on:click={() => (stumm = !stumm)} />
    <span class="luft"></span>
    <button type="button" class="text-kn haupt" on:click={() => fenster.close()}>Weiter zur Anmeldung</button>
  </div>
</dialog>
