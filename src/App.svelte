<script lang="ts">
  import { getCurrentWebview } from '@tauri-apps/api/webview';
  import { onMount } from 'svelte';
  import defaultCover from './default-cover.svg';
  import Background from './lib/Background.svelte';
  import { time } from './lib/format';
  import Icon, { type IconName } from './lib/Icon.svelte';
  import OutputSelect from './lib/OutputSelect.svelte';
  import { outputs } from './lib/outputs.svelte';
  import { player } from './lib/player.svelte';
  import QueuePanel from './lib/QueuePanel.svelte';
  import SettingsPanel from './lib/SettingsPanel.svelte';
  import { saveSettings, settings } from './lib/settings.svelte';
  import Slider from './lib/Slider.svelte';
  import { drag, win } from './lib/window';

  let panel = $state<'queue' | 'settings' | null>(null);
  let hidden = $state(false);
  let dropping = $state(false);
  let volumeBeforeMute = 0.4;

  const REPEAT = { off: 'Répétition désactivée', all: 'Répéter la file', one: 'Répéter la piste' };

  const TITLES = { queue: "File d'attente", settings: 'Réglages' };

  const togglePanel = (name: 'queue' | 'settings') => (panel = panel === name ? null : name);

  function cycleRepeat() {
    settings.repeat = settings.repeat === 'off' ? 'all' : settings.repeat === 'all' ? 'one' : 'off';
  }
  function toggleShuffle() {
    settings.shuffle = !settings.shuffle;
    player.reorder();
  }
  function toggleMute() {
    if (settings.volume > 0) {
      volumeBeforeMute = settings.volume;
      player.setVolume(0);
    } else player.setVolume(volumeBeforeMute);
  }

  function onkeydown(e: KeyboardEvent) {
    if (e.key === 'Escape') panel = null;
    // Les champs et boutons gardent leur comportement clavier habituel.
    if ((e.target as Element).closest('input, button, select') || e.ctrlKey || e.altKey || e.metaKey) return;
    const actions: Record<string, () => void> = {
      ' ': () => player.toggle(),
      ArrowLeft: () => player.seek(player.time - 5),
      ArrowRight: () => player.seek(player.time + 5),
      ArrowUp: () => player.setVolume(settings.volume + 0.05),
      ArrowDown: () => player.setVolume(settings.volume - 0.05),
      m: toggleMute,
    };
    if (actions[e.key]) {
      e.preventDefault();
      actions[e.key]();
    }
  }

  onMount(() => {
    const report = (e: unknown) => player.notify(String(e));
    player.restore().catch(report);
    outputs.start().catch(report);
    // Un changement de sortie par défaut ne déclenche pas toujours « devicechange ».
    const timer = setInterval(() => !hidden && outputs.refreshSystem(), 5000);

    const updateHidden = async () => (hidden = document.hidden || (await win.isMinimized()));
    document.addEventListener('visibilitychange', updateHidden);
    const unlisten = [
      win.onResized(updateHidden),
      win.onFocusChanged(updateHidden),
      getCurrentWebview().onDragDropEvent(({ payload }) => {
        if (payload.type === 'leave') dropping = false;
        else if (payload.type === 'enter') dropping = true;
        else if (payload.type === 'drop') {
          dropping = false;
          void player.add(payload.paths);
        }
      }),
    ];
    return () => {
      clearInterval(timer);
      unlisten.forEach((u) => u.then((f) => f()));
    };
  });

  $effect(saveSettings);
  $effect(() => void win.setAlwaysOnTop(settings.alwaysOnTop));
</script>

<svelte:window {onkeydown} oncontextmenu={(e) => e.preventDefault()} />

