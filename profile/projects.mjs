import { fit, logo, motion, rect, square } from './svg.mjs';
import { trail } from './pixels.mjs';

export function projectHeading({ text, p }) {
  const label = motion(
    rect(37, 23, 215, 36, p.cells[0], 8) + text(54, 48, '05 // FEATURED', 21, p.cells[4]),
    0,
    'rise'
  );
  const body = label + motion(text(37, 112, 'Featured Projects', 42), 0.13, 'rise') + trail(1063, 75, p);
  return { w: 1280, h: 144, alt: 'Featured Projects', body };
}

function wrap(value, columns) {
  const lines = [];
  for (const word of value.split(/\s+/)) {
    if (!lines.length || lines.at(-1).length + word.length >= columns) lines.push(word);
    else lines[lines.length - 1] += ' ' + word;
  }
  return lines;
}

function outline(p, x, y, h) {
  return rect(x, y, 628, h, p.bg, 22, ` stroke="${p.border}" stroke-width="2"`);
}

function projectBadgeIcon(kind, p) {
  const bg = square(34, 36, 82, p.cells[0], 15) + rect(34, 36, 82, 82, 'none', 15, ` stroke="${p.cells[2]}" stroke-width="1.5"`);
  const stroke = p.cells[4];
  const paths = {
    billing:
      `<rect x="50" y="54" width="50" height="36" rx="5" fill="none" stroke="${stroke}" stroke-width="3"/>` +
      `<path d="M50 66h50M60 79h14M82 79h8" fill="none" stroke="${stroke}" stroke-width="3" stroke-linecap="round"/>` +
      `<path d="M63 97l9-7 7 5 11-10" fill="none" stroke="${p.cells[3]}" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/>`,
    chat:
      `<path d="M52 56h36a6 6 0 0 1 6 6v18a6 6 0 0 1-6 6H68l-11 9v-9h-5a6 6 0 0 1-6-6V62a6 6 0 0 1 6-6Z" fill="none" stroke="${stroke}" stroke-width="3" stroke-linejoin="round"/>` +
      `<circle cx="62" cy="71" r="2.8" fill="${p.cells[3]}"/><circle cx="72" cy="71" r="2.8" fill="${p.cells[3]}"/><circle cx="82" cy="71" r="2.8" fill="${p.cells[3]}"/>`,
    music:
      `<path d="M67 90V60l25-6v30" fill="none" stroke="${stroke}" stroke-width="3.2" stroke-linecap="round" stroke-linejoin="round"/>` +
      `<path d="M67 69l25-6" fill="none" stroke="${p.cells[3]}" stroke-width="2.5"/>` +
      `<circle cx="61" cy="91" r="6.5" fill="none" stroke="${stroke}" stroke-width="3"/>` +
      `<circle cx="86" cy="85" r="6.5" fill="none" stroke="${stroke}" stroke-width="3"/>`,
    book:
      `<path d="M49 62l26-11 26 11-26 11-26-11Z" fill="none" stroke="${stroke}" stroke-width="3" stroke-linejoin="round"/>` +
      `<path d="M59 67v15c0 4 7 8 16 8s16-4 16-8V67" fill="none" stroke="${stroke}" stroke-width="3" stroke-linecap="round"/>` +
      `<path d="M98 64v17" fill="none" stroke="${p.cells[3]}" stroke-width="3" stroke-linecap="round"/>`,
  };
  return bg + (paths[kind] ?? paths.billing);
}

export function project({ text, p }, item) {
  const { name, badge, icon, description, role, stack, status } = item;
  const badgeWidth = 24 + badge.length * 10.6;
  const x = 138;
  const right = 596;
  const badgeX = right - badgeWidth;
  const color = p.cells[4];

  let body = motion(projectBadgeIcon(icon, p), 0.05);
  body += motion(
    text(x, 65, name, fit(name, badgeX - x - 14, 26)) +
      rect(badgeX, 36, badgeWidth, 36, p.cells[0], 7, ` stroke="${p.cells[1]}" stroke-width="1.5"`) +
      text(badgeX + badgeWidth / 2, 60, badge, 16, color, 'middle'),
    0.1,
    'rise'
  );

  const lines = wrap(description, 39);
  if (lines.length > 4) throw new Error(`Shorten the description for ${name} to fit four lines.`);
  lines.forEach((line, i) => {
    body += motion(text(x, 105 + i * 26, line, fit(line, right - x, 19), p.muted), 0.2 + i * 0.08, 'rise');
  });

  let y = 218;
  for (const [label, value] of [
    ['ROLE', role],
    ['STACK', stack],
    ['STATUS', status],
  ]) {
    const parts = wrap(value, 35);
    const labelText = text(x, y, label, 17, color);
    const valueText = parts.map((part, i) => text(222, y + i * 22, part, fit(part, right - 222, 18))).join('');
    body += motion(labelText + valueText, 0.52 + (y - 218) * 0.003, 'rise');
    y += 34 + (parts.length - 1) * 22;
  }
  if (y > 352) throw new Error(`Shorten role, stack or status for ${name}.`);

  return {
    w: 630,
    h: 336,
    frame: outline(p, 1, 1, 370),
    body,
    alt: `${name} (${badge}) — ${description} Role: ${role}. Stack: ${stack}. Status: ${status}.`,
  };
}

const iconPaths = {
  open: 'M12 4H3v17h17v-9 M13 2h9v9 M22 2 10 14',
  tool: 'M14 4a6 6 0 0 0-6 8L2 18l4 4 6-6a6 6 0 0 0 8-7l-4 4-5-5z',
};

export function projectAction({ p, text }, item, index) {
  const { label, url } = item.actions[index];
  const isGithub = Boolean(url && new URL(url).hostname === 'github.com');
  const kind = isGithub ? 'github' : url ? 'open' : 'tool';
  const width = Math.min(272, Math.max(176, Math.ceil(label.length * 11.4 + 68)));
  const x = index ? 9 : 306 - width;
  const ink = url ? p.ink : p.muted;
  const fill = url ? p.cells[0] : p.bg;
  const stroke = url ? p.cells[2] : p.border;
  const size = fit(label, width - 54, 19);
  const start = x + (width - label.length * size * 0.6 - 33) / 2;
  const icon =
    kind === 'github'
      ? logo('GitHub', start, 17, 23, ink)
      : `<path transform="translate(${start} 16)" d="${iconPaths[kind]}" stroke="${ink}" stroke-width="2" fill="none" stroke-linecap="round" stroke-linejoin="round"/>`;
  const body = motion(
    rect(x, 2, width, 54, fill, 11, ` stroke="${stroke}" stroke-width="1.5"`) + icon + text(start + 33, 36, label, size, ink),
    0.82 + index * 0.11,
    'rise'
  );
  return {
    w: 315,
    h: 91,
    frame: outline(p, index ? -314 : 1, -32, 122),
    body,
    alt: `${item.name} — ${label}${url ? '' : ' (unavailable)'}`,
  };
}
