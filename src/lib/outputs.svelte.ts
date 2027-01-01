import { invoke } from '@tauri-apps/api/core';
import { t } from './i18n';
import { player } from './player.svelte';
import { settings } from './settings.svelte';

export interface Output {
  id: string;
  name: string;
  bluetooth: boolean;
}

/** « Casque (WH-1000XM4) (Bluetooth) » → nom sans les suffixes ajoutés par Chromium. */
function parse({ deviceId, label }: MediaDeviceInfo): Output {
  const name = label.replace(/ \((Bluetooth|[0-9a-f]{4}:[0-9a-f]{4})\)$/i, '');
  return { id: deviceId, name, bluetooth: /\(Bluetooth\)$/i.test(label) };
}

/**
 * Nom court pour la pastille, comme `default_device` côté Rust : « Casque (WH-1000XM4) »
 * → « WH-1000XM4 » en Bluetooth ; sinon « PLE2483H (pilote audio) » → « PLE2483H ».
 */
function short({ name, bluetooth }: Output): string {
  const parts = name.match(/^([^(]+) \((.+)\)$/);
  return parts ? parts[bluetooth ? 2 : 1] : name;
}

class Outputs {
  list = $state.raw<Output[]>([]);
  /** Sortie par défaut de Windows. */
  system = $state.raw<{ name: string; bluetooth: boolean } | null>(null);
  /** Sortie choisie, si elle est branchée ; sinon on suit Windows. */
  selected = $derived(this.list.find((o) => o.id === settings.output?.id) ?? null);
  label = $derived(this.selected ? short(this.selected) : (this.system?.name ?? t.output));
  bluetooth = $derived((this.selected ?? this.system)?.bluetooth ?? false);
  missing = $derived(settings.output && !this.selected ? settings.output.name : null);

  async start() {
    navigator.mediaDevices.addEventListener('devicechange', () => this.refresh());
    await invoke('allow_device_names').catch((e) => console.warn('Noms des sorties indisponibles', e));
    await this.refresh();
  }

  async refresh() {
    const [devices] = await Promise.all([navigator.mediaDevices.enumerateDevices(), this.refreshSystem()]);
    this.list = devices
      .filter((d) => d.kind === 'audiooutput' && d.label && !['', 'default', 'communications'].includes(d.deviceId))
      .map(parse);
    await this.#apply();
  }

  async refreshSystem() {
    this.system = await invoke<typeof this.system>('output_device').catch(() => null);
  }

  /** `null` : suivre la sortie par défaut de Windows. */
  async select(output: Output | null) {
    settings.output = output && { id: output.id, name: output.name };
    await this.#apply();
  }

  async #apply() {
    try {
      await player.setOutput(this.selected?.id ?? '');
    } catch (e) {
      settings.output = null;
      await player.setOutput('').catch(() => {});
      player.notify(t.outputFailed(e));
    }
  }
}

export const outputs = new Outputs();
