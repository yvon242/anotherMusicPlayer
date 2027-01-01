import type { BackgroundMode, Repeat } from './types';

const KEY = 'settings';

const defaults = {
  background: (matchMedia('(prefers-reduced-motion: reduce)').matches ? 'static' : 'waves') as BackgroundMode,
  coverColors: true,
  alwaysOnTop: false,
  volume: 0.4,
  repeat: 'off' as Repeat,
  shuffle: false,
  /** Sortie audio choisie ; null : celle de Windows. */
  output: null as { id: string; name: string } | null,
};

export function load<T>(key: string, fallback: T): T {
  try {
    return JSON.parse(localStorage.getItem(key) ?? '') ?? fallback;
  } catch {
    return fallback;
  }
}

export const settings = $state({ ...defaults, ...load(KEY, {}) });

export const saveSettings = () => localStorage.setItem(KEY, JSON.stringify(settings));
