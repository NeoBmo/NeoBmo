// Portada: el logo \|° escrito con sus propios caracteres y, a su lado, La noche estrellada.
// Como en neobmo.github.io, todo nace del ruido y cada pocos segundos una ola lo cruza:
// el logo suelta chispas, la pintura se deshace en caracteres y los dos se rehacen.
import { document, escape, SIGNAL } from "./svg.mjs";

const DESCRIPTION = "El logo de NeoBmo, una barra inclinada, una vertical y un símbolo de grado, escrito con caracteres junto a La noche estrellada de Van Gogh, también hecha de caracteres.";
const CAPTION = { title: "La noche estrellada", rest: " · Vincent van Gogh, 1889" };

const NOISE = "!#$%&*+-/:;<=>?@[]^_{|}~01";
const DENSITY = [[0.12, "."], [0.2, ":"], [0.46, "+"], [0.56, "*"], [0.65, "#"], [Infinity, "@"]];
const STROKES = ["-", "\\", "|", "/"];
/** Por debajo de esta luz no se escribe nada: el negro también dibuja. */
const DARK = 0.055;

/** Ancho de un carácter de JetBrains Mono y altura de su centro, como parte de su cuerpo. */
const ADVANCE = 0.6;
const MIDDLE = 0.36;

/** Turnos en los que llegan los caracteres al empezar. */
const TURNS = 14;
const TWINKLES = 5;
/** Segundos entre dos olas, cuándo sale la primera, lo que tarda en cruzar y sus franjas. */
const WAVE = { every: 14, first: 6, travel: 2.6, bands: 22 };
/** Capas de ruido, de la lejana a la cercana: opacidad y cuánto vagan. */
const LAYERS = [
  { alpha: [0.22, 0.34], drift: [10, -6], seconds: 17 },
  { alpha: [0.34, 0.5], drift: [-16, 8], seconds: 13 },
  { alpha: [0.55, 0.8], drift: [22, 10], seconds: 19 },
];

/** Generador con semilla: la misma entrada produce el mismo SVG y el diff queda limpio. */
function seeded(seed) {
  return () => (seed = (seed * 48271) % 2147483647) / 2147483647;
}

const clamp = (x) => Math.min(1, Math.max(0, x));
const smooth = (a, b, x) => {
  const t = clamp((x - a) / (b - a));
  return t * t * (3 - 2 * t);
};
const round = (n) => +n.toFixed(1);
const range = (count, item) => Array.from({ length: count }, (_, i) => item(i));
const pick = (random, list) => list[Math.floor(random() * list.length)];
const hex = (rgb) => "#" + rgb.map((v) => Math.round(clamp(v / 255) * 15).toString(16)).join("");
const luminance = ([r, g, b]) => (0.2126 * r + 0.7152 * g + 0.0722 * b) / 255;

/** Color de la pintura en un punto, con coordenadas de 0 a 1 e interpolación. */
function readPainting({ width, height, rgb }) {
  const bytes = Buffer.from(rgb, "base64");
  const at = (x, y, c) => bytes[(Math.min(height - 1, Math.max(0, y)) * width + Math.min(width - 1, Math.max(0, x))) * 3 + c];
  return (u, v) => {
    const [x, y] = [u * width - 0.5, v * height - 0.5];
    const [col, row] = [Math.floor(x), Math.floor(y)];
    const [s, t] = [x - col, y - row];
    return [0, 1, 2].map((c) =>
      (at(col, row, c) * (1 - s) + at(col + 1, row, c) * s) * (1 - t) + (at(col, row + 1, c) * (1 - s) + at(col + 1, row + 1, c) * s) * t);
  };
}

