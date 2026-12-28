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

const painting = async (name) => JSON.parse(await readFile(`assets/painting-${name}.json`, "utf8"));

// La posición y el tamaño del logo son fracciones de la portada.
await writeFile("assets/banner-wide.svg", buildBanner({ painting: await painting("wide"), logo: { x: 0.3, y: 0.5, height: 0.64 }, glyph: 7.6, noise: 1600 }));
await writeFile("assets/banner-narrow.svg", buildBanner({ painting: await painting("narrow"), logo: { x: 0.45, y: 0.5, height: 0.68 }, glyph: 8.1, noise: 700 }));

const stats = await fetchStats({ login: LOGIN, token: readToken() });
await writeFile("assets/stats-wide.svg", buildStats(stats, { width: 900, x: 30, totals: "right" }));
await writeFile("assets/stats-narrow.svg", buildStats(stats, { width: 440, x: 22, totals: "below" }));

console.log(`${stats.repos} repos · ${stats.contributions} contribuciones · ${stats.languages.map((l) => l.join(" ")).join(", ")}`);
