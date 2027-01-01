<script lang="ts">
  import { t } from './i18n';
  import Icon from './Icon.svelte';
  import { outputs } from './outputs.svelte';

  const select = (id: string) => outputs.select(outputs.list.find((o) => o.id === id) ?? null);
</script>

<!-- La liste native, invisible, couvre la pastille : celle-ci peut afficher un nom court. -->
<div class="output" title={t.changeOutput(outputs.label)}>
  <Icon name={outputs.bluetooth ? 'bluetooth' : 'speaker'} size={18} />
  <span>{outputs.label}</span>
  <select aria-label={t.output} value={outputs.selected?.id ?? ''} onchange={(e) => select(e.currentTarget.value)}>
    <option value="">{t.windowsDefault}{outputs.system ? ` — ${outputs.system.name}` : ''}</option>
    {#each outputs.list as output (output.id)}
      <option value={output.id}>{output.name}</option>
    {/each}
    {#if outputs.missing}<option disabled>{t.notConnected(outputs.missing)}</option>{/if}
  </select>
</div>

<style>
  .output {
    position: relative; justify-self: start; max-width: 128px; display: flex; align-items: center; gap: 8px;
    padding: 8px 14px 8px 11px; border-radius: 18px; background: rgb(30 23 22 / 0.8); font-size: 14px;
  }
  .output:hover { background: rgb(30 23 22 / 0.95); }
  .output:has(:focus-visible) { outline: 2px solid var(--accent); outline-offset: 2px; }
  .output :global(svg) { flex: none; }
  span { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  select { position: absolute; inset: 0; width: 100%; opacity: 0; font: inherit; cursor: pointer; }
  option { background: #1a1512; color: #f6efe9; }
  option:disabled { color: #8d827b; }
</style>
