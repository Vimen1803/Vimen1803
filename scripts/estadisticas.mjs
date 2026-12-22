// Genera assets/estadisticas-{noche,dia}.svg con los datos públicos de GitHub.
// Lo ejecuta .github/workflows/estadisticas.yml cada día. No necesita dependencias.
// Uso local con datos guardados: node scripts/estadisticas.mjs datos.json
import { readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const USER = process.env.GITHUB_USER || 'Vimen1803';
const here = (p) => fileURLToPath(new URL(p, import.meta.url));
const GLYPHS = JSON.parse(readFileSync(here('./glifos.json'), 'utf8'));

async function fetchData() {
  const query = `query($u:String!){user(login:$u){
    contributionsCollection{contributionCalendar{totalContributions weeks{contributionDays{date contributionCount}}}}
    repositories(first:100,ownerAffiliations:OWNER,isFork:false,privacy:PUBLIC){totalCount nodes{
      languages(first:12,orderBy:{field:SIZE,direction:DESC}){edges{size node{name}}}}}}}`;
  const r = await fetch('https://api.github.com/graphql', {
    method: 'POST',
    headers: { Authorization: `bearer ${process.env.GITHUB_TOKEN}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ query, variables: { u: USER } }),
  });
  const j = await r.json();
  if (!r.ok || j.errors || !j.data?.user) throw new Error('GitHub no devolvió datos: ' + JSON.stringify(j.errors || j));
  const { contributionsCollection: c, repositories } = j.data.user;
  const languages = {};
  for (const repo of repositories.nodes) for (const e of repo.languages.edges) languages[e.node.name] = (languages[e.node.name] || 0) + e.size;
  return {
    total: c.contributionCalendar.totalContributions,
    days: c.contributionCalendar.weeks.flatMap((w) => w.contributionDays.map((d) => [d.date, d.contributionCount])),
    repos: repositories.totalCount,
    languages,
  };
}

const textWidth = (s, size, f = 't') => [...s].reduce((a, c) => a + (GLYPHS[f][c]?.[0] ?? 28), 0) * size / 100;
function text(s, x, y, size, fill, f = 't', anchor = 'start') {
  if (anchor === 'end') x -= textWidth(s, size, f);
  if (anchor === 'middle') x -= textWidth(s, size, f) / 2;
  let o = '';
  let cx = 0;
  for (const c of s) {
    const g = GLYPHS[f][c];
    if (g?.[1]) o += `<path transform="translate(${cx.toFixed(1)} 0)" d="${g[1]}"/>`;
    cx += g?.[0] ?? 28;
  }
  return `<g transform="translate(${x.toFixed(1)} ${y}) scale(${size / 100})" fill="${fill}">${o}</g>`;
}

const THEMES = {
  noche: { sky: ['#0B1234', '#27306E', '#6B4C86'], river: ['#2A2C66', '#0D1438'], ink: '#F5F6FF', muted: '#B9C0E6', near: '#3B4590', far: '#2A3375', lit: '#FFD27A', panel: '#141B47', line: '#2F3A7A', glint: '#FFC96B', top: '#F6C142' },
  dia: { sky: ['#5FB2EA', '#9AD2F3', '#E4F2F3'], river: ['#5FA6C9', '#2F76A8'], ink: '#101C4C', muted: '#2C4175', near: '#2F5C9E', far: '#6E9CCB', lit: '#FFF3C4', panel: '#FFFFFF', line: '#C9D8EC', glint: '#FFFFFF', top: '#2456D6' },
};
const LANG = { JavaScript: '#F2C230', TypeScript: '#2F74C0', Python: '#3E8E5A', CSS: '#7A4FE0', HTML: '#E2572B', Rust: '#B9653F', Java: '#B07219', Kotlin: '#A97BFF', GDScript: '#478CBF', 'C#': '#3A8F3A', 'C++': '#F34B7D', Luau: '#19A7E0' };
const fmt = (n) => String(n).replace(/\B(?=(\d{3})+(?!\d))/g, '.');
const MONTHS = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic'];

function streaks(days) {
  let best = 0, run = 0;
  for (const [, n] of days) { run = n ? run + 1 : 0; best = Math.max(best, run); }
  // Hoy todavía puede estar a cero: no rompe la racha.
  let i = days.length - 1, current = 0;
  if (i >= 0 && !days[i][1]) i--;
  while (i >= 0 && days[i][1]) { current++; i--; }
  return { best, current };
}

function render(d, theme) {
  const t = THEMES[theme], W = 900, H = 430, Y = 268;
  const { best, current } = streaks(d.days);
  const active = d.days.filter(([, n]) => n).length;
  const weeks = [];
  const firstDow = new Date(d.days[0][0] + 'T00:00Z').getUTCDay();
  d.days.forEach(([date, n], i) => { const w = Math.floor((i + firstDow) / 7); (weeks[w] ??= { date, n: 0, days: 0 }).n += n; if (n) weeks[w].days++; });
  const max = Math.max(1, ...weeks.map((w) => w.n)), top = weeks.findIndex((w) => w.n === max);
  const bw = (W - 48) / weeks.length;
  let city = '', months = '', last = '';
  weeks.forEach((w, i) => {
    const x = 24 + i * bw, h = w.n ? 14 + 132 * Math.sqrt(w.n / max) : 4;
    const far = i % 3 === 1;
    let b = `<rect x="${x.toFixed(1)}" y="${(Y - h).toFixed(1)}" width="${(bw - 1.6).toFixed(1)}" height="${h.toFixed(1)}" fill="${i === top ? t.top : far ? t.far : t.near}"/>`;
    // Una ventana encendida por cada día activo de la semana, repartidas por el edificio.
    for (let k = 0; k < w.days; k++) {
      const rows = Math.max(1, Math.floor((h - 8) / 12)), r = Math.floor(k / 2) % rows, c = k % 2;
      if (Math.floor(k / 2) >= rows) break;
      b += `<rect x="${(x + 2.8 + c * 5.6).toFixed(1)}" y="${(Y - h + 6 + r * 12).toFixed(1)}" width="3.4" height="5.5" fill="${i === top ? t.panel : t.lit}"${(i + k) % 4 === 0 ? ` class="w" style="animation-delay:${-((i * 7 + k) % 11)}s"` : ''}/>`;
    }
    city += `<g class="g" style="animation-delay:${(i * 0.022).toFixed(2)}s">${b}</g>`;
    const m = MONTHS[Number(w.date.slice(5, 7)) - 1];
    if (m !== last && i < weeks.length - 1) { if (i > 0) months += text(m, x, Y + 22, 12, theme === 'noche' ? t.muted : '#FFFFFF'); last = m; }
  });
  let ripples = '';
  for (let i = 0; i < 6; i++) ripples += `<path d="M0 ${Y + 34 + i * 6}H${W}" stroke="${t.glint}" stroke-width="1.4" stroke-linecap="round" stroke-dasharray="${40 + i * 13} ${90 + i * 21}" opacity=".3" class="r" style="--o:${(130 + i * 34) * (i % 2 ? 1 : -1)}"/>`;
  const facts = [[fmt(current), current === 1 ? 'día de racha' : 'días de racha'], [fmt(best), 'mejor racha'], [fmt(active), 'días activos'], [fmt(d.repos), 'repos públicos']];
  let head = text(fmt(d.total), 24, 62, 46, t.ink, 'n') + text('contribuciones en el último año', 26, 88, 16, t.ink);
  facts.forEach(([n, l], i) => { const x = 458 + i * 112; head += text(n, x, 55, 26, t.ink, 'n') + text(l, x, 76, 13, t.ink); });
  const langs = Object.entries(d.languages).sort((a, b) => b[1] - a[1]);
  const sum = langs.reduce((a, [, n]) => a + n, 0) || 1;
  const shown = langs.slice(0, 6).filter(([, n]) => n / sum >= 0.005);
  const totalShown = shown.reduce((a, [, n]) => a + n, 0);
  let x = 24, bar = '', legend = '', lx = 24;
  for (const [name, n] of shown) {
    const w = ((W - 48) * n) / totalShown, color = LANG[name] || '#8C95C4';
    bar += `<rect x="${x.toFixed(1)}" y="348" width="${Math.max(1, w - 2).toFixed(1)}" height="16" fill="${color}"/>`; x += w;
    const label = `${name} ${((n / sum) * 100).toFixed(1).replace('.', ',')} %`;
    legend += `<path d="M${lx + 5} 387l6 6-6 6-6-6z" fill="${color}"/>` + text(label, lx + 17, 398, 14, t.ink); lx += textWidth(label, 14) + 38;
  }
  const label = `GitHub de ${USER}: ${fmt(d.total)} contribuciones en el último año, ${current} días de racha, ${best} de mejor racha, ${active} días activos y ${d.repos} repositorios públicos. Lenguajes: ${shown.map(([n, s]) => `${n} ${Math.round((s / sum) * 100)} %`).join(', ')}.`;
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" role="img" aria-label="${label}"><style>.g{transform-box:fill-box;transform-origin:50% 100%;animation:g .9s cubic-bezier(.2,.8,.2,1) both}@keyframes g{from{transform:scaleY(0)}}.w{animation:w 11s steps(1) infinite}@keyframes w{0%,72%{opacity:1}73%,88%{opacity:.15}}.r{animation:r 11s linear infinite}@keyframes r{to{stroke-dashoffset:var(--o)}}@media (prefers-reduced-motion:reduce){*{animation:none!important}}</style><defs><linearGradient id="s" x1="0" y1="0" x2="0" y2="1">${t.sky.map((c, i) => `<stop offset="${i / 2}" stop-color="${c}"/>`).join('')}</linearGradient><linearGradient id="v" x1="0" y1="0" x2="0" y2="1"><stop stop-color="${t.river[0]}"/><stop offset="1" stop-color="${t.river[1]}"/></linearGradient><clipPath id="c"><rect width="${W}" height="${H}" rx="14"/></clipPath></defs><g clip-path="url(#c)"><rect width="${W}" height="${Y}" fill="url(#s)"/>${head}${city}<rect y="${Y}" width="${W}" height="62" fill="url(#v)"/>${ripples}${months}<rect y="${Y + 62}" width="${W}" height="${H - Y - 62}" fill="${t.panel}"/>${bar}${legend}</g><rect x=".5" y=".5" width="${W - 1}" height="${H - 1}" rx="13.500" fill="none" stroke="${t.line}"/></svg>\n`;
}

const data = process.argv[2] ? JSON.parse(readFileSync(process.argv[2], 'utf8')) : await fetchData();
for (const theme of Object.keys(THEMES)) writeFileSync(here(`../assets/estadisticas-${theme}.svg`), render(data, theme));
console.log(`${data.total} contribuciones, ${data.repos} repositorios, ${data.days.length} días`);
