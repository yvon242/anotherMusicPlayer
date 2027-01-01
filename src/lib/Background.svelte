<script lang="ts">
  import { onMount } from 'svelte';
  import { DEFAULT_PALETTE, paletteFrom } from './colors';
  import { player } from './player.svelte';
  import { settings } from './settings.svelte';
  import { fragment, VERTEX } from './shaders';
  import type { BackgroundMode } from './types';

  /** Sobriété : 30 images/s, et rien n'est dessiné à l'arrêt ou fenêtre masquée. */
  const FRAME = 1000 / 30;
  const BANDS = 32;

  let { hidden }: { hidden: boolean } = $props();
  let canvas: HTMLCanvasElement;
  let gl: WebGLRenderingContext | null = null;
  let program: WebGLProgram | null = null;
  let raf = 0;
  let last = 0;
  let clock = 40; // évite un départ où tout est aligné
  let speed = 0; // 0 → 1, pour démarrer et s'arrêter en douceur
  let palette = DEFAULT_PALETTE.flat();
  let target = palette;
  const bins = new Uint8Array(512);
  const levels = new Float32Array(BANDS);

  function compile(mode: BackgroundMode) {
    if (!gl) return;
    const shader = (type: number, source: string) => {
      const s = gl!.createShader(type)!;
      gl!.shaderSource(s, source);
      gl!.compileShader(s);
      return s;
    };
    const vs = shader(gl.VERTEX_SHADER, VERTEX);
    const fs = shader(gl.FRAGMENT_SHADER, fragment(mode));
    const next = gl.createProgram()!;
    gl.attachShader(next, vs);
    gl.attachShader(next, fs);
    gl.bindAttribLocation(next, 0, 'p');
    gl.linkProgram(next);
    gl.deleteShader(vs);
    gl.deleteShader(fs);
    if (!gl.getProgramParameter(next, gl.LINK_STATUS)) {
      if (!gl.isContextLost()) console.error('Shader', mode, gl.getShaderInfoLog(fs), gl.getProgramInfoLog(next));
      return;
    }
    if (program) gl.deleteProgram(program);
    program = next;
    gl.useProgram(program);
  }

  function readLevels() {
    if (player.playing) player.spectrum(bins);
    else bins.fill(0);
    for (let i = 0; i < BANDS; i++) {
      // Bandes logarithmiques, comme l'oreille.
      const from = Math.floor(2 ** ((i / BANDS) * 8.3));
      const to = Math.max(from + 1, Math.floor(2 ** (((i + 1) / BANDS) * 8.3)));
      let max = 0;
      for (let k = from; k < to; k++) max = Math.max(max, bins[k]);
      levels[i] += (max / 255 - levels[i]) * 0.4;
    }
  }

  function draw() {
    if (!gl || !program) return;
    // Résolution plafonnée : inutile de dessiner un fond doux en haute densité.
    const scale = Math.min(devicePixelRatio, 1.25);
    const w = Math.max(1, Math.round(canvas.clientWidth * scale));
    const h = Math.max(1, Math.round(canvas.clientHeight * scale));
    if (canvas.width !== w || canvas.height !== h) {
      canvas.width = w;
      canvas.height = h;
      gl.viewport(0, 0, w, h);
    }
    const at = (name: string) => gl!.getUniformLocation(program!, name);
    gl.uniform2f(at('size'), w, h);
    gl.uniform1f(at('time'), clock);
    gl.uniform3fv(at('c1'), palette.slice(0, 3));
    gl.uniform3fv(at('c2'), palette.slice(3, 6));
    gl.uniform3fv(at('c3'), palette.slice(6, 9));
    gl.uniform1fv(at('bands'), levels);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  }

  const moving = () => player.playing && settings.background !== 'static';

  function frame(now: number) {
    raf = requestAnimationFrame(frame);
    const elapsed = now - last;
    if (elapsed < FRAME - 4) return;
    last = now;
    const dt = Math.min(elapsed, 100) / 1000;
    speed += ((moving() ? 1 : 0) - speed) * Math.min(1, dt * 3);
    clock += dt * speed;
    palette = palette.map((v, i) => v + (target[i] - v) * Math.min(1, dt * 3));
    if (settings.background === 'spectrum') readLevels();
    draw();
    const settled = speed < 0.01 && palette.every((v, i) => Math.abs(v - target[i]) < 0.002);
    if (!moving() && settled) stop();
  }

  function stop() {
    cancelAnimationFrame(raf);
    raf = 0;
  }

  /** (Re)lance la boucle ; elle s'arrête d'elle-même une fois l'image stable. */
  function wake() {
    if (raf || hidden || !gl) return;
    last = performance.now();
    raf = requestAnimationFrame(frame);
  }

  onMount(() => {
    gl = canvas.getContext('webgl', { alpha: false, antialias: false, powerPreference: 'low-power' });
    const setup = () => {
      if (!gl) return;
      program = null;
      gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
      gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
      gl.enableVertexAttribArray(0);
      gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
      compile(settings.background);
      wake();
    };
    const lost = (e: Event) => {
      e.preventDefault();
      stop();
    };
    canvas.addEventListener('webglcontextlost', lost);
    canvas.addEventListener('webglcontextrestored', setup);
    setup();
    const resize = new ResizeObserver(() => !raf && draw());
    resize.observe(canvas);
    return () => {
      stop();
      resize.disconnect();
    };
  });

  $effect(() => {
    compile(settings.background);
    wake();
  });

  $effect(() => {
    if (hidden) stop();
    else if (player.playing || !raf) wake();
  });

  $effect(() => {
    const url = settings.coverColors ? player.cover : null;
    let stale = false;
    const apply = (p: number[][]) => {
      if (stale) return;
      target = p.flat();
      wake();
    };
    if (url) paletteFrom(url).then(apply, () => apply(DEFAULT_PALETTE));
    else apply(DEFAULT_PALETTE);
    return () => (stale = true);
  });
</script>

<canvas bind:this={canvas} aria-hidden="true"></canvas>

<style>
  canvas { position: absolute; inset: 0; width: 100%; height: 100%; background: #55355c; }
</style>
