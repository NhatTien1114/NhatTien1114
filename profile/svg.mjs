import { readFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import subsetFont from 'subset-font';
import * as icons from 'simple-icons';

export const themes = {
  light: {
    bg: '#F7FAFF',
    border: '#CEDDF7',
    ink: '#0F1B3D',
    muted: '#4B5E8A',
    cells: ['#E6EFFC', '#B6D0FA', '#6FA3F7', '#2563EB', '#1D4ED8'],
    shine: '#CFE8FF',
  },
  dark: {
    bg: '#0D1321',
    border: '#1E3159',
    ink: '#F1F5FF',
    muted: '#9FB3D9',
    cells: ['#14203B', '#1B3B7A', '#255EC4', '#3B82F6', '#7CC4FA'],
    shine: '#CFE8FF',
  },
};

export const xml = value =>
  String(value)
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&apos;');

export const rect = (x, y, w, h, fill, r = 0, extra = '') =>
  `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${r}" fill="${fill}"${extra}/>`;

export const square = (x, y, s, fill, r = 2) => rect(x, y, s, s, fill, r);

export const motion = (body, delay = 0, kind = 'pop') =>
  `<g class="${kind}" style="--d:${delay.toFixed(3)}s">${body}</g>`;

export const repeat = (count, fn) => Array.from({ length: count }, (_, i) => fn(i)).join('');

export const fit = (value, width, max) => Math.min(max, Math.floor(width / (0.61 * [...value].length)));

const fonts = new Map();
const require = createRequire(import.meta.url);
const FONT_FILES = {
  latin: require.resolve('@fontsource/jetbrains-mono/files/jetbrains-mono-latin-600-normal.woff2'),
  'latin-ext': require.resolve('@fontsource/jetbrains-mono/files/jetbrains-mono-latin-ext-600-normal.woff2'),
  vietnamese: require.resolve('@fontsource/jetbrains-mono/files/jetbrains-mono-vietnamese-600-normal.woff2'),
};

async function fontFace(chars, range) {
  if (!chars) return '';
  const key = range + chars;
  if (!fonts.has(key)) {
    const file = FONT_FILES[range];
    if (!file) throw new Error(`Unsupported font range: ${range}`);
    const font = await subsetFont(await readFile(file), chars, {
      targetFormat: 'woff2',
      keepFeatures: [],
      noHinting: true,
      preserveNameIds: [0, 13, 14],
    });
    fonts.set(
      key,
      `@font-face{font-family:'JetBrains Mono';font-weight:600;src:url(data:font/woff2;base64,${font.toString('base64')}) format('woff2')}`
    );
  }
  return fonts.get(key);
}

const css = `
text{font:600 1em 'JetBrains Mono',monospace;font-variant-ligatures:none}
@media (prefers-reduced-motion:no-preference){
 .pop,.flip,.drop,.draw,.light,.rise,.spark{transform-box:fill-box;transform-origin:center;animation:pop 12s ease-out calc(var(--d,0s) - var(--phase)) infinite both}
 .flip{animation-name:flip}.drop{animation-name:drop}.rise{animation-name:rise}
 .draw{animation-name:draw;transform-origin:top}.light{animation-name:light}.spark{animation-name:spark}
}
@keyframes pop{0%,84%,100%{opacity:0;transform:scale(.12)}1.5%{opacity:1;transform:scale(1.08)}2.6%,81%{opacity:1;transform:scale(1)}}
@keyframes rise{0%,84%,100%{opacity:0;transform:translateY(7px)}3%,81%{opacity:1;transform:none}}
@keyframes flip{0%,84%,100%{opacity:0;transform:perspective(450px) rotateY(-89deg)}4%,81%{opacity:1;transform:none}}
@keyframes drop{0%,84%,100%{opacity:0;transform:translateY(-24px)}1.8%,81%{opacity:1;transform:none}}
@keyframes draw{0%,84%,100%{transform:scaleY(0)}4%,81%{transform:scaleY(1)}}
@keyframes light{0%,84%,100%{opacity:0;transform:scale(.4)}2%,81%{opacity:1;transform:none}2%,9%,16%,81%{fill:var(--primary)}12%{fill:var(--shine)}}
@keyframes spark{0%,84%,100%{opacity:0}2%,81%{opacity:1}0%,6%{fill:var(--shine)}10%,81%{fill:var(--accent)}}
@media (prefers-reduced-motion:reduce){*{animation:none!important}}
`;

export function canvas(theme) {
  const p = themes[theme];
  const chars = new Set();
  const text = (x, y, value, size = 24, fill = p.ink, anchor = 'start') => {
    for (const ch of String(value)) chars.add(ch);
    return `<text x="${x}" y="${y}" text-anchor="${anchor}" fill="${fill}" style="font-size:${size}px">${xml(value)}</text>`;
  };

  async function svg({ w, h, alt, body, frame }) {
    const used = [...chars].sort();
    let face = await fontFace(
      used.filter(ch => ch.codePointAt(0) <= 255 || /[\u2000-\u206f\u2190-\u2193\u25b8]/u.test(ch)).join(''),
      'latin'
    );
    const extra = used
      .filter(ch => ch.codePointAt(0) > 255 && !/[\u2000-\u206f\u2190-\u2193\u25b8]/u.test(ch))
      .join('');
    if (extra) {
      for (const [pattern, range] of [
        [/[\u0100-\u1eff]/u, 'latin-ext'],
        [/[ĂăĐđĨĩŨũƠơƯư\u1ea0-\u1ef9]/u, 'vietnamese'],
      ]) {
        const subset = [...extra].filter(ch => pattern.test(ch)).join('');
        if (subset) face += await fontFace(subset, range);
      }
    }
    frame ??= rect(1, 1, w - 2, h - 2, p.bg, 22, ` stroke="${p.border}" stroke-width="2"`);
    const phase = w === 1280 && h === 420 ? '0s' : '2.4s';
    return `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}" role="img" style="--phase:${phase};--primary:${p.cells[3]};--accent:${p.cells[4]};--shine:${p.shine}">
<title>${xml(alt)}</title>
<style>${face}${css}</style>
${frame}
${body}
</svg>\n`;
  }

  return { p, text, svg, theme };
}

const logoMap = new Map(
  Object.values(icons)
    .filter(i => i?.path)
    .flatMap(i => [
      [i.title.toLowerCase(), i.path],
      [i.slug, i.path],
    ])
);

const ALIASES = {
  'react native': 'react',
  maven: 'apachemaven',
  'next.js': 'nextdotjs',
};

export function logo(name, x, y, size, color) {
  const key = name.toLowerCase();
  if (key === 'java') {
    return `<g transform="translate(${x} ${y}) scale(${size / 32})" fill="none" stroke="${color}" stroke-linecap="round" stroke-linejoin="round" stroke-width="1.8">
      <path d="M18 1c1 4-10 5-5 10l3 3M22 5c-8 3-6 6-4 8"/>
      <path d="M11 14c-9 1-7 4 1 4 4 0 8-.6 10-1M8 18l2 6c1 3 11 3 12 0l1-6M23 17c6-3 8 4 1 5"/>
      <path d="M6 25c-7 3 3 4 11 4 4 0 8-.5 10-2M14 31c6 0 12-.6 15-2"/>
    </g>`;
  }
  if (key === 'sql server') {
    return `<g transform="translate(${x} ${y}) scale(${size / 24})" fill="none" stroke="${color}" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round">
      <ellipse cx="12" cy="5.5" rx="7.5" ry="3"/>
      <path d="M4.5 5.5v13c0 1.7 3.4 3 7.5 3s7.5-1.3 7.5-3v-13"/>
      <path d="M4.5 12c0 1.7 3.4 3 7.5 3s7.5-1.3 7.5-3"/>
    </g>`;
  }
  if (key === 'linkedin') {
    return `<g transform="translate(${x} ${y}) scale(${size / 24})">
      <path fill="${color}" d="M20.45 2H3.55A1.55 1.55 0 0 0 2 3.55v16.9A1.55 1.55 0 0 0 3.55 22h16.9A1.55 1.55 0 0 0 22 20.45V3.55A1.55 1.55 0 0 0 20.45 2ZM8.09 18.8H5.16V9.36h2.93v9.44ZM6.62 8.07a1.7 1.7 0 1 1 0-3.4 1.7 1.7 0 0 1 0 3.4Zm12.18 10.73h-2.92v-4.59c0-1.1-.02-2.5-1.53-2.5-1.53 0-1.76 1.2-1.76 2.42v4.67H9.67V9.36h2.8v1.29h.04c.39-.74 1.35-1.52 2.77-1.52 2.96 0 3.52 1.95 3.52 4.49v5.18Z"/>
    </g>`;
  }
  if (key === 'portfolio') {
    return `<g transform="translate(${x} ${y}) scale(${size / 24})" fill="none" stroke="${color}" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
      <circle cx="12" cy="12" r="9.5"/>
      <ellipse cx="12" cy="12" rx="4.2" ry="9.5"/>
      <path d="M2.8 9h18.4M2.8 15h18.4"/>
    </g>`;
  }
  if (key === 'email') {
    return `<g transform="translate(${x} ${y}) scale(${size / 24})" fill="none" stroke="${color}" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
      <rect x="2.5" y="4.5" width="19" height="15" rx="2.5"/>
      <path d="M3.5 6l8.5 7 8.5-7"/>
    </g>`;
  }
  const path = logoMap.get(ALIASES[key] ?? key);
  const fallback = 'M8 6l-6 6 6 6 M16 6l6 6-6 6 M14 3l-4 18';
  return (
    `<g transform="translate(${x} ${y}) scale(${size / 24})">` +
    (path
      ? `<path fill="${color}" d="${path}"/>`
      : `<path fill="none" stroke="${color}" stroke-width="2" stroke-linejoin="round" d="${fallback}"/>`) +
    '</g>'
  );
}
