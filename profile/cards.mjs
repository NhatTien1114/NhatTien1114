import { drawAvatar } from './avatar.mjs';
import { fit, logo, motion, rect, repeat, square } from './svg.mjs';
import { nameGrid, sprite, trail } from './pixels.mjs';
import { languageShares, streaks } from './metrics.mjs';

const num = n => n.toLocaleString('en-US');
const title = ({ text, p }, icon, label) =>
  motion(sprite(icon, 38, 36, 4, p) + text(86, 61, label, 31), 0, 'rise');
const card = (w, h, alt, body) => ({ w, h, alt, body });

export function header(c, config, avatar) {
  const { text, p } = c;
  const { name, pixelName, username, location, role, portfolio } = config;
  const host = new URL(portfolio).hostname;
  const site = host.length > 28 ? 'Visit portfolio' : host;
  const body =
    drawAvatar(avatar, p) +
    motion(text(423, 58, '>_', 28, p.cells[3]) + text(476, 58, '@' + username, 25, p.muted), 0.12, 'rise') +
    trail(1053, 39, p) +
    nameGrid(pixelName ?? name, p) +
    motion(text(423, 331, role, fit(role, 810, 27)), 0.72, 'rise') +
    motion(
      sprite('pin', 424, 356, 3.6, p) + text(464, 378, location, fit(location, 420, 23), p.muted),
      0.88,
      'rise'
    ) +
    motion(
      text(1191, 378, site, fit(site, 320, 22), p.cells[4], 'end') +
        `<path d="M1206 377l19-19m-15 0h15v15" fill="none" stroke="${p.cells[4]}" stroke-width="3"/>`,
      0.94,
      'rise'
    );
  return card(1280, 420, `${name} (@${username}) — ${role} · ${location} · Visit portfolio`, body);
}

export function bio(c, config) {
  const { text, p } = c;
  const lines = config.about ?? [];
  let body = title(c, 'user', 'About me') + text(1240, 59, '$ cat about.md', 22, p.muted, 'end');
  lines.forEach((line, i) => {
    const y = 114 + i * 44;
    body += motion(
      square(42, y - 13, 10, p.cells[3], 2) + text(72, y, line, fit(line, 1168, 22), p.ink),
      0.12 + i * 0.14,
      'rise'
    );
  });
  return card(1280, 100 + lines.length * 44, 'About me — ' + lines.join(' '), body);
}

const shorten = (value, max) => ([...value].length > max ? [...value].slice(0, max - 3).join('') + '...' : value);

export function commits(c, { username, timeZone }, recent) {
  const { text, p } = c;
  const format = new Intl.DateTimeFormat('en-GB', {
    timeZone,
    year: 'numeric',
    month: 'short',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
    timeZoneName: 'shortOffset',
  });
  let body = title(c, 'branch', 'Recent commits') + text(1240, 59, '$ git log --all --graph', 22, p.muted, 'end');
  if (!recent.length) {
    return card(1280, 163, 'No public commits yet', body + text(38, 125, 'No public commits yet.', 23, p.muted));
  }
  let lines = '';
  let nodes = '';
  const alt = [];
  recent.forEach(({ sha, repo, branch, message, date }, i) => {
    const y = 115 + i * 82;
    const d = 0.12 + i * 0.23;
    const stamp = format.format(new Date(date)).replace(',', '');
    const project = repo.toLowerCase().startsWith(username.toLowerCase() + '/') ? repo.split('/')[1] : repo;
    const label = shorten(project + (branch ? ' / ' + branch : ''), 51);
    if (i) lines += motion(rect(50, y - 82, 4, 82, p.cells[2]), d - 0.19, 'draw');
    const node = i
      ? square(43, y - 9, 18, p.cells[2], 3)
      : square(40, y - 12, 24, p.cells[3], 4) + square(47, y - 5, 10, p.bg, 1);
    nodes +=
      motion(node, d) +
      motion(
        text(86, y + 8, sha.slice(0, 7), 24, p.cells[4]) +
          text(218, y + 8, label, fit(label, 692, 23)) +
          text(1240, y + 8, stamp, 20, p.muted, 'end') +
          text(218, y + 40, shorten(message, 76), 22, p.muted),
        d,
        'rise'
      );
    alt.push(`${sha.slice(0, 7)} ${label} — ${message} (${stamp})`);
  });
  return card(1280, 112 + recent.length * 82, 'Recent public commits — ' + alt.join('. '), body + lines + nodes);
}

