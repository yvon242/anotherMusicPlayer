<script lang="ts" module>
  /** Tracés sur une grille 24×24. */
  const PATHS = {
    sliders: 'M3 8h9.5M17.500 8H21M17.500 8a2.500 2.500 0 1 1-5 0 2.500 2.500 0 0 1 5 0zM3 16h3.500M11.500 16H21M11.500 16a2.500 2.500 0 1 1-5 0 2.500 2.500 0 0 1 5 0z',
    minimize: 'M4 5h16v11H4zM9 20h6M9.5 9.5L12 12l2.5-2.5',
    pin: 'M9 3h6l-1 7 4 3v2H6v-2l4-3zM12 15v6',
    shuffle: 'M3 7h3.5c5 0 6 10 11 10H21M3 17h3.5c1.8 0 3-1.300 4-3M13.500 10c1-1.700 2.200-3 4-3H21M18.500 4.500L21 7l-2.500 2.500M18.500 14.500L21 17l-2.500 2.500',
    close: 'M5 5l14 14M19 5L5 19',
    bluetooth: 'M7 7.5l10 9-5 4.5V3l5 4.5-10 9',
    speaker: 'M6 3h12v18H6zM12 11a3.2 3.2 0 1 0 0 6.4 3.2 3.2 0 0 0 0-6.4zM12 6.5v.5',
    volume: 'M4 9.5v5h3.5L12 18.5v-13L7.5 9.5zM15.5 9.5a4 4 0 0 1 0 5M18 7a7.5 7.5 0 0 1 0 10',
    muted: 'M4 9.5v5h3.5L12 18.5v-13L7.5 9.5zM16 9.5l5 5M21 9.5l-5 5',
    repeat: 'M19.5 12a7.5 7.5 0 1 1-2.6-5.7M19.8 3v4.5h-4.5',
    queue: 'M4 6h16M4 11h16M4 16h8M16 14.500v6l5-3z',
    file: 'M12 5v14M5 12h14',
    folder: 'M3 6h6l2 2.500h10V19H3z',
    save: 'M12 4v11M7.500 11l4.500 4.500 4.500-4.500M4 20h16',
  };
  export type IconName = keyof typeof PATHS;
</script>

<script lang="ts">
  let { name, size = 20 }: { name: IconName; size?: number } = $props();
</script>

<svg
  width={size}
  height={size}
  viewBox="0 0 24 24"
  fill="none"
  stroke="currentColor"
  stroke-width="1.8"
  stroke-linecap="round"
  stroke-linejoin="round"
  aria-hidden="true"><path d={PATHS[name]} /></svg>
