// Genera la portada y la tarjeta de estadísticas del perfil.
// Uso: PROFILE_TOKEN=... node scripts/build-profile.mjs  (o, en local, con `gh` autenticado)
import { execFileSync } from "node:child_process";
import { readFile, writeFile } from "node:fs/promises";
import { buildBanner } from "./banner.mjs";
import { BANNERS } from "./banner-sizes.mjs";
import { buildStats, fetchStats } from "./stats.mjs";

const LOGIN = "NeoBmo";

function readToken() {
  if (process.env.PROFILE_TOKEN) return process.env.PROFILE_TOKEN;
  if (process.env.CI) throw new Error("Falta el secreto PROFILE_TOKEN: sin él no se pueden contar los repos privados");
  return execFileSync("gh", ["auth", "token"], { encoding: "utf8" }).trim();
}

const painting = JSON.parse(await readFile("assets/painting.json", "utf8"));
for (const [name, size] of Object.entries(BANNERS)) {
  await writeFile(`assets/${name}.svg`, buildBanner({ painting, ...size }));
}

const stats = await fetchStats({ login: LOGIN, token: readToken() });
await writeFile("assets/stats-wide.svg", buildStats(stats, { width: 900, x: 30, totals: "right" }));
await writeFile("assets/stats-narrow.svg", buildStats(stats, { width: 440, x: 22, totals: "below" }));

console.log(`${stats.repos} repos · ${stats.contributions} contribuciones · ${stats.languages.map((l) => l.join(" ")).join(", ")}`);
