<script lang="ts">
  import { t } from './i18n';
  import { settings } from './settings.svelte';
  import { BACKGROUNDS } from './types';
</script>

<fieldset>
  <legend>{t.background}</legend>
  {#each BACKGROUNDS as id}
    <label class="choice"><input type="radio" name="background" value={id} bind:group={settings.background} />{t.backgrounds[id]}</label>
  {/each}
</fieldset>
<label class="toggle"><input type="checkbox" bind:checked={settings.coverColors} />{t.coverColors}</label>
<label class="toggle"><input type="checkbox" bind:checked={settings.alwaysOnTop} />{t.alwaysOnTop}</label>

<style>
  fieldset { display: flex; flex-wrap: wrap; gap: 6px; margin: 0 0 14px; padding: 0; border: 0; }
  legend { margin-bottom: 8px; color: var(--muted); font-size: 13px; }
  .choice { padding: 6px 12px; border-radius: 8px; background: rgb(255 255 255 / 0.08); cursor: pointer; }
  .choice:has(:checked) { background: var(--accent); color: #1c0f08; }
  .choice:has(:focus-visible) { outline: 2px solid #fff; outline-offset: 2px; }
  .choice input { position: absolute; opacity: 0; pointer-events: none; }
  .toggle { display: flex; align-items: center; gap: 10px; padding: 7px 0; cursor: pointer; }
  .toggle input { width: 17px; height: 17px; margin: 0; accent-color: var(--accent); }
</style>
