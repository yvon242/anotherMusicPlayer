import { convertFileSrc, invoke } from '@tauri-apps/api/core';
import { load, settings } from './settings.svelte';
import type { Track } from './types';

const QUEUE = 'queue';
const POSITION = 'position';

/** `setSinkId` manque encore aux types DOM de TypeScript. */
type SinkContext = AudioContext & { sinkId: string; setSinkId(id: string): Promise<void> };

const shuffled = <T>(items: T[]) => {
  const a = [...items];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
};

class Player {
  queue = $state.raw<Track[]>([]);
  current = $state.raw<Track | null>(null);
  playing = $state(false);
  time = $state(0);
  duration = $state(0);
  cover = $state<string | null>(null);
  message = $state('');

  /** Ordre de lecture : la file elle-même, ou son mélange en mode aléatoire. */
  #order: Track[] = [];
  #audio = new Audio();
  #context?: SinkContext;
  #sink = '';
  #gain?: GainNode;
  #analyser?: AnalyserNode;
  #failures = 0;
  #messageTimer = 0;

  constructor() {
    const a = this.#audio;
    a.crossOrigin = 'anonymous'; // requis par l'analyseur de spectre
    a.addEventListener('play', () => (this.playing = true));
    a.addEventListener('pause', () => {
      this.playing = false;
      this.#savePosition();
    });
    a.addEventListener('timeupdate', () => (this.time = a.currentTime));
    a.addEventListener('playing', () => (this.#failures = 0));
    a.addEventListener('durationchange', () => {
      if (Number.isFinite(a.duration)) this.duration = a.duration;
    });
    a.addEventListener('ended', () => this.#ended());
    a.addEventListener('error', () => this.#failed());
    addEventListener('pagehide', () => this.#savePosition());

    const session = navigator.mediaSession;
    session.setActionHandler('play', () => this.play());
    session.setActionHandler('pause', () => a.pause());
    session.setActionHandler('previoustrack', () => this.previous());
    session.setActionHandler('nexttrack', () => this.next());
    session.setActionHandler('seekto', (d) => this.seek(d.seekTime ?? 0));
  }

  // --- File d'attente -----------------------------------------------------

  async restore() {
    const paths = load<string[]>(QUEUE, []);
    if (!paths.length) return;
    // La file enregistrée n'est pas réécrite : un disque débranché ne doit pas la vider.
    const { tracks } = await this.#scan(paths);
    const last = load<{ path: string; time: number } | null>(POSITION, null);
    this.queue = tracks;
    const track = tracks.find((t) => t.path === last?.path) ?? tracks[0];
    this.reorder(track);
    if (track) {
      this.#open(track);
      if (track.path === last?.path) this.seek(last.time);
    }
  }

  /** Ajoute fichiers, dossiers ou playlists ; `replace` repart d'une file vide. */
  async add(paths: string[], replace = false) {
    try {
      const { tracks, skipped } = await this.#scan(paths);
      if (skipped) this.notify(`${skipped} fichier(s) introuvable(s) ou non pris en charge`);
      if (!tracks.length) {
        if (!skipped) this.notify('Aucun fichier audio trouvé');
        return;
      }
      const start = replace || !this.current;
      this.queue = replace ? tracks : [...this.queue, ...tracks];
      const added = settings.shuffle ? shuffled(tracks) : tracks;
      this.#order = replace ? added : [...this.#order, ...added];
      this.#saveQueue();
      if (start) this.playTrack(added[0]);
    } catch (e) {
      this.notify(`Ajout impossible : ${e}`);
    }
  }

  remove(track: Track) {
    const next = this.#neighbour(1, true);
    this.queue = this.queue.filter((t) => t !== track);
    this.#order = this.#order.filter((t) => t !== track);
    this.#saveQueue();
    if (track !== this.current) return;
    if (next && next !== track) this.#open(next, this.playing);
    else this.#reset();
  }

  clear() {
    this.queue = this.#order = [];
    this.#saveQueue();
    this.#reset();
  }

  async savePlaylist(path: string) {
    try {
      await invoke('save_playlist', { path, entries: this.queue });
      this.notify('Playlist enregistrée');
    } catch (e) {
      this.notify(`Enregistrement impossible : ${e}`);
    }
  }

  /** À appeler quand le mode aléatoire change. */
  reorder(first = this.current) {
    this.#order = !settings.shuffle
      ? this.queue
      : [...(first ? [first] : []), ...shuffled(this.queue.filter((t) => t !== first))];
  }

  // --- Lecture ------------------------------------------------------------

  playTrack(track: Track) {
    this.#open(track, true);
  }

  play() {
    if (!this.current) return;
    this.#connect();
    // Un échec de lecture est signalé par l'événement « error » ;
    // une interruption par un changement de piste est normale.
    this.#audio.play().catch(() => {});
  }

  toggle() {
    if (this.playing) this.#audio.pause();
    else this.play();
  }

  next() {
    const track = this.#neighbour(1, true);
    if (track) this.playTrack(track);
  }

  previous() {
    if (this.#audio.currentTime > 3) return this.seek(0);
    const track = this.#neighbour(-1, true);
    if (track) this.playTrack(track);
  }

  seek(seconds: number) {
    if (!this.current) return;
    this.time = Math.max(0, Math.min(seconds, this.duration || seconds));
    this.#audio.currentTime = this.time;
  }

  setVolume(volume: number) {
    settings.volume = Math.max(0, Math.min(1, volume));
    this.#applyVolume();
  }

  /** Identifiant d'une sortie audio, ou '' pour suivre Windows. */
  async setOutput(id: string) {
    this.#sink = id;
    if (this.#context && this.#context.sinkId !== id) await this.#context.setSinkId(id);
  }

  /** Remplit `bins` avec le spectre courant (0 à 255). */
  spectrum(bins: Uint8Array<ArrayBuffer>) {
    this.#analyser?.getByteFrequencyData(bins);
  }

  notify(text: string) {
    this.message = text;
    clearTimeout(this.#messageTimer);
    this.#messageTimer = setTimeout(() => (this.message = ''), 4000);
  }

  // --- Interne ------------------------------------------------------------

  #scan(paths: string[]) {
    return invoke<{ tracks: Track[]; skipped: number }>('scan_paths', { paths });
  }

  #open(track: Track, autoplay = false) {
    this.current = track;
    this.time = 0;
    this.duration = track.duration;
    this.#audio.src = convertFileSrc(track.path);
    if (autoplay) this.play();
    this.#savePosition();
    this.#loadCover(track);
  }

  async #loadCover(track: Track) {
    const bytes = await invoke<ArrayBuffer>('get_cover', { path: track.path }).catch(() => null);
    if (this.current !== track) return; // piste changée entre-temps
    this.#setCover(bytes?.byteLength ? URL.createObjectURL(new Blob([bytes])) : null);
    navigator.mediaSession.metadata = new MediaMetadata({
      title: track.title,
      artist: track.artist,
      album: track.album,
      artwork: this.cover ? [{ src: this.cover }] : [],
    });
  }

  #setCover(url: string | null) {
    if (this.cover) URL.revokeObjectURL(this.cover);
    this.cover = url;
  }

  #reset() {
    this.#audio.pause();
    this.#audio.removeAttribute('src');
    this.current = null;
    this.time = this.duration = 0;
    this.#setCover(null);
    navigator.mediaSession.metadata = null;
  }

  #neighbour(step: number, wrap: boolean): Track | undefined {
    const n = this.#order.length;
    if (!n) return;
    const i = this.#order.indexOf(this.current!) + step;
    return wrap ? this.#order[(i + n) % n] : this.#order[i];
  }

  #ended() {
    if (settings.repeat === 'one') {
      this.seek(0);
      return this.play();
    }
    const track = this.#neighbour(1, settings.repeat === 'all');
    if (track) this.playTrack(track);
    else this.seek(0);
  }

  #failed() {
    if (!this.current) return;
    this.notify(`Lecture impossible : ${this.current.title}`);
    const track = this.#neighbour(1, false);
    // Une seule passe : si rien n'est lisible, on s'arrête.
    if (track && ++this.#failures < this.#order.length) this.playTrack(track);
    else this.playing = false;
  }

  /** audio → analyseur → volume : le spectre ne dépend pas du volume. */
  #connect() {
    if (!this.#context) {
      const ctx = (this.#context = new AudioContext({ latencyHint: 'playback' }) as SinkContext);
      this.#analyser = new AnalyserNode(ctx, { fftSize: 1024, smoothingTimeConstant: 0.82 });
      this.#gain = new GainNode(ctx);
      ctx.createMediaElementSource(this.#audio).connect(this.#analyser).connect(this.#gain).connect(ctx.destination);
      this.#applyVolume();
      this.setOutput(this.#sink).catch((e) => this.notify(`Sortie audio indisponible : ${e}`));
    }
    if (this.#context.state !== 'running') void this.#context.resume();
  }

  #applyVolume() {
    // Courbe quadratique, plus proche de la perception que le gain linéaire.
    if (this.#gain) this.#gain.gain.value = settings.volume ** 2;
  }

  #saveQueue() {
    localStorage.setItem(QUEUE, JSON.stringify(this.queue.map((t) => t.path)));
  }

  #savePosition() {
    if (this.current)
      localStorage.setItem(POSITION, JSON.stringify({ path: this.current.path, time: this.#audio.currentTime }));
  }
}

export const player = new Player();
