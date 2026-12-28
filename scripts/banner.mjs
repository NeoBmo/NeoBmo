// Portada: La noche estrellada en caracteres, con el logo \|° como un astro más.
// El logo no va encima de la pintura: cambia la luz y la dirección del trazo a su
// alrededor, igual que las estrellas de Van Gogh doblan el cielo.
import { document, escape, SIGNAL } from "./svg.mjs";

export const DESCRIPTION = "La noche estrellada dibujada con caracteres. Entre sus estrellas, los trazos forman el logo de NeoBmo: una barra inclinada, una vertical y un círculo.";

const NOISE = "!#$%&*+-/:;<=>?@[]^_{|}~01";
const DENSITY = [[0.2, "."], [0.3, ":"], [0.6, "+"], [0.78, "*"], [0.9, "#"], [Infinity, "@"]];
const STROKES = ["-", "\\", "|", "/"];
const BUCKETS = 14;
const TWINKLES = 5;

/**
 * Geometría del logo, en las unidades de su SVG original (500 × 500). El círculo es
 * algo mayor que el original: a este tamaño, un aro fiel mide menos que un carácter.
 */
const LOGO = {
  bars: [
    { from: [74.5, 121], to: [171.6, 380.4], radius: 15 },
    { from: [250, 121], to: [250, 380.4], radius: 15 },
  ],
  ring: { center: [382, 180], radius: 38, stroke: 11 },
  center: [238.6, 250.6],
  height: 259.4,
};
const STAR = [255, 214, 102];
const LIGHT = [255, 250, 232];
/** Corrige el tinte verdoso de los amarillos de la reproducción. */
const WARMTH = [1.08, 0.97, 1];

/** Generador con semilla: la misma entrada produce el mismo SVG y el diff queda limpio. */
function seeded(seed) {
  return () => (seed = (seed * 48271) % 2147483647) / 2147483647;
}

const clamp = (x) => Math.min(1, Math.max(0, x));
const smooth = (a, b, x) => {
  const t = clamp((x - a) / (b - a));
  return t * t * (3 - 2 * t);
};
const mix = (a, b, t) => a.map((v, i) => v + (b[i] - v) * t);
const round = (n) => +n.toFixed(1);
const hex = (rgb) => "#" + rgb.map((v) => Math.round((clamp(v / 255) * 255) / 17).toString(16)).join("");
const luminance = ([r, g, b]) => (0.2126 * r + 0.7152 * g + 0.0722 * b) / 255;

function segmentDistance([x, y], [ax, ay], [bx, by]) {
  const [dx, dy] = [bx - ax, by - ay];
  const t = clamp(((x - ax) * dx + (y - ay) * dy) / (dx * dx + dy * dy));
  return Math.hypot(x - ax - dx * t, y - ay - dy * t);
}

/** Distancia (px) de un punto a cada pieza del logo; negativa si está dentro. */
function logoDistances({ x, y, height }) {
  const scale = height / LOGO.height;
  return (px, py) => {
    const p = [(px - x) / scale + LOGO.center[0], (py - y) / scale + LOGO.center[1]];
    const bars = Math.min(...LOGO.bars.map(({ from, to, radius }) => segmentDistance(p, from, to) - radius));
    const { center, radius, stroke } = LOGO.ring;
    const fromCenter = Math.hypot(p[0] - center[0], p[1] - center[1]);
    return { bars: bars * scale, ring: (Math.abs(fromCenter - radius) - stroke) * scale, inRing: fromCenter < radius };
  };
}

/** Lee la pintura en píxeles de la portada, con interpolación entre muestras. */
function readPainting({ cols, rows, cellWidth, cellHeight, samplesPerRow, rgb }) {
  const bytes = Buffer.from(rgb, "base64");
  const height = rows * samplesPerRow;
  const at = (col, row, channel) => bytes[(Math.min(height - 1, Math.max(0, row)) * cols + Math.min(cols - 1, Math.max(0, col))) * 3 + channel];
  return (px, py) => {
    const x = px / cellWidth - 0.5;
    const y = (py / cellHeight) * samplesPerRow - 0.5;
    const [col, row] = [Math.floor(x), Math.floor(y)];
    const [u, v] = [x - col, y - row];
    return [0, 1, 2].map((c) =>
      (at(col, row, c) * (1 - u) + at(col + 1, row, c) * u) * (1 - v) + (at(col, row + 1, c) * (1 - u) + at(col + 1, row + 1, c) * u) * v);
  };
}