export function stack(c, { stack: tools }) {
  if (!tools.length || tools.length > 24) throw new Error('Choose between 1 and 24 stack tools.');
  const { text, p } = c;
  const columns = tools.length <= 8 ? tools.length : 6;
  const rows = Math.ceil(tools.length / columns);
  const gap = 14;
  const tileW = Math.floor((1204 - gap * (columns - 1)) / columns);
  const tileH = rows > 1 ? 132 : Math.min(189, tileW);
  const stepX = tileW + gap;
  const stepY = tileH + gap;
  const iconSize = Math.round(Math.min(tileW, tileH) * 0.42);

  const body =
    title(c, 'stack', 'Tech stack') +
    trail(1063, 40, p) +
    tools
      .map((name, i) => {
        const row = Math.floor(i / columns);
        const count = Math.min(columns, tools.length - row * columns);
        const x = (1280 - (count * stepX - gap)) / 2 + (i % columns) * stepX;
        const y = 94 + row * stepY;
        return motion(
          rect(x, y, tileW, tileH, p.cells[0], 16) +
            logo(name, x + (tileW - iconSize) / 2, y + Math.round(tileH * 0.16), iconSize, p.ink) +
            text(x + tileW / 2, y + Math.round(tileH * 0.83), name, fit(name, tileW - 16, 20), p.ink, 'middle'),
          0.06 + i * 0.055,
          'flip'
        );
      })
      .join('');

  return card(1280, 112 + rows * stepY, 'Tech stack — ' + tools.join(', '), body);
}

export function stats(c, data) {
  const { p, text } = c;
  const values = [
    ['Commits', data.commits],
    ['PRs', data.prs],
    ['Issues', data.issues],
    ['Stars', data.stars],
    ['Repos', data.repos],
  ];
  const max = Math.log1p(Math.max(...values.map(([, v]) => v))) || 1;
  let body = title(c, 'stats', 'GitHub stats');
  values.forEach(([label, value], i) => {
    const x = 91 + i * 112;
    const rows = value ? Math.max(1, Math.ceil((Math.log1p(value) / max) * 10)) : 0;
    body += repeat(rows, row =>
      repeat(4, col =>
        motion(
          square(x - 39 + 20 * col, 310 - row * 20, 17, p.cells[row >= rows - 1 ? 4 : row >= rows * 0.46 ? 3 : 2], 3),
          0.08 + i * 0.12 + row * 0.081 + col * 0.026,
          'drop'
        )
      )
    );
    body +=
      motion(text(x, 315 - rows * 20, num(value), fit(num(value), 108, 27), p.ink, 'middle'), 0.1 + i * 0.12 + rows * 0.081, 'rise') +
      text(x, 365, label, 21, p.muted, 'middle');
  });
  const alt = values.map(([label, v]) => `${label} ${num(v)}`).join(', ');
  return card(
    630,
    405,
    `${alt}. Commits, PRs and issues cover the past year. Stars and repos cover public repositories.`,
    body
  );
}

export function languages(c, data) {
  const { p, text } = c;
  const shares = languageShares(data.languages ?? {});
  const colors = [p.cells[3], p.cells[4], p.cells[2], p.cells[1], p.muted, p.ink];
  const grid = shares.flatMap(({ percent }, i) => Array(percent).fill(colors[i]));
  let body = title(c, 'grid', 'Languages');
  body += repeat(100, i =>
    motion(square(38 + (i % 10) * 26, 110 + Math.floor(i / 10) * 26, 22, grid[i] ?? p.cells[0], 4), 0.05 + i * 0.015)
  );
  if (!shares.length) body += text(334, 241, 'No language data', 23, p.muted);
  shares.forEach(({ name, percent }, i) => {
    const y = 245 + (i - (shares.length - 1) / 2) * 45;
    body += motion(
      square(328, y - 16, 17, colors[i], 3) +
        text(359, y, name, fit(name, 169, 22)) +
        text(594, y, percent + '%', 22, p.ink, 'end'),
      0.2 + i * 0.16,
      'rise'
    );
  });
  return card(
    630,
    405,
    'Languages by repository bytes — ' + (shares.map(s => `${s.name} ${s.percent}%`).join(', ') || 'No language data'),
    body
  );
}

const short = date => new Date(date).toLocaleDateString('en-US', { month: 'short', day: 'numeric', timeZone: 'UTC' });
function range(start, end) {
  if (!start || !end) return 'No active days';
  if (start === end) return short(start) + ', ' + start.slice(0, 4);
  const year = start.slice(0, 4) === end.slice(0, 4) ? '' : ', ' + start.slice(0, 4);
  return short(start) + year + ' – ' + short(end) + ', ' + end.slice(0, 4);
}

