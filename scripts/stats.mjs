// Tarjeta de estadísticas: cuenta todos los repos propios, también los privados.
// De un repo privado sólo se leen sus lenguajes; su nombre nunca se pide ni se publica.
import { document, escape, MOON, MUTED, SIGNAL } from "./svg.mjs";

const BARS = [MOON, "#8fc3ea", "#5f86e8", "#7fd1c7", "#e9a24c", "#b7c7f2", "#d9dfe8"];
const TEXT = { size: 15, line: 24, char: 9 };
const MAX_LANGUAGES = 8;
const BAR_CELLS = 18;
const PADDING = 30;

const QUERY = `query($login:String!,$after:String){
  viewer{login}
  user(login:$login){
    hidden:repositories(ownerAffiliations:OWNER,privacy:PRIVATE){totalCount}
    repositories(first:100,after:$after,ownerAffiliations:OWNER){
      totalCount pageInfo{hasNextPage endCursor}
      nodes{languages(first:30){nodes{name}}}}
    contributionsCollection{contributionCalendar{totalContributions}}}}`;

async function fetchPage({ login, token, after }) {
  const response = await fetch("https://api.github.com/graphql", {
    method: "POST",
    headers: { authorization: `Bearer ${token}`, "user-agent": "neobmo-profile" },
    body: JSON.stringify({ query: QUERY, variables: { login, after } }),
  });
  if (!response.ok) throw new Error(`GitHub respondió ${response.status}`);
  const { data, errors } = await response.json();
  if (errors) throw new Error(errors[0].message);
  // Si el token no ve los privados, GitHub los omite sin avisar y la tarjeta mostraría cifras de menos.
  if (data.viewer.login !== login) throw new Error(`El token es de ${data.viewer.login}, no de ${login}: no vería los repos privados`);
  // Sólo detecta que no ve ninguno: un token limitado a algunos repos privados pasaría.
  if (data.user.hidden.totalCount === 0) throw new Error("El token no ve ningún repo privado: créalo con acceso a «All repositories»");
  return data.user;
}

export async function fetchStats({ login, token }) {
  const counts = new Map();
  let after = null;
  let user;
  do {
    user = await fetchPage({ login, token, after });
    // Contamos repos por lenguaje, no bytes: un solo proyecto grande no debe aplastar lo demás.
    for (const repo of user.repositories.nodes) {
      for (const { name } of repo.languages.nodes) counts.set(name, (counts.get(name) ?? 0) + 1);
    }
    after = user.repositories.pageInfo.endCursor;
  } while (user.repositories.pageInfo.hasNextPage);

  return {
    repos: user.repositories.totalCount,
    contributions: user.contributionsCollection.contributionCalendar.totalContributions,
    languages: [...counts].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])),
  };
}

/** Barra hecha con la rampa de densidad de la portada: termina en polvo, no en un borde. */
function bar(count, max) {
  const length = Math.max(3, Math.round((count / max) * BAR_CELLS));
  return "@".repeat(length - 3) + "#+:";
}

const heading = (x, y, command) =>
  `<text x="${x}" y="${y}"><tspan fill="${MOON}">&gt;</tspan><tspan fill="${SIGNAL}" dx="${TEXT.char}">${escape(command)}</tspan></text>`;

const row = (x, y, parts) =>
  `<text x="${x}" y="${y}" xml:space="preserve">${parts.map(([text, fill]) => `<tspan fill="${fill}">${escape(text)}</tspan>`).join("")}</text>`;

function languageRows(languages, x, y) {
  const nameWidth = Math.max(0, ...languages.map(([name]) => name.length)) + 2;
  const max = languages[0]?.[1] ?? 1;
  return languages.map(([name, count], i) =>
    row(x, y + TEXT.line * (i + 1), [
      [name.padEnd(nameWidth), MUTED],
      [bar(count, max), BARS[i % BARS.length]],
      [` ${count}`, SIGNAL],
    ]),
  );
}

function totalRows(stats, x, y) {
  const totals = [
    ["repos", stats.repos],
    ["contribuciones", stats.contributions],
    ["lenguajes", stats.languages.length],
  ];
  return totals.map(([label, value], i) =>
    row(x, y + TEXT.line * (i + 1), [[label.padEnd(16), MUTED], [String(value), SIGNAL]]),
  );
}

/** En ancho, los totales van a la derecha; en estrecho, debajo. */
export function buildStats(stats, { width, x, totals }) {
  const shown = stats.languages.slice(0, MAX_LANGUAGES);
  const top = PADDING + TEXT.size;
  const totalsAt = totals === "right" ? { x: 560, y: top } : { x, y: top + TEXT.line * (shown.length + 2) };
  const lastLine = Math.max(top + TEXT.line * shown.length, totalsAt.y + TEXT.line * 3);
  const languages = shown.map(([name, count]) => `${name} ${count}`).join(", ");
  return document({
    width,
    height: lastLine + PADDING,
    description: `Estadísticas de todos mis repositorios, públicos y privados: ${stats.repos} repositorios, ${stats.contributions} contribuciones en un año. Repositorios por lenguaje: ${languages}.`,
    styles: `text{font-size:${TEXT.size}px;font-weight:500}`,
    body: [
      heading(x, top, "langs --todos"),
      ...languageRows(shown, x, top),
      heading(totalsAt.x, totalsAt.y, "stats --todas"),
      ...totalRows(stats, totalsAt.x, totalsAt.y),
    ].join("\n"),
  });
}