/** Dirección del trazo: perpendicular al cambio de luz, promediado con sus vecinos. */
function strokeAt(light, px, py) {
  const step = 4.5;
  let a = 0, b = 0, c = 0;
  for (let j = -2; j <= 2; j++) {
    for (let i = -2; i <= 2; i++) {
      const [x, y] = [px + i * step, py + j * step];
      const gx = light(x + step, y) - light(x - step, y);
      const gy = light(x, y + step) - light(x, y - step);
      const weight = Math.exp(-(i * i + j * j) / 4);
      a += weight * gx * gx;
      b += weight * gx * gy;
      c += weight * gy * gy;
    }
  }
  return { angle: 0.5 * Math.atan2(2 * b, a - c) + Math.PI / 2, coherence: Math.hypot(a - c, 2 * b) / (a + c + 1e-6) };
}

function glyphFor(light, angle, coherence) {
  if (light < 0.07) return null;
  if (light >= 0.16 && light < 0.72 && coherence > 0.2) {
    const folded = ((angle % Math.PI) + Math.PI) % Math.PI;
    return STROKES[Math.round(folded / (Math.PI / 4)) % 4];
  }
  return DENSITY.find(([limit]) => light < limit)[1];
}

/**
 * Campo de trazos: lejos del logo manda la pintura; cerca, el trazo gira hasta
 * rodear la figura siguiendo la curva de nivel de la distancia.
 */
function strokeField(light, distances, reach) {
  const field = (x, y) => {
    const { bars, ring } = distances(x, y);
    return Math.min(bars, ring * 0.8);
  };
  return (px, py) => {
    const own = strokeAt(light, px, py);
    const pull = 1 - smooth(0, reach, Math.max(0, field(px, py)));
    const contour = Math.atan2(field(px, py + 2) - field(px, py - 2), field(px + 2, py) - field(px - 2, py)) + Math.PI / 2;
    const s = own.coherence * Math.sin(2 * own.angle) + pull * 1.8 * Math.sin(2 * contour);
    const c = own.coherence * Math.cos(2 * own.angle) + pull * 1.8 * Math.cos(2 * contour);
    return { angle: 0.5 * Math.atan2(s, c), coherence: Math.min(1, Math.hypot(s, c)), pull };
  };
}

/** Pincelada: ruido promediado a lo largo del trazo. Deja vetas que siguen el flujo. */
function brush(stroke, grain) {
  const step = 4;
  return (px, py) => {
    let sum = grain(px, py);
    for (const direction of [1, -1]) {
      let [x, y] = [px, py];
      let heading = stroke(x, y).angle + (direction > 0 ? 0 : Math.PI);
      for (let i = 0; i < 7; i++) {
        x += Math.cos(heading) * step;
        y += Math.sin(heading) * step;
        sum += grain(x, y);
        const next = stroke(x, y).angle;
        heading = Math.cos(next - heading) < 0 ? next + Math.PI : next;
      }
    }
    return clamp((sum / 15 - 0.5) * 3 + 0.5);
  };
}

function grainField(seed, size) {
  const random = seeded(seed);
  const side = 256;
  const values = Array.from({ length: side * side }, random);
  return (x, y) => values[(((Math.floor(y / size) % side) + side) % side) * side + (((Math.floor(x / size) % side) + side) % side)];
}

/** Más contraste y color: sobre negro, los tonos originales se apagan. */
function vivid(color) {
  const light = luminance(color) * 255;
  const gain = 0.72 + 0.75 * smooth(25, 170, light);
  return color.map((v, i) => (light + (v - light) * 1.18) * gain * WARMTH[i] + 6);
}

/** Mezcla la pintura con el campo del logo y devuelve un carácter por celda. */
function composeCells(painting, logo) {
  const { cols, rows, cellWidth, cellHeight } = painting;
  const colorAt = readPainting(painting);
  const distances = logoDistances(logo);
  const reach = logo.height * 0.5;
  const stroke = strokeField((x, y) => luminance(colorAt(x, y)), distances, reach);
  const streak = brush(stroke, grainField(1853, 4.5));
  const cells = [];

  for (let row = 0; row < rows; row++) {
    for (let col = 0; col < cols; col++) {
      const px = (col + 0.5) * cellWidth;
      const py = (row + 0.5) * cellHeight;
      const { bars, ring, inRing } = distances(px, py);
      const distance = Math.min(bars, ring);
      const { angle, coherence, pull } = stroke(px, py);
      const vein = streak(px, py);
      // Núcleo del logo con borde blando: la luz se derrama en el cielo.
      const core = 1 - smooth(-cellWidth * 0.6, cellWidth * 0.7, distance);
      const warm = 1 - smooth(-10, 50, ring - bars);

      const ripple = 0.5 + 0.5 * Math.cos((distance / (logo.height * 0.1)) * Math.PI);
      const halo = pull ** 1.5 * ripple * (inRing ? 0 : 1);
      const hollow = inRing ? 0.35 : 1;
      const sky = vivid(colorAt(px, py)).map((v) => v * (1 - pull * 0.45 * (1 - ripple)) * (0.72 + 0.56 * vein) * hollow);
      const glow = mix([96, 158, 235], STAR, warm * 0.85 + 0.15 * vein).map((v) => v * (0.45 + 0.6 * vein));
      const body = mix(mix(LIGHT, [186, 220, 255], (1 - vein) * 0.6), STAR, warm).map((v) => v * (0.94 + 0.12 * vein));
      const color = mix(mix(sky, glow, halo * 0.75), body, core);

      const light = clamp(luminance(color));
      const glyph = core > 0.5 ? (vein > 0.4 ? "@" : "#") : glyphFor(light, angle, coherence);
      if (glyph) cells.push({ px: px - cellWidth * 0.5, py: (row + 0.8) * cellHeight, glyph, color, light, distance, inside: core > 0.5 });
    }
  }
  return cells;
}