/** Dirección de la pincelada: perpendicular al cambio de luz, promediado con sus vecinos. */
function strokeAt(light, px, py, step) {
  let a = 0, b = 0, c = 0;
  for (let j = -2; j <= 2; j++) {
    for (let i = -2; i <= 2; i++) {
      const [x, y] = [px + i * step, py + j * step];
      const gx = light(x + step, y) - light(x - step, y);
      const gy = light(x, y + step) - light(x, y - step);
      a += gx * gx;
      b += gx * gy;
      c += gy * gy;
    }
  }
  return { angle: 0.5 * Math.atan2(2 * b, a - c) + Math.PI / 2, coherence: Math.hypot(a - c, 2 * b) / (a + c + 1e-6) };
}

function glyphFor(light, { angle, coherence }) {
  if (light < DARK) return null;
  if (light >= 0.13 && light < 0.53 && coherence > 0.2) {
    const folded = ((angle % Math.PI) + Math.PI) % Math.PI;
    return STROKES[Math.round(folded / (Math.PI / 4)) % 4];
  }
  return DENSITY.find(([limit]) => light < limit)[1];
}

/** El cielo se hunde y la luz sube: un carácter cubre poco de su celda y todo se apagaría. */
function vivid(color) {
  const light = luminance(color);
  const grey = light * 255;
  const gain = 1.02 + 0.5 * smooth(0.28, 0.6, light);
  return color.map((v) => (grey + (v - grey) * 1.12) * gain + 12);
}

/**
 * La pintura entera dentro de su marco. Por los lados indicados en `dissolve` (px) se
 * deshace: el borde ondula y suelta caracteres que pierden el color al alejarse.
 */
function paintingItems(painting, { frame, cell, loose, dissolve, logo, caption, waveAt, random }) {
  const colorAt = readPainting(painting);
  const light = (x, y) => luminance(colorAt((x - frame.x) / frame.width, (y - frame.y) / frame.height));
  const items = [];
  const strays = [];

  for (let py = frame.y + cell.height / 2; py < frame.y + frame.height; py += cell.height) {
    for (let px = frame.x + cell.width / 2; px < frame.x + frame.width; px += cell.width) {
      const color = colorAt((px - frame.x) / frame.width, (py - frame.y) / frame.height);
      const bright = luminance(color);
      const ripple = Math.sin(py / 26) * 7 + Math.sin(py / 11) * 3 + (random() - 0.5) * 16;
      const rippleTop = Math.sin(px / 30) * 5 + (random() - 0.5) * 12;
      const kept = Math.min(
        dissolve.left ? smooth(0, dissolve.left, px - frame.x + ripple) : 1,
        dissolve.top ? smooth(0, dissolve.top, py - frame.y + rippleTop) : 1,
      );
      const turn = Math.min(TURNS - 1, Math.floor(clamp((1 - bright) * 0.45 + random() * 0.55) * TURNS));
      const band = waveAt(px, py, random);

      if (random() < kept) {
        const glyph = glyphFor(bright, strokeAt(light, px, py, cell.width));
        if (!glyph || caption.covers(px, py)) continue;
        const twinkle = bright > 0.5 && random() < 0.5 ? ` t${Math.floor(random() * TWINKLES)}` : "";
        items.push({ band, className: `p p${turn}${twinkle}`, fill: hex(vivid(color)), glyph, px, py });
      } else if (random() < 0.3) {
        const away = random() ** 1.8;
        const grey = 90 + 130 * random();
        strays.push({
          band, className: `p p${turn} o`, glyph: pick(random, NOISE), fill: hex(vivid(color).map((v) => v + (grey - v) * smooth(0, 0.35, away))),
          px: dissolve.left ? px - away * dissolve.left * 1.6 : px, py: dissolve.top ? py - away * dissolve.top * 1.3 : py,
        });
      }
    }
  }
  return [...items, ...strays.filter((stray) => !nearLogo(logo, loose, stray)).filter(spacer(loose * 1.1))];
}

/** El logo respira: ningún carácter suelto entra en su cuadro. */
const nearLogo = (logo, loose, { px, py }) =>
  Math.abs(px - logo.x) < (logo.height * LOGO.ratio) / 2 + loose * 1.6 && Math.abs(py - logo.y) < logo.height / 2 + loose * 1.6;

