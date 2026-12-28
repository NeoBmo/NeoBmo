// Portada: La noche estrellada se deshace en caracteres que acaban orbitando el logo \|°.
// Pintura y logo comparten la misma materia: lo que se suelta de una rodea al otro.
import { document, escape, SIGNAL } from "./svg.mjs";

const DESCRIPTION = "La noche estrellada de Van Gogh dibujada con caracteres. A la derecha se deshace, y los caracteres sueltos giran alrededor del logo de NeoBmo.";

const NOISE = "!#$%&*+-/:;<=>?@[]^_{|}~01";
const DENSITY = [[0.2, "."], [0.3, ":"], [0.6, "+"], [0.78, "*"], [0.9, "#"], [Infinity, "@"]];
const STROKES = ["-", "\\", "|", "/"];
const BUCKETS = 12;
const TWINKLES = 5;
/** Anillos: distancia en radios de la esfera, brillo y segundos por vuelta (el signo es el sentido). */
const ORBITS = [
  { distance: 1.13, shade: 255, seconds: 140 },
  { distance: 1.34, shade: 190, seconds: -190 },
  { distance: 1.56, shade: 125, seconds: 260 },
];

/** Colores de la pintura que algunos caracteres conservan en órbita. */
const SKY = ["#fd6", "#cb5", "#6ad", "#48b", "#9cd"];

/** Geometría del logo, en las unidades de su SVG original (500 × 500). */
const LOGO = {
  bars: [
    { from: [74.5, 121], to: [171.6, 380.4], radius: 15 },
    { from: [250, 121], to: [250, 380.4], radius: 15 },
  ],
  ring: { center: [376.8, 185.8], radius: 34, stroke: 11 },
  center: [238.6, 250.6],
  height: 259.4,
};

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
 * La pintura, y los caracteres que se le sueltan. Cuanto más cerca del borde, más
 * se desprenden: viajan hacia la esfera y se aclaran por el camino.
 */
function paintingItems(painting, { height, cell, ball, looseGlyph, random }) {
  const colorAt = readPainting(painting);
  const imageWidth = height * (painting.width / painting.height) * 1.06;
  const light = (x, y) => luminance(colorAt(x / imageWidth, y / height));
  const items = [];
  const strays = [];

  for (let py = cell.height / 2; py < height; py += cell.height) {
    for (let px = cell.width / 2; px < imageWidth; px += cell.width) {
      const color = deepen(colorAt(px / imageWidth, py / height));
      const bright = luminance(color);
      // La luz aguanta más: la luna sigue entera cuando el cielo ya se deshace.
      const loose = smooth(0.74, 1, px / imageWidth + (random() - 0.5) * 0.1 - smooth(0.4, 0.7, bright) * 0.09);
      const order = clamp((1 - bright) * 0.55 + (px / imageWidth) * 0.25 + random() * 0.2);
      const arrive = `p${Math.min(BUCKETS - 1, Math.floor(order * BUCKETS))}`;

      if (random() >= loose) {
        const glyph = glyphFor(bright, strokeAt(light, px, py, cell.width));
        const twinkle = bright > 0.5 && random() < 0.5 ? ` t${Math.floor(random() * TWINKLES)}` : "";
        if (glyph) items.push({ className: arrive + twinkle, fill: hex(color), glyph, px, py });
      }
      // La pintura suelta caracteres aunque la celda siga en su sitio.
      if (bright > 0.1 && random() < 0.5 * smooth(0.66, 0.95, px / imageWidth)) {
        const travel = random();
        const angle = Math.atan2(py - ball.y, px - ball.x) + (random() - 0.5) * 1.1 * travel;
        const landing = ball.radius * 1.75;
        strays.push({
          className: `${arrive} loose`, glyph: pick(random, NOISE),
          fill: hex(mix(color.map((v) => v * 1.3 + 25), [255, 255, 255], travel * 0.5)),
          px: px + (ball.x + Math.cos(angle) * landing - px) * travel,
          py: py + (ball.y + Math.sin(angle) * landing - py) * travel,
        });
      }
    }
  }
  // La esfera y sus anillos apartan la pintura; los caracteres sueltos guardan distancia.
  const outside = ({ px, py }) => Math.hypot(px - ball.x, py - ball.y) > ball.radius * 1.7;
  const beyond = ({ px }) => px > imageWidth * 0.8;
  return [...items.filter(outside), ...strays.filter(outside).filter(beyond).filter(spacer(looseGlyph * 1.15))];
}

