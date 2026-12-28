import { motion, square, themes } from './svg.mjs';

export async function fetchAvatar(username, request = fetch) {
  if (!/^[a-z\d](?:[a-z\d-]{0,37}[a-z\d])?$/i.test(username)) {
    throw new Error('Invalid GitHub username for avatar.');
  }
  const { default: sharp } = await import('sharp');
  const response = await request(`https://avatars.githubusercontent.com/${username}?s=512`, {
    signal: AbortSignal.timeout(15000),
  });
  if (!response.ok) throw new Error(`GitHub avatar returned HTTP ${response.status}.`);
  if (!/^image\/(png|jpeg|webp|gif|avif)\b/i.test(response.headers.get('content-type') ?? '')) {
    throw new Error('Expected a raster image from GitHub for the avatar.');
  }
  return sharp(await response.arrayBuffer(), { limitInputPixels: 16_777_216 })
    .rotate()
    .resize(512, 512, { fit: 'contain', background: '#00000000' })
    .png({ compressionLevel: 9 })
    .toBuffer();
}

const side = 40;
const cells = side * side;
const palette = {
  light: ['#0A1940', '#102B6B', '#1A459E', '#2563EB', '#568FF7', '#8FB8FA', '#C7DCFD'],
  dark: ['#132347', '#1C3975', '#2757B0', '#3B82F6', '#6CA6FA', '#9EC5FC', '#D6E7FF'],
};

function neighbors(i) {
  const indices = [];
  if (i % side) indices.push(i - 1);
  if (i % side < side - 1) indices.push(i + 1);
  if (i >= side) indices.push(i - side);
  if (i < cells - side) indices.push(i + side);
  return indices;
}

function background(data) {
  const corners = [0, side - 1, cells - side, cells - 1];
  const same = (a, b) => [0, 1, 2, 3].every(ch => Math.abs(data[4 * a + ch] - data[4 * b + ch]) <= 9);
  const seed = corners.find(a => corners.filter(b => same(a, b)).length >= 3);
  const hidden = new Set();
  if (seed === undefined) return hidden;
  const queue = [...corners];
  while (queue.length) {
    const i = queue.pop();
    if (hidden.has(i) || !same(seed, i)) continue;
    hidden.add(i);
    queue.push(...neighbors(i));
  }
  return hidden;
}

export async function avatarPixels(buffer) {
  const { default: sharp } = await import('sharp');
  const data = await sharp(buffer)
    .resize(side, side, { fit: 'contain', background: '#00000000' })
    .toColourspace('srgb')
    .ensureAlpha()
    .raw()
    .toBuffer();
  const hidden = background(data);
  const values = Array.from({ length: cells }, (_, i) => {
    if (hidden.has(i) || data[4 * i + 3] < 100) return null;
    return 0.299 * data[4 * i] + 0.587 * data[4 * i + 1] + 0.114 * data[4 * i + 2];
  });
  const sorted = values.filter(v => v !== null).sort((a, b) => a - b);
  const low = sorted[Math.floor(sorted.length * 0.04)];
  const high = sorted[Math.floor(sorted.length * 0.98)];
  return values.map((value, i) => {
    if (value === null) return -1;
    if (high - low < 1) return Math.round((value * 6) / 255);
    const adjacent = neighbors(i);
    const blur = adjacent.reduce((sum, j) => sum + (values[j] ?? value), 0) / adjacent.length;
    const contrast = (value + 1.15 * (value - blur) - low) / (high - low);
    return Math.round(6 * Math.max(0, Math.min(1, contrast)) ** 1.1);
  });
}

export function drawAvatar(tones, p) {
  const colors = p.bg === themes.light.bg ? palette.light : palette.dark;
  const wave = Array(2 * side - 1).fill('');
  tones.forEach((tone, i) => {
    const x = i % side;
    const y = Math.floor(i / side);
    wave[x + y] += square(42 + x * 8.5, 40 + y * 8.5, 7.7, tone === -1 ? p.cells[0] : colors[tone], 1.5);
  });
  return '<g id="avatar-grid">' + wave.map((row, i) => motion(row, 0.015 * i, 'rise')).join('') + '</g>';
}