export function streak(c, data) {
  const { p, text } = c;
  const days = [...(data.days ?? [])].sort((a, b) => a.date.localeCompare(b.date));
  const { total: sum, current, longest } = streaks(days);
  const total = data.totalContributions ?? sum;
  const first = days[0].date;
  const last = days.at(-1).date;
  const offset = new Date(first).getUTCDay();
  const position = date => offset + (Date.parse(date) - Date.parse(first)) / 86400000;
  const weeks = Math.floor(position(last) / 7) + 1;
  const step = Math.min(15.5, 815 / weeks);

  let body = title(c, 'flame', 'Contribution streak') + text(1240, 59, 'GitHub · Last year', 21, p.muted, 'end');
  body += `<style>@media (prefers-reduced-motion:no-preference){
    .day-flash{animation:day-highlight 12s ease-out calc(var(--d) - var(--phase)) infinite both}
    }@keyframes day-highlight{0%,7%,100%{opacity:0}1.5%,3%{opacity:1}}</style>`;

  const months = [];
  days.forEach(({ date, count, level }, i) => {
    const slot = position(date);
    const col = Math.floor(slot / 7);
    const row = slot % 7;
    const x = 87 + Math.round(step * col);
    const y = 160 + row * 16;
    if (!i || row === 0) {
      const month = date.slice(0, 7);
      if (months.at(-1)?.month !== month) months.push({ month, col, x });
    }
    const block = rect(x, y, 13, 13, p.cells[level], 2.5, ` data-date="${date}" data-level="${level}"`);
    body += motion(block, 0.01 * col + 0.022 * row);
    if (count && longest.start && date >= longest.start && date <= longest.end) {
      const n = (Date.parse(date) - Date.parse(longest.start)) / 86400000;
      const delay = (0.92 + (1.45 * n) / longest.count).toFixed(3);
      body += rect(
        x,
        y,
        13,
        13,
        p.cells[4],
        2.5,
        ` class="day-flash" opacity="0" style="--d:${delay}s" stroke="${p.ink}" stroke-width="1.25"`
      );
    }
  });

  months.forEach(({ month, x, col }, i) => {
    if ((months[i + 1]?.col ?? weeks) - col < 3) return;
    const label = new Date(month + '-01').toLocaleString('en-US', { month: 'short', timeZone: 'UTC' });
    body += text(x, 142, label, 16, p.muted);
  });

  for (const [i, day] of [
    [1, 'Mon'],
    [3, 'Wed'],
    [5, 'Fri'],
  ]) {
    body += text(37, 172 + i * 16, day, 18, p.muted);
  }

  body +=
    text(38, 319, 'Contributions in the last year', 18, p.muted) +
    text(669, 319, 'Less', 18, p.muted) +
    repeat(5, i => square(727 + i * 21, 305, 16, p.cells[i])) +
    text(843, 319, 'More', 18, p.muted);

  body += rect(926, 93, 2, 255, p.border);

  const details = [
    ['Contributions', num(total), range(first, last)],
    ['Current streak', current.count + 'd', current.count ? range(current.start, current.end) : 'No current streak'],
    ['Longest streak', longest.count + 'd', range(longest.start, longest.end)],
  ];
  details.forEach(([label, value, dates], i) => {
    const y = 121 + i * 94;
    body += motion(
      text(958, y, label, 22) +
        text(1240, y, value, fit(value, 104, 28), p.cells[4], 'end') +
        text(958, y + 32, dates, fit(dates, 287, 18), p.muted),
      0.4 + 0.36 * i,
      'rise'
    );
  });

  return card(
    1280,
    387,
    details.map(([label, v, dates]) => `${label} ${v} (${dates})`).join('. '),
    body
  );
}

export function link(c, { name }) {
  const { p, text } = c;
  const size = fit(name, 196, 27);
  const x = (300 - name.length * size * 0.6 - 56) / 2;
  return card(
    300,
    100,
    name,
    motion(logo(name, x, 31, 38, p.cells[4]), 0.08, 'flip') + motion(text(x + 56, 60, name, size), 0.21, 'rise')
  );
}

export function footer(c) {
  const { p, text } = c;
  return card(
    1280,
    109,
    'git push origin main — Keep building, keep learning.',
    motion(text(39, 64, '$', 26, p.cells[3]) + text(73, 64, 'git push origin main', 24), 0.08, 'rise') +
      repeat(21, i => motion(square(400 + i * 19, 47, 15, p.cells[2 + Math.floor(i / 8)], 3), 0.28 + i * 0.048)) +
      motion(text(1241, 64, 'Keep building, keep learning.', 24, p.ink, 'end'), 1.5, 'rise')
  );
}