/** Caracteres en órbita: el primer anillo dibuja la esfera; los de fuera se espacian y se apagan. */
function orbitItems({ ball, looseGlyph, random }) {
  return ORBITS.flatMap(({ distance, shade }, ring) => {
    const count = Math.floor((2 * Math.PI * distance * ball.radius) / (looseGlyph * (1.15 + ring * 0.55)));
    return Array.from({ length: count }, (_, i) => {
      const angle = ((i + (random() - 0.5) * 0.4 * ring) / count) * Math.PI * 2;
      const radius = ball.radius * (distance + (random() - 0.5) * 0.05 * ring);
      return {
        className: `o${ring} loose`, fill: random() < 0.3 ? pick(random, SKY) : hex([shade, shade, shade]), glyph: pick(random, NOISE),
        px: ball.x + Math.cos(angle) * radius, py: ball.y + Math.sin(angle) * radius,
      };
    });
  });
}

function segmentDistance([x, y], [ax, ay], [bx, by]) {
  const [dx, dy] = [bx - ax, by - ay];
  const t = clamp(((x - ax) * dx + (y - ay) * dy) / (dx * dx + dy * dy));
  return Math.hypot(x - ax - dx * t, y - ay - dy * t);
}

const insideLogo = (point) =>
  LOGO.bars.some(({ from, to, radius }) => segmentDistance(point, from, to) < radius) ||
  Math.abs(Math.hypot(point[0] - LOGO.ring.center[0], point[1] - LOGO.ring.center[1]) - LOGO.ring.radius) < LOGO.ring.stroke;

/** El logo, escrito con caracteres finos dentro de la esfera. */
function logoItems({ ball, cell }) {
  const height = ball.radius * 1.02;
  const scale = height / LOGO.height;
  const items = [];
  for (let y = -ball.radius; y < ball.radius; y += cell.height) {
    for (let x = -ball.radius; x < ball.radius; x += cell.width) {
      const point = [x / scale + LOGO.center[0], y / scale + LOGO.center[1]];
      if (insideLogo(point)) items.push({ className: "logo", fill: SIGNAL, glyph: "@", px: ball.x + x, py: ball.y + y });
    }
  }
  return items;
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

function styles({ glyph, looseGlyph, logoGlyph, ball }) {
  const each = (count, rule) => Array.from({ length: count }, (_, i) => rule(i)).join("");
  const delay = (i) => (0.7 + i * 0.17).toFixed(2);
  return `text{font-size:${glyph}px;font-weight:700;text-anchor:middle;dominant-baseline:central}
.loose text{font-size:${looseGlyph}px}
.logo text{font-size:${logoGlyph}px;font-weight:800}
.logo{animation:arrive .9s 2.4s both}
[class^=p]{animation:arrive .7s both}
[class^=n]{opacity:0;animation:noise 2.4s both}
[class^=o]{transform-origin:${round(ball.x)}px ${round(ball.y)}px}
${ORBITS.map(({ seconds }, i) => `.o${i}{animation:arrive 1.2s ${(1.6 + i * 0.35).toFixed(2)}s both,orbit ${Math.abs(seconds)}s linear infinite${seconds < 0 ? " reverse" : ""}}`).join("")}
${each(BUCKETS, (i) => `.p${i}{animation-delay:${delay(i)}s}.n${i}{animation-delay:${(i * 0.06).toFixed(2)}s}`)}
[class*=" t"]{animation:arrive .7s both,twinkle 5s ease-in-out infinite}
${each(BUCKETS, (i) => each(TWINKLES, (j) => `.p${i}.t${j}{animation-delay:${delay(i)}s,${4 + j}s}`))}
@keyframes arrive{from{opacity:0}}
@keyframes noise{0%{opacity:0}10%,50%{opacity:.8}100%{opacity:0}}
@keyframes twinkle{50%{opacity:.5}}
@keyframes orbit{to{transform:rotate(360deg)}}
@media (prefers-reduced-motion:reduce){*{animation:none!important}}`;
}

/** `ball` y `looseGlyph` van en píxeles de la portada; la pintura ocupa toda la altura, a la izquierda. */
export function buildBanner({ painting, width, height, cell, ball, looseGlyph, noise }) {
  const random = seeded(1889);
  // Unas 34 filas por logo a cualquier tamaño: con menos, el círculo se rompe.
  const logoCell = { width: ball.radius * 0.02, height: ball.radius * 0.03 };
  const items = [
    ...paintingItems(painting, { height, cell, ball, looseGlyph, random }),
    ...orbitItems({ ball, looseGlyph, random }),
    ...logoItems({ ball, cell: logoCell }),
    ...noiseItems({ width, height, count: noise, looseGlyph, random }),
  ];
  return document({ width, height, description: DESCRIPTION, styles: styles({ glyph: cell.glyph, looseGlyph, logoGlyph: round(logoCell.height * 1.25), ball }), body: glyphRuns(items) });
}
