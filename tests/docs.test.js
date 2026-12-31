// The README and the guide point at files. This keeps those pointers right.
import assert from 'node:assert/strict';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import test from 'node:test';

const root = new URL('../', import.meta.url);
const read = (name) => readFileSync(new URL(name, root), 'utf8');

test('every link and picture in the README and the guide leads somewhere', () => {
  for (const [name, base] of [['README.md', ''], ['docs/guide.md', 'docs/']]) {
    const links = [...read(name).matchAll(/\]\(([^)#\s]+)|src="([^"]+)"/g)].map((m) => m[1] ?? m[2]).filter((l) => !/^https?:/.test(l));
    assert.ok(links.length > 0, name);
    for (const link of links) assert.ok(existsSync(new URL(base + link, root)), `${name}: ${link}`);
  }
});

test('the guide has every part of the page in its table, and nothing that is gone', () => {
  const guide = read('docs/guide.md');
  const named = new Set([...guide.matchAll(/`((?:public|server|scripts)\/[\w./-]+\.\w+)`/g)].map((m) => m[1]));
  for (const file of named) assert.ok(existsSync(new URL(file, root)), `${file} is gone`);
  for (const file of readdirSync(new URL('public/js', root))) assert.ok(named.has(`public/js/${file}`) || file === 'config.js', `${file} is missing`);
});