/** Acepta un punto sólo si no pisa a los anteriores: cada carácter suelto se lee por separado. */
function spacer(gap) {
  const taken = [];
  return ({ px, py }) => {
    if (taken.some(([x, y]) => Math.hypot(px - x, py - y) < gap)) return false;
    taken.push([px, py]);
    return true;
  };
}

/** El logo, por partes de su altura: lo que mide de ancho y dónde cae cada pieza. */
const LOGO = { ratio: 1.28, slash: [0.05, 0.39], bar: 0.68, ring: { x: 1.12, y: 0.21 } };

/** Las piezas se ajustan a la rejilla para que cada fila lleve los mismos caracteres. */
function logoCells({ x, y, height, cell, stroke, ring: [inner, outer] }) {
  const rows = Math.round(height / cell.height);
  const cols = Math.round((height * LOGO.ratio) / cell.width);
  const col = (at) => Math.round((at * height) / cell.width - stroke / 2);
  const cells = range(rows, (row) => {
    const slash = LOGO.slash[0] + ((LOGO.slash[1] - LOGO.slash[0]) * row) / (rows - 1);
    return range(stroke, (i) => [{ glyph: "\\", row, col: col(slash) + i }, { glyph: "|", row, col: col(LOGO.bar) + i }]);
  }).flat(2);

  const middle = { col: Math.round((LOGO.ring.x * height) / cell.width) - 0.5, row: Math.round((LOGO.ring.y * height) / cell.height * 2) / 2 };
  for (let row = 0; row < rows; row++) {
    for (let at = 0; at <= cols + 2; at++) {
      const far = Math.hypot((at - middle.col) * cell.width, (row - middle.row) * cell.height) / height;
      if (far > inner && far < outer) cells.push({ glyph: "°", row, col: at });
    }
  }
  return cells.map(({ glyph, row, col: at }) => ({
    glyph, px: x + (at - (cols - 1) / 2) * cell.width, py: y + (row - (rows - 1) / 2) * cell.height,
  }));
}

/** Cada carácter del logo cede un instante su sitio a uno cualquiera; algunos salen disparados. */
function logoParts({ logo, loose, spark, waveAt, random }) {
  const cells = logoCells(logo);
  const kept = [];
  const swapped = [];
  const sparks = [];
  for (const { glyph, px, py } of cells) {
    const band = waveAt(px, py, random);
    const turn = Math.floor(random() * TURNS);
    kept.push({ band, className: `p p${turn}`, fill: SIGNAL, glyph, px, py });
    swapped.push({ band, className: "x", fill: "#aaa", glyph: pick(random, NOISE), px, py });
    if (random() < 0.45) {
      const angle = spark.angle + (random() - 0.5) * 1.5;
      const reach = spark.reach[0] + random() * (spark.reach[1] - spark.reach[0]);
      const to = `--x:${Math.round(Math.cos(angle) * reach)}px;--y:${Math.round(Math.sin(angle) * reach)}px`;
      sparks.push(`<text class="f w${band}" style="${to}" x="${round(px - loose * ADVANCE / 2)}" y="${round(py + loose * MIDDLE)}">${escape(pick(random, NOISE))}</text>`);
    }
  }
  return { kept, swapped, sparks: `<g class="o" fill="${SIGNAL}">${sparks.join("")}</g>` };
}

