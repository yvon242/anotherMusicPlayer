import { getCurrentWindow } from '@tauri-apps/api/window';

export const win = getCurrentWindow();

/** Déplace la fenêtre quand on saisit une zone sans contrôle. */
export function drag(e: MouseEvent) {
  if (e.button === 0 && !(e.target as Element).closest('button, input, select, .panel')) void win.startDragging();
}
