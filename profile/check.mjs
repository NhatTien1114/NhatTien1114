import assert from 'node:assert/strict';
import { readFile, readdir } from 'node:fs/promises';
import { DOMParser } from '@xmldom/xmldom';
import sharp from 'sharp';

const read = path => readFile(new URL(path, import.meta.url), 'utf8');
const files = (await readdir(new URL('cards/', import.meta.url))).filter(f => f.endsWith('.svg'));
const readme = await read('../README.md');
const config = JSON.parse(await read('config.json'));

const expectedLinks = [config.portfolio];
for (let i = 0; i < config.projects.length; i += 2) {
  const pair = config.projects.slice(i, i + 2);
  expectedLinks.push(...pair.map(project => project.actions.find(a => a.url)?.url).filter(Boolean));
  expectedLinks.push(...pair.flatMap(project => project.actions.map(a => a.url)).filter(Boolean));
}
expectedLinks.push(...config.links.map(item => item.url));

assert.deepEqual(
  [...readme.matchAll(/<a href="([^"]+)"><picture>/g)].map(m => m[1].replaceAll('&amp;', '&')),
  expectedLinks
);

const pictures = [
  ...readme.matchAll(
    /<picture><source media="\(prefers-color-scheme: dark\)" srcset="profile\/cards\/([\w-]+)-dark.svg"><img(?: align="top")? width="(\d+(?:\.\d+)?)%" src="profile\/cards\/\1-light.svg" alt="([^"]+)"><\/picture>/g
  ),
];
assert.equal(pictures.length, 13 + 3 * config.projects.length, 'Each card needs both themes and alt text');
assert.deepEqual(
  files.sort(),
  pictures.flatMap(([, id]) => [id + '-dark.svg', id + '-light.svg']).sort()
);

for (const [, id, width] of pictures) {
  const isProject = /^project-\d+$/.test(id);
  const size = id.startsWith('link-')
    ? 300
    : id.includes('-action-')
      ? 315
      : isProject || ['stats', 'languages'].includes(id)
        ? 630
        : 1280;
  assert.equal(+width, { 300: 23, 315: 24.5, 630: 49, 1280: 100 }[size]);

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
