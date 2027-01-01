import type { BackgroundMode } from './types';

export const VERTEX = `attribute vec2 p; void main() { gl_Position = vec4(p, 0., 1.); }`;

const COMMON = `
precision highp float;
uniform vec2 size;
uniform float time;
uniform vec3 c1, c2, c3;
uniform float bands[32];

float hash(float n) { return fract(sin(n * 127.1) * 43758.5453); }

// Dégradé de base, animé très lentement.
vec3 base(vec2 uv) {
  float a = .5 + .5 * sin(uv.x * 2.6 + time * .07 + uv.y * 1.3);
  float b = .5 + .5 * sin(uv.y * 3.1 - time * .05 + uv.x * 1.7 + 2.);
  return mix(mix(c1, c2, a), c3, b * .55);
}

float disc(vec2 p, vec2 c, float r, float soft) { return smoothstep(r + soft, r - soft, length(p - c)); }

// Bulles translucides qui montent doucement.
float bubbles(vec2 p, float ratio) {
  float v = 0.;
  for (int i = 0; i < 6; i++) {
    float n = float(i) + 1.;
    float r = .045 + .035 * hash(n);
    float y = fract(hash(n * 3.) + time * (.006 + .008 * hash(n * 5.))) * 1.3 - .15;
    vec2 c = vec2((hash(n * 7.) + .03 * sin(time * .2 + n)) * ratio, y);
    float d = length(p - c);
    v += .07 * smoothstep(r + .003, r - .003, d) + .13 * smoothstep(.005, 0., abs(d - r));
  }
  return v;
}

float dots(vec2 p, float ratio) {
  float v = 0.;
  for (int i = 0; i < 14; i++) {
    float n = float(i) + 20.;
    vec2 c = vec2(hash(n) * ratio, fract(hash(n * 2.) + time * .01 * hash(n * 4.)));
    v += disc(p, c, .002 + .004 * hash(n * 6.), .002) * (.25 + .25 * sin(time * .6 + n));
  }
  return v;
}
`;

const wrap = (body: string) => `${COMMON}
void main() {
  vec2 uv = gl_FragCoord.xy / size;
  float ratio = size.x / size.y;
  vec2 p = vec2(uv.x * ratio, uv.y);
  vec3 col = base(uv);
  ${body}
  col *= .72 + .28 * smoothstep(0., .5, uv.y);
  gl_FragColor = vec4(col, 1.);
}`;

const WAVES = wrap(`
  for (int i = 0; i < 3; i++) {
    float n = float(i);
    float y = .5 - n * .15 + .045 * sin(uv.x * (4. + n) + time * (.16 + .05 * n) + n * 2.);
    col = mix(col, mix(c2, c1, n * .5) * .8, .26 * smoothstep(.004, -.004, uv.y - y));
  }
  for (int i = 0; i < 5; i++) {
    float n = float(i);
    float y = .24 + .035 * n + (.05 + .02 * n) * sin(uv.x * (3. + n * .8) + time * (.2 + .04 * n) + n * 1.4);
    col += vec3(.95, .85, 1.) * .26 * smoothstep(.006, 0., abs(uv.y - y));
  }
  col += bubbles(p, ratio) + dots(p, ratio);
`);

const SOURCES: Record<BackgroundMode, string> = {
  waves: WAVES,
  static: WAVES, // même image, dessinée une seule fois
  aurora: wrap(`
  col *= .6;
  for (int i = 0; i < 4; i++) {
    float n = float(i);
    float y = .35 + .13 * n + .1 * sin(uv.x * (2. + n) + time * (.15 + .04 * n) + n)
                            + .04 * sin(uv.x * 7. - time * .3 + n * 3.);
    float d = uv.y - y;
    float glow = exp(-abs(d) * (d > 0. ? 6. : 20.));
    col += mix(c2, c3, .5 + .5 * sin(n * 2. + uv.x * 2.)) * glow * .5;
  }
  col += dots(p, ratio);
`),
  particles: wrap(`
  col *= .7;
  for (int i = 0; i < 36; i++) {
    float n = float(i) + 40.;
    float depth = .3 + .7 * hash(n * 9.);
    vec2 c = vec2(fract(hash(n) + time * .012 * depth) * (ratio + .1) - .05,
                  fract(hash(n * 2.) + time * .02 * depth) * 1.1 - .05);
    c.x += .02 * sin(time * .5 * depth + n);
    float r = .004 + .012 * depth * hash(n * 5.);
    float d = length(p - c);
    col += mix(vec3(1.), c2 * 2., hash(n * 3.)) * (.55 * smoothstep(r, r * .4, d) + .0012 / (d + .012)) * depth;
  }
`),
  spectrum: wrap(`
  col *= .65;
  float slot = uv.x * 32.;
  float level = 0.;
  for (int i = 0; i < 32; i++) if (float(i) == floor(slot)) level = bands[i];
  float x = abs(fract(slot) - .5);
  float bar = smoothstep(.36, .3, x) * smoothstep(.006, -.006, uv.y - (.015 + level * .62));
  col = mix(col, mix(c2 * 1.7, vec3(1., .62, .38), uv.y * 1.4), bar * .5);
  col += dots(p, ratio);
`),
};

export const fragment = (mode: BackgroundMode) => SOURCES[mode];
