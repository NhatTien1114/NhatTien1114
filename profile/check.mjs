import assert from 'node:assert/strict';
import { readFile, readdir } from 'node:fs/promises';
import { DOMParser } from '@xmldom/xmldom';
import sharp from 'sharp';

const read = path => readFile(new URL(path, import.meta.url), 'utf8');
const files = (await readdir(new URL('cards/', import.meta.url))).filter(f => f.endsWith('.svg'));
const readme = await read('../README.md');
const config = JSON.parse(await read('config.json'));

const expectedLinks = [
  config.portfolio,
  ...config.projects.map(project => project.actions.find(a => a.url)?.url).filter(Boolean),
  ...config.links.map(item => item.url),
];

assert.deepEqual(
  [...readme.matchAll(/<a href="([^"]+)"><picture>/g)].map(m => m[1].replaceAll('&amp;', '&')),
  expectedLinks
);

const DYNAMIC_CARDS = new Set(['commits', 'stats', 'languages', 'streak']);
const apiBase = config.apiBaseUrl?.trim().replace(/\/+$/, '') || '';

const picturePattern =
  /<picture><source media="\(prefers-color-scheme: dark\)" srcset="([^"]+)"><img(?: align="top")? width="(\d+(?:\.\d+)?)%" src="([^"]+)" alt="([^"]+)"><\/picture>/g;

const pictures = [...readme.matchAll(picturePattern)].map(([, darkSrc, width, lightSrc, alt]) => {
  const localMatch = darkSrc.match(/^profile\/cards\/([\w-]+)-dark\.svg$/);
  if (localMatch) {
    const id = localMatch[1];
    assert.equal(lightSrc, `profile/cards/${id}-light.svg`, `Mismatched light src for ${id}`);
    assert.ok(!(apiBase && DYNAMIC_CARDS.has(id)), `Expected live URL for dynamic card ${id}`);
    return [id, width, alt];
  }
  assert.ok(apiBase, `Unexpected non-local card URL when apiBaseUrl is unset: ${darkSrc}`);
  const escapedBase = apiBase.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const liveMatch = darkSrc.match(new RegExp(`^${escapedBase}/api/card\\?id=([\\w-]+)&amp;theme=dark$`));
  assert.ok(liveMatch, `Unexpected dark card URL: ${darkSrc}`);
  const id = liveMatch[1];
  assert.ok(DYNAMIC_CARDS.has(id), `Only dynamic cards should use live API URL: ${id}`);
  assert.equal(lightSrc, `${apiBase}/api/card?id=${id}&amp;theme=light`, `Mismatched live light URL for ${id}`);
  return [id, width, alt];
});
assert.equal(pictures.length, 13 + config.projects.length, 'Each card needs both themes and alt text');
assert.deepEqual(
  files.sort(),
  pictures.flatMap(([id]) => [id + '-dark.svg', id + '-light.svg']).sort()
);

for (const [id, width] of pictures) {
  const isProject = /^project-\d+$/.test(id);
  const size = id.startsWith('link-')
    ? 300
    : isProject || ['stats', 'languages'].includes(id)
      ? 630
      : 1280;
  assert.equal(+width, { 300: 23, 630: 49, 1280: 100 }[size]);

  for (const theme of ['light', 'dark']) {
    const file = `${id}-${theme}.svg`;
    const svg = await read('cards/' + file);
    const doc = new DOMParser({
      onError(level, message) {
        throw new Error(`${file} ${level} ${message}`);
      },
    }).parseFromString(svg, 'image/svg+xml');
    const root = doc.documentElement;
    assert.equal(root.namespaceURI, 'http://www.w3.org/2000/svg', file);
    assert.equal(root.localName, 'svg', file);
    assert.equal(+root.getAttribute('width'), size, file);
    if (id === 'header') {
      assert.equal(root.getAttribute('height'), '420');
      const grid = doc.getElementById('avatar-grid');
      assert.equal(grid?.getElementsByTagName('rect').length, 1600, file);
      assert.ok(doc.getElementById('name-glint') && svg.includes('@keyframes white-sweep'), file);
    }
    assert.match(svg, /data:font\/woff2;base64,d09GMg/, file);
    assert.match(svg, /@keyframes .*?{/s, file);
    assert.match(svg, /prefers-reduced-motion:reduce.*animation:none/, file);
    const sanitized = svg.replace('url(#name-cells)', '').replace('url(#white-glint)', '');
    assert.doesNotMatch(
      sanitized,
      /<(?:script|a|foreignObject|animate|set)\b|(?:\s|:)(?:href|on\w+)\s*=|:hover|@import|url\((?!data:font)/i,
      file
    );
    const raster = await sharp(Buffer.from(svg)).resize({ width: 250 }).png().toBuffer();
    assert.ok(raster.length > 200, file);
  }
}

console.log(`Verified ${files.length} standalone animated SVGs, ${pictures.length} theme pairs, and ${expectedLinks.length} linked cards.`);
