// Genera la portada y la tarjeta de estadísticas del perfil.
// Uso: PROFILE_TOKEN=... node scripts/build-profile.mjs  (o, en local, con `gh` autenticado)
import { execFileSync } from "node:child_process";
import { readFile, writeFile } from "node:fs/promises";
import { buildBanner } from "./banner.mjs";
import { buildStats, fetchStats } from "./stats.mjs";

const LOGIN = "NeoBmo";

function readToken() {
  if (process.env.PROFILE_TOKEN) return process.env.PROFILE_TOKEN;
  if (process.env.CI) throw new Error("Falta el secreto PROFILE_TOKEN: sin él no se pueden contar los repos privados");
  return execFileSync("gh", ["auth", "token"], { encoding: "utf8" }).trim();
}

const painting = JSON.parse(await readFile("assets/painting.json", "utf8"));
await writeFile("assets/banner-wide.svg", buildBanner({
  painting, width: 900, height: 300, cell: { width: 4.6, height: 8.6, glyph: 7.9 }, looseGlyph: 14, dissolve: [385, 500],
  logo: { x: 195, y: 150, size: 120, reach: { x: 138, y: 88 } }, clouds: 11, noise: 600,
}));
await writeFile("assets/banner-narrow.svg", buildBanner({
  painting, width: 440, height: 230, cell: { width: 4.6, height: 8.6, glyph: 7.9 }, looseGlyph: 12, dissolve: [150, 215],
  logo: { x: 88, y: 115, size: 68, reach: { x: 74, y: 62 } }, clouds: 6, noise: 350,
}));

const stats = await fetchStats({ login: LOGIN, token: readToken() });
await writeFile("assets/stats-wide.svg", buildStats(stats, { width: 900, x: 30, totals: "right" }));
await writeFile("assets/stats-narrow.svg", buildStats(stats, { width: 440, x: 22, totals: "below" }));

console.log(`${stats.repos} repos · ${stats.contributions} contribuciones · ${stats.languages.map((l) => l.join(" ")).join(", ")}`);
