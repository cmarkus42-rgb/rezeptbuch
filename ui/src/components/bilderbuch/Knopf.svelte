<script lang="ts">
  import { ICON } from '../../lib/bilderbuch/symbole.js';
  export let name: string; // steht unter „Symbole benennen“ und für Vorleseprogramme
  export let icon: keyof typeof ICON | '' = '';
  export let href: string | undefined = undefined;
  export let an: boolean | undefined = undefined;
  export let disabled = false;
  let klasse = '';
  export { klasse as class };
</script>

<svelte:element this={href ? 'a' : 'button'} {href} type={href ? undefined : 'button'} role={href ? undefined : 'button'} disabled={disabled || undefined}
  class="kn {klasse}" class:an aria-label={name} aria-pressed={an} title={name} data-n={name} on:click>
  {#if icon}<svg class="ic" viewBox="0 0 24 24" aria-hidden="true"><path d={ICON[icon]} /></svg>{/if}
  <slot />
</svelte:element>
