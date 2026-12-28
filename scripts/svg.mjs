// Piezas que comparten la portada y la tarjeta de estadísticas: color, fuente y texto.
import { readFile } from "node:fs/promises";

export const VOID = "#000";
export const SIGNAL = "#fff";
export const MOON = "#f4c95d";
export const MUTED = "#9aa4b2";

export const escape = (s) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

const font = (await readFile("assets/jetbrains-mono.woff2")).toString("base64");

/** Un SVG usado como imagen no carga recursos externos: la fuente va dentro. */
export function document({ width, height, description, styles, body }) {
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${width} ${height}" width="${width}" height="${height}" role="img" aria-label="${escape(description)}">
<title>${escape(description)}</title>
<style>@font-face{font-family:M;font-weight:100 800;src:url(data:font/woff2;base64,${font}) format("woff2")}
text{font-family:M,ui-monospace,monospace;white-space:pre}
${styles}</style>
<rect width="${width}" height="${height}" fill="${VOID}"/>
${body}
</svg>
`;
}
