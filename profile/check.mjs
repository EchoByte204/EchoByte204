import assert from 'node:assert/strict';
import { readdir, readFile } from 'node:fs/promises';
import { SaxesParser } from 'saxes';

const readme = await readFile(new URL('../README.md', import.meta.url), 'utf8');
const files = await readdir(new URL('./cards/', import.meta.url));
const references = [...new Set([...readme.matchAll(/(?:src|srcset)="profile\/cards\/([^"]+)"/g)].map((match) => match[1]))];
assert.equal(references.length, 32, 'README must reference sixteen light/dark pairs.');
assert.deepEqual(references.sort(), files.filter((file) => file.endsWith('.svg')).sort());
assert.equal((readme.match(/<img [^>]+ alt="[^"]+"/g) ?? []).length, 16, 'Every image needs alt text.');
assert.equal((readme.match(/<a href="[^"]+"><picture>/g) ?? []).length, 8, 'Each project and link needs a URL.');

for (const file of references) {
  const svg = await readFile(new URL(`./cards/${file}`, import.meta.url), 'utf8');
  const parser = new SaxesParser({ xmlns: true });
  const ids = new Set();
  const usedIds = new Set();
  let root;
  parser.on('opentag', (tag) => {
    root ??= tag;
    assert(!['script', 'foreignObject', 'animate', 'set', 'a', 'image'].includes(tag.local), `${file}: unsafe image element`);
    for (const { local, value } of Object.values(tag.attributes)) {
      assert(!/^on|^href$/i.test(local), `${file}: unexpected ${local} attribute`);
      if (local === 'id') {
        assert(!ids.has(value), `${file}: duplicate ID ${value}`);
        ids.add(value);
      }
      for (const [, id] of value.matchAll(/url\(#([^)]+)\)/g)) usedIds.add(id);
    }
  });
  parser.write(svg).close();
  assert.equal(root?.uri, 'http://www.w3.org/2000/svg', file);
  assert.equal(root.local, 'svg', file);
  const expectedWidth = /^link-/.test(file) ? 294 : /^(project-\d|stats|languages)-/.test(file) ? 630 : 1280;
  assert.equal(Number(root.attributes.width.value), expectedWidth, file);
  if (file.startsWith('header-')) assert.equal(root.attributes.height.value, '420', file);
  for (const id of usedIds) assert(ids.has(id), `${file}: unresolved ID ${id}`);
  assert.match(svg, /url\(data:font\/woff2;base64,d09GMg[A-Za-z0-9+/=]+\)/, file);
  assert.doesNotMatch(svg, /url\((?!data:font\/woff2;base64,|#)/, file);
  assert.match(svg, /@media \(prefers-reduced-motion: reduce\)/, file);
}
console.log(`Validated ${references.length} SVGs and their README references.`);
