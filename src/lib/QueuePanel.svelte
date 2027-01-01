<script lang="ts">
  import { open, save } from '@tauri-apps/plugin-dialog';
  import { time } from './format';
  import Icon from './Icon.svelte';
  import { player } from './player.svelte';

  const AUDIO = ['mp3', 'flac', 'm4a', 'aac', 'ogg', 'oga', 'opus', 'wav'];
  const PLAYLISTS = ['m3u8', 'm3u'];

  let current = $state<HTMLElement>();
  $effect(() => current?.scrollIntoView({ block: 'nearest' }));

  async function addFiles() {
    const paths = await open({
      multiple: true,
      filters: [{ name: 'Musique et playlists', extensions: [...AUDIO, ...PLAYLISTS] }],
    });
    if (paths) await player.add(paths);
  }
  async function addFolder() {
    const path = await open({ directory: true });
    if (path) await player.add([path]);
  }
  async function savePlaylist() {
    const path = await save({ defaultPath: 'Ma playlist.m3u8', filters: [{ name: 'Playlist', extensions: ['m3u8'] }] });
    if (path) await player.savePlaylist(path);
  }
</script>

<div class="tools">
  <button onclick={addFiles}><Icon name="file" size={16} />Fichiers</button>
  <button onclick={addFolder}><Icon name="folder" size={16} />Dossier</button>
  <button onclick={savePlaylist} disabled={!player.queue.length}><Icon name="save" size={16} />Enregistrer</button>
  <button class="clear" onclick={() => player.clear()} disabled={!player.queue.length}>Vider</button>
</div>

{#if player.queue.length}
  <ol>
    {#each player.queue as track (track)}
      <li class={{ active: track === player.current }}>
        {#if track === player.current}<span bind:this={current}></span>{/if}
        <button class="track" onclick={() => player.playTrack(track)} aria-current={track === player.current}>
          <span class="name">{track.title}<small>{track.artist}</small></span>
          <time>{track.duration ? time(track.duration) : ''}</time>
        </button>
        <button class="remove" onclick={() => player.remove(track)} aria-label="Retirer {track.title}">
          <Icon name="close" size={13} />
        </button>
      </li>
    {/each}
  </ol>
{:else}
  <p>Déposez ici des fichiers, un dossier ou une playlist M3U.</p>
{/if}

<style>
  .tools { display: flex; gap: 6px; margin-bottom: 10px; }
  .tools button {
    display: flex; align-items: center; gap: 6px; padding: 5px 10px;
    border-radius: 8px; background: rgb(255 255 255 / 0.08); font-size: 13px;
  }
  .tools button:hover:enabled { background: rgb(255 255 255 / 0.16); }
  .tools button:disabled { opacity: 0.4; cursor: default; }
  .tools .clear { margin-left: auto; }
  ol { flex: 1; min-height: 0; overflow-y: auto; margin: 0; padding: 0; list-style: none; scrollbar-width: thin; }
  li { display: flex; align-items: center; border-radius: 8px; content-visibility: auto; contain-intrinsic-size: auto 44px; }
  li:hover, li:focus-within { background: rgb(255 255 255 / 0.07); }
  .track { flex: 1; min-width: 0; display: flex; align-items: center; gap: 12px; padding: 4px 8px; text-align: left; }
  .name { flex: 1; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; font-size: 14px; }
  small { display: block; min-height: 16px; overflow: hidden; text-overflow: ellipsis; color: var(--muted); font-size: 12px; }
  .active .name { color: #ff9a6b; }
  time { color: var(--muted); font-size: 12px; font-variant-numeric: tabular-nums; }
  .remove { padding: 8px; opacity: 0; }
  li:hover .remove, .remove:focus-visible { opacity: 0.8; }
  p { margin: auto; color: var(--muted); }
</style>
