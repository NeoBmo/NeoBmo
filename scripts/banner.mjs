// Portada: el logo \|° a la izquierda y La noche estrellada a la derecha. La pintura
// se deshace en caracteres que fluyen alrededor del logo como sus nubes: sin órbitas.
import { document, escape, SIGNAL } from "./svg.mjs";

const DESCRIPTION = "El logo de NeoBmo, una barra inclinada, una vertical y un símbolo de grado, rodeado de caracteres que se desprenden de La noche estrellada de Van Gogh.";

const NOISE = "!#$%&*+-/:;<=>?@[]^_{|}~01";
const DENSITY = [[0.2, "."], [0.3, ":"], [0.6, "+"], [0.78, "*"], [0.9, "#"], [Infinity, "@"]];
const STROKES = ["-", "\\", "|", "/"];
const BUCKETS = 12;
const TWINKLES = 5;
const LOGO = "\\|°";
/** Las nubes van en blancos y grises, como el logo: el color es de la pintura. */
const GREYS = ["#fff", "#eee", "#ccc", "#aaa", "#888"];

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
const hex = (rgb) => "#" + rgb.map((v) => Math.round(clamp(v / 255) * 15).toString(16)).join("");
const luminance = ([r, g, b]) => (0.2126 * r + 0.7152 * g + 0.0722 * b) / 255;
/** Acepta un punto sólo si no pisa a los anteriores: cada carácter suelto se lee por separado. */
function spacer(gap) {
  const taken = [];
  return ({ px, py }) => {
    if (taken.some(([x, y]) => Math.hypot(px - x, py - y) < gap)) return false;
    taken.push([px, py]);
    return true;
  };
}