/** Un grupo por animación y, dentro, un texto por color: se animan decenas de nodos, no miles. */
function glyphRuns(items) {
  const batches = new Map();
  for (const { className, fill, glyph, px, py } of items) {
    if (!batches.has(className)) batches.set(className, new Map());
    const runs = batches.get(className);
    if (!runs.has(fill)) runs.set(fill, { x: [], y: [], text: "" });
    const run = runs.get(fill);
    run.x.push(round(px));
    run.y.push(round(py));
    run.text += glyph;
  }
  const text = ([fill, { x, y, text }]) => `<text fill="${fill}" x="${x.join(" ")}" y="${y.join(" ")}">${escape(text)}</text>`;
  return [...batches].map(([className, runs]) => `<g class="${className}">${[...runs].map(text).join("\n")}</g>`).join("\n");
}

/** El logo se enciende primero y la noche se forma desde él hacia los bordes. */
function paintingLayer(cells, width) {
  const random = seeded(1890);
  return glyphRuns(cells.map((cell) => {
    const order = cell.inside ? random() * 0.12 : 0.1 + (cell.distance / (width * 0.62)) * 0.65 + (1 - cell.light) * 0.1 + random() * 0.15;
    const bucket = Math.min(BUCKETS - 1, Math.floor(clamp(order) * BUCKETS));
    const twinkle = !cell.inside && cell.light > 0.5 && random() < 0.55 ? ` t${Math.floor(random() * TWINKLES)}` : "";
    return { ...cell, fill: hex(cell.color), className: `p${bucket}${twinkle}` };
  }));
}

/** Ruido inicial: caracteres sueltos por toda la portada que ceden su sitio a la pintura. */
function noiseLayer({ width, height, count }) {
  const random = seeded(1889);
  return glyphRuns(Array.from({ length: count }, () => ({
    className: `n${Math.floor(random() * BUCKETS)}`,
    fill: SIGNAL,
    glyph: NOISE[Math.floor(random() * NOISE.length)],
    px: random() * width,
    py: random() * height,
  })));
}

function styles(glyph) {
  const each = (count, rule) => Array.from({ length: count }, (_, i) => rule(i)).join("");
  return `text{font-size:${glyph}px;font-weight:700}
[class^=p]{animation:arrive .7s both}
[class^=n]{opacity:0;animation:noise 2.4s both}
${each(BUCKETS, (i) => `.p${i}{animation-delay:${(0.7 + i * 0.16).toFixed(2)}s}.n${i}{animation-delay:${(i * 0.06).toFixed(2)}s}`)}
[class*=" t"]{animation:arrive .7s both,twinkle 5s ease-in-out infinite}
${each(BUCKETS, (i) => each(TWINKLES, (j) => `.p${i}.t${j}{animation-delay:${(0.7 + i * 0.16).toFixed(2)}s,${4 + j}s}`))}
@keyframes arrive{from{opacity:0}}
@keyframes noise{0%{opacity:0}10%,50%{opacity:.8}100%{opacity:0}}
@keyframes twinkle{50%{opacity:.45}}
@media (prefers-reduced-motion:reduce){*{animation:none!important}}`;
}

export function buildBanner({ painting, logo, glyph, noise }) {
  const width = painting.cols * painting.cellWidth;
  const height = Math.round(painting.rows * painting.cellHeight);
  const place = { x: logo.x * width, y: logo.y * height, height: logo.height * height };
  return document({
    width: Math.round(width), height, description: DESCRIPTION, styles: styles(glyph),
    body: `${paintingLayer(composeCells(painting, place), width)}\n${noiseLayer({ width, height, count: noise })}`,
  });
}