/** Ruido que vaga alrededor del logo sin pisarlo, y más denso cerca de la pintura. */
function ambient({ width, height, logo, frame, dissolve, loose, count, random }) {
  const accept = spacer(loose * 1.7);
  const placed = LAYERS.map(() => []);
  for (let tries = 0, total = 0; total < count && tries < count * 60; tries++) {
    const [px, py] = [random() * width, random() * height];
    if (nearLogo(logo, loose, { px, py })) continue;
    if (dissolve.left ? px > frame.x : py > frame.y) continue;
    if (!accept({ px, py })) continue;
    pick(random, placed).push({ px, py });
    total++;
  }
  return placed.map((points, layer) => {
    const [from, to] = LAYERS[layer].alpha;
    const texts = points.map(({ px, py }) =>
      `<text opacity="${(from + random() * (to - from)).toFixed(2)}" x="${round(px)}" y="${round(py)}">${escape(pick(random, NOISE))}</text>`);
    return `<g class="o l${layer}" fill="${SIGNAL}">${texts.join("")}</g>`;
  }).join("\n");
}

/** Ruido inicial: caracteres por toda la portada que ceden su sitio a la escena. */
function firstNoise({ width, height, loose, count, random }) {
  return range(count, () => ({
    className: `n n${Math.floor(random() * TURNS)} o`, fill: SIGNAL, glyph: pick(random, NOISE), px: random() * width, py: random() * height,
  })).filter(spacer(loose * 0.95));
}

const groupBy = (items, key) => items.reduce((groups, item) => groups.set(key(item), [...(groups.get(key(item)) ?? []), item]), new Map());

/** Un grupo por animación y, dentro, un texto por color: se animan cientos de nodos, no miles. */
function glyphRuns(items, size, loose) {
  return [...groupBy(items, (item) => item.className)].map(([className, group]) => {
    const body = className.endsWith(" o") ? loose : size;
    const runs = [...groupBy(group, (item) => item.fill)].map(([fill, run]) =>
      `<text fill="${fill}" x="${run.map(({ px }) => round(px - (body * ADVANCE) / 2)).join(" ")}" y="${run.map(({ py }) => round(py + body * MIDDLE)).join(" ")}">${escape(run.map(({ glyph }) => glyph).join(""))}</text>`);
    return `<g class="${className}">${runs.join("")}</g>`;
  }).join("\n");
}

/** Lo que la ola deshace va por franjas: cada una se apaga y vuelve cuando le toca. */
const inBands = (items, size, loose) =>
  [...groupBy(items, (item) => item.band)].map(([band, group]) => `<g class="v w${band}">${glyphRuns(group, size, loose)}</g>`).join("\n");

const inFlashes = (items, size, loose) =>
  [...groupBy(items, (item) => item.band)].map(([band, group]) => `<g class="k w${band}">${glyphRuns(group, size, loose)}</g>`).join("\n");

function styles({ cell, loose }) {
  const percent = (seconds) => `${round((seconds / WAVE.every) * 100)}%`;
  return `text{font-size:${cell.glyph}px;font-weight:700;font-variant-ligatures:none}
.o text{font-size:${loose}px}
.n,.k,.f{opacity:0}
.caption{font-weight:500}
@media (prefers-reduced-motion:no-preference){
.p{animation:arrive .9s cubic-bezier(.22,1,.36,1) both}
.n{animation:noise 1.7s both}
${range(TURNS, (i) => {
    const angle = i * 2.4;
    return `.p${i}{--x:${Math.round(Math.cos(angle) * 26)}px;--y:${Math.round(Math.sin(angle) * 18)}px;animation-delay:${(0.9 + i * 0.11).toFixed(2)}s}.n${i}{animation-delay:${(i * 0.05).toFixed(2)}s}`;
  }).join("\n")}
.caption{animation:show 1s 2.8s both}
${LAYERS.map(({ drift: [x, y], seconds }, i) => `.l${i}{animation:show 1.5s ${1 + i * 0.4}s both,d${i} ${seconds}s ease-in-out infinite alternate}
@keyframes d${i}{from{transform:translate(${-x / 2}px,${-y / 2}px)}to{transform:translate(${x / 2}px,${y / 2}px)}}`).join("\n")}
${range(TURNS, (i) => range(TWINKLES, (j) => `.p${i}.t${j}{animation:arrive .9s ${(0.9 + i * 0.11).toFixed(2)}s cubic-bezier(.22,1,.36,1) both,twinkle ${4 + j * 0.7}s ${4 + j * 0.9}s ease-in-out infinite}`).join("")).join("\n")}
.v{animation:part ${WAVE.every}s linear infinite}
.k{animation:flash ${WAVE.every}s linear infinite}
.f{animation:fly ${WAVE.every}s infinite}
${range(WAVE.bands, (i) => `.w${i}{animation-delay:${(WAVE.first + (i * WAVE.travel) / WAVE.bands).toFixed(2)}s}`).join("")}
@keyframes arrive{from{opacity:0;transform:translate(var(--x),var(--y))}}
@keyframes show{from{opacity:0}}
@keyframes noise{0%{opacity:0}15%,55%{opacity:.85}100%{opacity:0}}
@keyframes twinkle{50%{opacity:.45}}
@keyframes part{0%{opacity:1}${percent(0.25)},${percent(0.7)}{opacity:.12}${percent(1.5)},to{opacity:1}}
@keyframes flash{0%{opacity:0}${percent(0.25)},${percent(0.7)}{opacity:1}${percent(1.3)},to{opacity:0}}
@keyframes fly{0%{transform:none;opacity:0;animation-timing-function:linear}${percent(0.15)}{transform:none;opacity:.95;animation-timing-function:cubic-bezier(.12,.7,.3,1)}${percent(4)},to{transform:translate(var(--x),var(--y));opacity:0}}
}`;
}