const pick = (random, list) => list[Math.floor(random() * list.length)];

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
  for (let j = -1; j <= 1; j++) {
    for (let i = -1; i <= 1; i++) {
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
  if (light < 0.045) return null;
  if (light >= 0.1 && light < 0.7 && coherence > 0.25) {
    const folded = ((angle % Math.PI) + Math.PI) % Math.PI;
    return STROKES[Math.round(folded / (Math.PI / 4)) % 4];
  }
  return DENSITY.find(([limit]) => light < limit)[1];
}

/** Más contraste: las sombras se hunden en el negro y la luz se mantiene. */
function deepen(color) {
  const light = luminance(color) * 255;
  const gain = 0.85 + 0.35 * smooth(40, 165, light);
  return color.map((v) => (light + (v - light) * 1.25) * gain + 5);
}

/**
 * La pintura, pegada al borde derecho. En `dissolve` (px) se deshace: las celdas
 * desaparecen y sueltan unos pocos caracteres que derivan hacia el logo.
 */
function paintingItems(painting, { width, height, cell, looseGlyph, dissolve, logo, random }) {
  const colorAt = readPainting(painting);
  const imageWidth = height * (painting.width / painting.height) * 1.06;
  const left = width - imageWidth;
  const light = (x, y) => luminance(colorAt((x - left) / imageWidth, y / height));
  const [end, start] = dissolve;
  const items = [];
  const strays = [];

  for (let py = cell.height / 2; py < height; py += cell.height) {
    for (let px = width - cell.width / 2; px > left; px -= cell.width) {
      const color = deepen(colorAt((px - left) / imageWidth, py / height));
      const bright = luminance(color);
      // El borde ondula y la luz aguanta más: nada se corta en línea recta.
      const wave = Math.sin(py / 26) * 14 + Math.sin(py / 11) * 5;
      const loose = 1 - smooth(end, start, px + wave + (random() - 0.5) * 30 + bright * 25);
      const order = clamp((1 - bright) * 0.5 + ((width - px) / imageWidth) * 0.3 + random() * 0.2);
      const arrive = `p${Math.min(BUCKETS - 1, Math.floor(order * BUCKETS))}`;

      if (random() >= loose) {
        const glyph = glyphFor(bright, strokeAt(light, px, py, cell.width));
        const twinkle = bright > 0.5 && random() < 0.5 ? ` t${Math.floor(random() * TWINKLES)}` : "";
        if (glyph) items.push({ className: arrive + twinkle, fill: hex(color), glyph, px, py });
      } else if (bright > 0.14 && random() < 0.35) {
        const drift = random() ** 1.7;
        const travel = drift * (start - end) * 0.7;
        const vivid = color.map((v) => v * 1.3 + 30);
        const grey = luminance(vivid) * 255 + 40;
        strays.push({
          className: `${arrive} loose`, glyph: pick(random, NOISE), fill: hex(mix(vivid, [grey, grey, grey], smooth(0, 0.6, drift))),
          px: px - travel, py: py + Math.sin(px / 38) * travel * 0.35,
        });
      }
    }
  }
  // Alrededor del logo sólo hay nubes: lo que suelta la pintura se queda en su lado.
  const beside = ({ px }) => px > logo.x + logo.reach.x;
  return [...items, ...strays.filter(beside).filter(spacer(looseGlyph * 1.5))];
}

/**
 * Nubes: pinceladas cortas de caracteres. Cada una recorre su propia curva cerrada e
 * irregular alrededor del logo, así que nunca se dibuja una órbita.
 */
function clouds({ logo, looseGlyph, count, random }) {
  return Array.from({ length: count }, (_, i) => {
    const [near, tilt, phase] = [1.05 + random() * 0.5, (random() - 0.5) * 0.28, random() * Math.PI * 2];
    const [cx, cy] = [logo.x + (random() - 0.5) * logo.reach.x * 0.35, logo.y + (random() - 0.5) * logo.reach.y * 0.2];
    const points = Array.from({ length: 12 }, (_, k) => {
      const angle = (k / 12) * Math.PI * 2;
      const wobble = near * (1 + 0.13 * Math.sin(2 * angle + phase) + 0.08 * Math.sin(3 * angle + phase * 2));
      const [x, y] = [Math.cos(angle) * logo.reach.x * wobble, Math.sin(angle) * logo.reach.y * wobble];
      const [dx, dy] = [cx - logo.x + x * Math.cos(tilt) - y * Math.sin(tilt), cy - logo.y + x * Math.sin(tilt) + y * Math.cos(tilt)];
      // Ninguna nube pisa el logo: si la curva se acerca demasiado, se abre.
      const push = Math.max(1, 1 / Math.hypot(dx / logo.reach.x, dy / logo.reach.y));
      return [logo.x + dx * push, logo.y + dy * push];
    });
    const seconds = Math.round(90 + random() * 80);
    const start = ((i + random() * 0.6) / count) * 100;
    const length = 4 + Math.floor(random() * 5);
    const turn = Math.PI * (logo.reach.x + logo.reach.y) * near;
    const fill = pick(random, GREYS);
    const glyphs = Array.from({ length }, (_, k) => {
      // La pincelada se afina hacia la cola.
      const size = looseGlyph * (1.15 - (k / length) * 0.45);
      const at = (start + (k * looseGlyph * (0.95 + random() * 0.35) * 100) / turn) % 100;
      return `<text style="offset-distance:${round(at)}%;animation-delay:-${round((at / 100) * seconds)}s;font-size:${round(size)}px" opacity="${round(1 - (k / length) * 0.6)}">${escape(pick(random, NOISE))}</text>`;
    });
    return `<g class="cloud" fill="${fill}" style="--path:path('${closedCurve(points)}');--s:${seconds}s;--w:${round(1.4 + random() * 1.6)}s">${glyphs.join("")}</g>`;
  }).join("\n");
}

/** Curva suave y cerrada que pasa por los puntos (Catmull-Rom a Bézier). */
function closedCurve(points) {
  const at = (i) => points[(i + points.length) % points.length];
  const pair = ([x, y]) => `${round(x)} ${round(y)}`;
  const between = (a, b, c) => [a[0] + (c[0] - b[0]) / 6, a[1] + (c[1] - b[1]) / 6];
  return `M${pair(points[0])}${points.map((p, i) => `C${pair(between(p, at(i - 1), at(i + 1)))} ${pair(between(at(i + 1), at(i + 2), p))} ${pair(at(i + 1))}`).join("")}Z`;
}

/** Ruido inicial: caracteres sueltos por toda la portada que ceden su sitio a la escena. */
function noiseItems({ width, height, count, looseGlyph, random }) {
  return Array.from({ length: count }, () => ({
    className: `n${Math.floor(random() * BUCKETS)} loose`, fill: SIGNAL, glyph: pick(random, NOISE), px: random() * width, py: random() * height,
  })).filter(spacer(looseGlyph * 1.15));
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

function styles({ glyph, looseGlyph, logo }) {
  const each = (count, rule) => Array.from({ length: count }, (_, i) => rule(i)).join("");
  const delay = (i) => (0.7 + i * 0.17).toFixed(2);
  return `text{font-size:${glyph}px;font-weight:700;text-anchor:middle;dominant-baseline:central}
.loose text{font-size:${looseGlyph}px}
.logo{font-size:${logo.size}px;font-weight:500;font-variant-ligatures:none;animation:arrive 1.2s .5s both}
.cloud{animation:arrive 1.5s var(--w) both}
.cloud text{offset-path:var(--path);offset-rotate:0deg;animation:drift var(--s) linear infinite}
[class^=p]{animation:arrive .7s both}
[class^=n]{opacity:0;animation:noise 2.4s both}
${each(BUCKETS, (i) => `.p${i}{animation-delay:${delay(i)}s}.n${i}{animation-delay:${(i * 0.06).toFixed(2)}s}`)}
[class*=" t"]{animation:arrive .7s both,twinkle 5s ease-in-out infinite}
${each(BUCKETS, (i) => each(TWINKLES, (j) => `.p${i}.t${j}{animation-delay:${delay(i)}s,${4 + j}s}`))}
@keyframes arrive{from{opacity:0}}
@keyframes noise{0%{opacity:0}10%,50%{opacity:.8}100%{opacity:0}}
@keyframes twinkle{50%{opacity:.5}}
@keyframes drift{from{offset-distance:0%}to{offset-distance:100%}}
@media (prefers-reduced-motion:reduce){*{animation:none!important}}`;
}

/** Medidas en píxeles de la portada; `logo.reach` es el espacio que respetan las nubes. */
export function buildBanner({ painting, width, height, cell, looseGlyph, dissolve, logo, clouds: count, noise }) {
  const random = seeded(1889);
  const body = [
    glyphRuns(paintingItems(painting, { width, height, cell, looseGlyph, dissolve, logo, random })),
    clouds({ logo, looseGlyph, count, random }),
    `<text class="logo" fill="${SIGNAL}" x="${logo.x}" y="${logo.y}">${LOGO}</text>`,
    glyphRuns(noiseItems({ width, height, count: noise, looseGlyph, random })),
  ].join("\n");
  return document({ width, height, description: DESCRIPTION, styles: styles({ glyph: cell.glyph, looseGlyph, logo }), body });
}