{#snippet action(icon: IconName, label: string, onclick: () => void, on = false)}
  <button class={["icon", { on }]} {onclick} title={label} aria-label={label}><Icon name={icon} /></button>
{/snippet}

<!-- svelte-ignore a11y_no_noninteractive_element_interactions -->
<main onmousedown={drag}>
  <Background {hidden} />
  <div class="content" inert={panel !== null}>
    <section class="track">
      <img src={player.cover ?? defaultCover} alt="" draggable="false" />
      <div class="info">
        <div class="eyebrow">{player.current ? (player.playing ? 'EN LECTURE' : 'EN PAUSE') : 'PRÊT'}</div>
        <h2 title={player.current?.title}>{player.current?.title ?? 'Aucune musique'}</h2>
        {#if player.current}
          <div class="artist">{player.current.artist}</div>
          <div class="album">{player.current.album}</div>
        {:else}
          <div class="artist">Déposez des fichiers ou un dossier</div>
          <button class="open" onclick={() => (panel = 'queue')}>Ajouter de la musique</button>
        {/if}
      </div>
    </section>

    <section>
      <Slider
        value={player.time}
        max={player.duration}
        step={0.1}
        label="Position"
        text="{time(player.time)} sur {time(player.duration)}"
        ring
        disabled={!player.current}
        onchange={(v) => player.seek(v)}
      />
      <div class="times"><span>{time(player.time)}</span><span>{time(player.duration)}</span></div>
    </section>

    <section class="controls">
      <OutputSelect />
      <div class="transport">
        <button class="skip" onclick={() => player.previous()} disabled={!player.current} aria-label="Précédent">
          <svg width="22" height="22" viewBox="0 0 24 24" fill="currentColor"><path d="M3 3h2.500v18H3zM21 4v16L7.500 12z" /></svg>
        </button>
        <button class="play" onclick={() => player.toggle()} disabled={!player.current} aria-label={player.playing ? 'Pause' : 'Lecture'}>
          <svg width="28" height="28" viewBox="0 0 24 24" fill="currentColor">
            <path d={player.playing ? 'M6 4h4v16H6zM14 4h4v16h-4z' : 'M7 3.500v17L21 12z'} />
          </svg>
        </button>
        <button class="skip" onclick={() => player.next()} disabled={!player.current} aria-label="Suivant">
          <svg width="22" height="22" viewBox="0 0 24 24" fill="currentColor"><path d="M18.500 3H21v18h-2.500zM3 4v16l13.500-8z" /></svg>
        </button>
      </div>
      <div class="extras">
        {@render action('shuffle', 'Lecture aléatoire', toggleShuffle, settings.shuffle)}
        {@render action('queue', "File d'attente", () => togglePanel('queue'), panel === 'queue')}
      </div>
    </section>

    <section class="volume">
      {@render action(settings.volume > 0 ? 'volume' : 'muted', settings.volume > 0 ? 'Couper le son' : 'Rétablir le son', toggleMute)}
      <Slider
        value={settings.volume}
        max={1}
        step={0.01}
        label="Volume"
        text="{Math.round(settings.volume * 100)} %"
        onchange={(v) => player.setVolume(v)}
      />
      <span>{Math.round(settings.volume * 100)}%</span>
    </section>
  </div>

  <div class="repeat" inert={panel !== null}>
    <button class={['icon', { on: settings.repeat !== 'off' }]} onclick={cycleRepeat} title={REPEAT[settings.repeat]} aria-label={REPEAT[settings.repeat]}>
      <Icon name="repeat" size={18} />{#if settings.repeat === 'one'}<b>1</b>{/if}
    </button>
  </div>

  <div class="floating" inert={panel !== null}>
    {@render action('sliders', 'Réglages', () => togglePanel('settings'))}
    {@render action('pin', 'Garder au premier plan', () => (settings.alwaysOnTop = !settings.alwaysOnTop), settings.alwaysOnTop)}
    {@render action('minimize', 'Réduire', () => win.minimize())}
    {@render action('close', 'Fermer', () => win.close())}
  </div>

  {#if panel}
    <aside class="panel">
      <div class="panel-title">
        <h2>{TITLES[panel]}</h2>
        {@render action('close', 'Fermer le panneau', () => (panel = null))}
      </div>
      {#if panel === 'queue'}<QueuePanel />{:else}<SettingsPanel />{/if}
    </aside>
  {/if}

  {#if dropping}<div class="drop">Déposez pour ajouter à la file</div>{/if}
  <div class={["toast", { visible: player.message }]} role="status">{player.message}</div>
</main>

<style>
  main { position: relative; height: 100%; overflow: hidden; border-radius: 18px; isolation: isolate; }
  main::after { content: ''; position: absolute; inset: 0; border-radius: inherit; border: 1px solid var(--line); pointer-events: none; }
  .content {
    position: relative; height: 100%; padding: 22px 22px 14px; display: flex; flex-direction: column;
    justify-content: space-between; text-shadow: 0 1px 3px rgb(0 0 0 / 0.35);
  }

  .track { display: flex; gap: 20px; min-height: 0; }
  .track img { width: 143px; height: 143px; flex: none; object-fit: cover; border-radius: 16px; border: 1px solid var(--line); }
  .info { flex: 1; min-width: 0; padding-top: 2px; }
  .info > div, h2 { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .eyebrow { color: #ffa078; font: 600 13px/1.4 var(--display); letter-spacing: 0.02em; }
  h2 { margin: 6px 28px 9px 0; font: 600 20px/1.25 var(--display); }
  .artist { font-size: 16px; color: rgb(246 239 233 / 0.85); }
  .album { color: var(--muted); }
  .open { margin-top: 12px; padding: 7px 14px; border-radius: 10px; background: var(--accent); color: #1c0f08; font-weight: 600; text-shadow: none; }

  .times { display: flex; justify-content: space-between; margin-top: 6px; font-size: 14px; font-variant-numeric: tabular-nums; }

  .controls { display: grid; grid-template-columns: 1fr auto 1fr; align-items: center; }
  .transport { display: flex; align-items: center; gap: 24px; }
  .play {
    width: 69px; height: 69px; display: grid; place-items: center; border-radius: 50%;
    background: var(--accent); color: #2a1208; transition: transform 0.12s, background 0.12s;
  }
  .play:hover:enabled { background: #ff7d45; transform: scale(1.04); }
  .play:active:enabled { transform: scale(0.97); }
  .skip { padding: 9px; opacity: 0.8; }
  .skip:hover:enabled { opacity: 1; }
  .transport button:disabled { opacity: 0.4; cursor: default; }
  .extras { justify-self: end; display: flex; gap: 4px; }

  .volume { display: grid; grid-template-columns: 34px 1fr 44px; align-items: center; gap: 4px; font-size: 14px; }
  .volume > span { text-align: right; font-variant-numeric: tabular-nums; }

  .icon { position: relative; display: grid; place-items: center; width: 34px; height: 34px; border-radius: 9px; opacity: 0.8; }
  .icon:hover { opacity: 1; background: rgb(255 255 255 / 0.1); }
  .icon.on { opacity: 1; color: #ff9a6b; }
  .icon b { position: absolute; font-size: 8px; line-height: 1; }
  .repeat { position: absolute; top: 12px; right: 14px; }

  /* Les boutons de fenêtre n'apparaissent qu'au survol. */
  .floating {
    position: absolute; top: 12px; right: 52px; display: flex; border-radius: 10px;
    background: rgb(26 21 18 / 0.88); opacity: 0; transition: opacity 0.15s;
  }
  main:hover .floating, .floating:focus-within { opacity: 1; }

  .panel {
    position: absolute; inset: 0; z-index: 1; display: flex; flex-direction: column; padding: 14px 18px 16px;
    background: rgb(26 21 18 / 0.97);
  }
  .panel-title { display: flex; justify-content: space-between; align-items: center; margin-bottom: 8px; }
  .panel-title h2 { margin: 0; }

  .drop {
    position: absolute; inset: 10px; z-index: 2; display: grid; place-items: center; border-radius: 12px;
    border: 2px dashed var(--accent); background: rgb(26 21 18 / 0.85); font: 600 19px var(--display);
  }
  .toast {
    position: absolute; bottom: 14px; left: 50%; z-index: 3; max-width: 90%; padding: 8px 14px; border-radius: 10px;
    background: #1a1512; font-size: 13px; transform: translate(-50%, 8px); opacity: 0; pointer-events: none;
    transition: opacity 0.2s, transform 0.2s;
  }
  .toast.visible { opacity: 1; transform: translate(-50%, 0); }
</style>