/**
 * Medidas en píxeles de la portada. Cada versión se dibuja al tamaño con el que GitHub la
 * enseña: así el cuerpo de letra que se elige es el que se lee.
 */
export function buildBanner({ painting, width, height, frame, cell, loose, dissolve, logo, spark, wave, captionSize, ambient: count, noise }) {
  const random = seeded(1889);
  const text = CAPTION.title + CAPTION.rest;
  const captionWidth = text.length * captionSize * ADVANCE;
  const caption = {
    x: width - captionWidth - captionSize, y: height - captionSize * 1.1,
    covers: (px, py) => px > width - captionWidth - captionSize * 2 && py > height - captionSize * 2.4,
  };
  // La ola avanza en la dirección `wave`, con el frente algo roto.
  const reach = width * wave[0] + height * wave[1];
  const waveAt = (px, py, rand) =>
    Math.min(WAVE.bands - 1, Math.floor(clamp((px * wave[0] + py * wave[1]) / reach + (rand() - 0.5) * 0.05) * WAVE.bands));

  const scene = paintingItems(painting, { frame, cell, loose, dissolve, logo, caption, waveAt, random });
  const { kept, swapped, sparks } = logoParts({ logo, loose, spark, waveAt, random });
  // Lo que se ve de la pintura mientras la ola la cruza: unos pocos caracteres con su color.
  const crumbs = scene.filter(({ className }) => !className.endsWith(" o")).filter(() => random() < 0.3)
    .map((item) => ({ ...item, className: "x o", glyph: pick(random, NOISE) })).filter(spacer(loose * 1.05));

  const body = [
    ambient({ width, height, logo, frame, dissolve, loose, count, random }),
    inBands([...scene, ...kept.map((item) => ({ ...item, className: `${item.className} g` }))], cell.glyph, loose),
    inFlashes([...crumbs, ...swapped.map((item) => ({ ...item, className: "x g" }))], cell.glyph, loose),
    sparks,
    glyphRuns(firstNoise({ width, height, loose, count: noise, random }), cell.glyph, loose),
    `<text class="caption" fill="#9a9a9a" style="font-size:${captionSize}px" x="${round(caption.x)}" y="${round(caption.y)}"><tspan fill="${SIGNAL}" font-weight="700">${CAPTION.title}</tspan>${CAPTION.rest}</text>`,
  ].join("\n");
  return document({ width, height, description: DESCRIPTION, styles: styles({ cell, loose }), body });
}
