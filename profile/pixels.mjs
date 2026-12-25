import { motion, rect, square, repeat } from './svg.mjs';

const font = {
  A: [14, 17, 17, 31, 17, 17, 17],
  B: [30, 17, 17, 30, 17, 17, 30],
  C: [15, 16, 16, 16, 16, 16, 15],
  D: [30, 17, 17, 17, 17, 17, 30],
  E: [31, 16, 16, 30, 16, 16, 31],
  F: [31, 16, 16, 30, 16, 16, 16],
  G: [15, 16, 16, 23, 17, 17, 15],
  H: [17, 17, 17, 31, 17, 17, 17],
  I: [31, 4, 4, 4, 4, 4, 31],
  J: [7, 2, 2, 2, 2, 18, 12],
  K: [17, 18, 20, 24, 20, 18, 17],
  L: [16, 16, 16, 16, 16, 16, 31],
  M: [17, 27, 21, 21, 17, 17, 17],
  N: [17, 25, 25, 21, 19, 19, 17],
  O: [14, 17, 17, 17, 17, 17, 14],
  P: [30, 17, 17, 30, 16, 16, 16],
  Q: [14, 17, 17, 17, 21, 18, 13],
  R: [30, 17, 17, 30, 20, 18, 17],
  S: [15, 16, 16, 14, 1, 1, 30],
  T: [31, 4, 4, 4, 4, 4, 4],
  U: [17, 17, 17, 17, 17, 17, 14],
  V: [17, 17, 17, 17, 17, 10, 4],
  W: [17, 17, 17, 21, 21, 27, 17],
  X: [17, 17, 10, 4, 10, 17, 17],
  Y: [17, 17, 10, 4, 4, 4, 4],
  Z: [31, 1, 2, 4, 8, 16, 31],
  0: [14, 17, 19, 21, 25, 17, 14],
  1: [4, 12, 4, 4, 4, 4, 14],
  2: [14, 17, 1, 2, 4, 8, 31],
  3: [30, 1, 1, 14, 1, 1, 30],
  4: [2, 6, 10, 18, 31, 2, 2],
  5: [31, 16, 16, 30, 1, 1, 30],
  6: [14, 16, 16, 30, 17, 17, 14],
  7: [31, 1, 2, 4, 8, 8, 8],
  8: [14, 17, 17, 14, 17, 17, 14],
  9: [14, 17, 17, 15, 1, 1, 14],
};

export function nameGrid(name, p) {
  const letters = name
    .toUpperCase()
    .normalize('NFD')
    .replace(/\p{Mark}/gu, '')
    .replaceAll('Đ', 'D');
  if (!/^[A-Z0-9 ]{1,12}$/.test(letters)) {
    throw new Error('Use 1 to 12 letters or digits for the pixel name.');
  }

  // Build exact column bitmasks (5 cols per char, 1 col gap, 3 cols per space).
  const activeCols = [];
  for (let i = 0; i < letters.length; i++) {
    const ch = letters[i];
    if (ch === ' ') {
      activeCols.push(null, null, null);
      continue;
    }
    const glyph = font[ch];
    for (let bit = 0; bit < 5; bit++) {
      activeCols.push(glyph.map(row => Boolean(row & (16 >> bit))));
    }
    if (i < letters.length - 1 && letters[i + 1] !== ' ') {
      activeCols.push(null);
    }
  }

  const cols = Math.max(27, activeCols.length + 2);
  const stepX = Math.floor(816 / cols);
  const stepY = Math.min(26, Math.max(stepX + 4, 21));
  const cellW = stepX - (stepX > 18 ? 3 : 2.5);
  const cellH = stepY - 3;
  const left = 828 - (cols * stepX) / 2;
  const top = 190 - (7 * stepY) / 2;
  const pad = Math.floor((cols - activeCols.length) / 2);

  let seed = 246;
  const random = () => ((seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 2 ** 32);
  let graph = '';
  let lit = '';
  let mask = '';

  for (let x = 0; x < cols; x++) {
    let column = '';
    let lights = '';
    const colBits = activeCols[x - pad] ?? null;
    for (let y = 0; y < 7; y++) {
      const a = left + x * stepX;
      const b = top + y * stepY;
      const r = Math.max(2, cellW * 0.16);
      const roll = random();
      column += rect(a, b, cellW, cellH, p.cells[roll < 0.68 ? 0 : roll < 0.93 ? 1 : 2], r);
      mask += rect(a, b, cellW, cellH, 'white', r);
      if (colBits?.[y]) {
        lights += rect(a, b, cellW, cellH, 'inherit', r);
      }
    }
    graph += motion(column, 0.01 * x, 'rise');
    if (lights) lit += motion(lights, 0.34 + (x / cols) * 1.14);
  }

  const sweep = `<defs>
<clipPath id="name-cells">${mask}</clipPath>
<linearGradient id="white-glint" x1="0" y1="0" x2="1" y2=".28">
  <stop stop-color="#FFFFFF" stop-opacity="0"/>
  <stop offset=".32" stop-color="#FFFFFF" stop-opacity=".24"/>
  <stop offset=".5" stop-color="#FFFFFF" stop-opacity=".95"/>
  <stop offset=".68" stop-color="#FFFFFF" stop-opacity=".24"/>
  <stop offset="1" stop-color="#FFFFFF" stop-opacity="0"/>
</linearGradient></defs>
<style>
@media (prefers-reduced-motion:no-preference){
 #name-glint{animation:white-sweep 12s ease-in-out infinite}
}
@keyframes white-sweep{
 0%,14%,48%,49%,81%,100%{transform:translateX(0)}
 30%,31%,64%,65%{transform:translateX(1080px)}
}
</style>
<g clip-path="url(#name-cells)"><rect id="name-glint" x="164" y="70" width="246" height="236" fill="url(#white-glint)"/></g>`;

  return graph + `<g fill="${p.cells[3]}">${lit}</g>` + sweep;
}

const sprites = {
  user: ['..333..', '.33333.', '..333..', '.......', '.33333.', '3333333', '3333333'],
  branch: ['333..333', '3.3..3.3', '333..333', '.3....3.', '.3..333.', '.3333...', '333.....', '3.3.....', '333.....'],
  stack: ['...3...', '.33333.', '3333333', '..333..', '33...33', '..333..', '33...33', '..333..'],
  stats: ['.....33', '.....33', '..33.33', '..33.33', '3.33.33', '3.33.33', '3.33.33'],
  grid: ['33.33.33', '33.33.33', '........', '33.33.33', '33.33.33', '........', '33.33.33', '33.33.33'],
  flame: ['...3...', '..33...', '..333.3', '.333333', '3333333', '333.333', '.3...3.', '..333..'],
  folder: ['333.....', '33333333', '3......3', '33333333', '33333333', '33333333', '33333333'],
  pin: ['..333..', '.3...3.', '3..3..3', '3..3..3', '.3...3.', '..3.3..', '...3...'],
};

export function sprite(name, x, y, unit, p) {
  const rows = sprites[name] ?? sprites.folder;
  return rows
    .map((line, j) =>
      repeat(line.length, i => (line[i] === '.' ? '' : rect(x + i * unit, y + j * unit, unit, unit, p.cells[Number(line[i])], 0.45)))
    )
    .join('');
}

export function trail(x, y, p, count = 9) {
  return repeat(count, i => motion(square(x + i * 20, y, 14, p.cells[Math.floor((4 * i) / (count - 1))], 2), i * 0.08));
}
