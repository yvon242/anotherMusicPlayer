export type Palette = [number[], number[], number[]];

/** Teintes de la maquette, utilisées sans pochette. */
export const DEFAULT_PALETTE: Palette = [
  [0.33, 0.2, 0.38],
  [0.44, 0.27, 0.4],
  [0.4, 0.32, 0.27],
];

/** Ramène une couleur à une luminosité où le texte blanc reste lisible. */
function tame(rgb: number[]): number[] {
  const light = 0.3 * rgb[0] + 0.59 * rgb[1] + 0.11 * rgb[2];
  const target = Math.min(Math.max(light, 0.16), 0.32);
  return light < 0.02 ? [target, target, target] : rgb.map((v) => Math.min(0.6, (v * target) / light));
}

/** Trois couleurs moyennes (haut, milieu, bas) de la pochette. */
export async function paletteFrom(url: string): Promise<Palette> {
  const img = new Image();
  img.src = url;
  await img.decode();
  const size = 12;
  const canvas = new OffscreenCanvas(size, size);
  const ctx = canvas.getContext('2d')!;
  ctx.drawImage(img, 0, 0, size, size);
  const { data } = ctx.getImageData(0, 0, size, size);
  const zone = (from: number) => {
    const sum = [0, 0, 0];
    let total = 0;
    for (let i = from * size * 4; i < (from + 4) * size * 4; i += 4) {
      const rgb = [data[i] / 255, data[i + 1] / 255, data[i + 2] / 255];
      // Les couleurs vives comptent davantage que les gris.
      const weight = 0.05 + Math.max(...rgb) - Math.min(...rgb);
      rgb.forEach((v, k) => (sum[k] += v * weight));
      total += weight;
    }
    return tame(sum.map((v) => v / total));
  };
  return [zone(0), zone(4), zone(8)];
}
