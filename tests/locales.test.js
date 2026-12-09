import test from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { langConfig } from '../src/newtab/locales/index.js';

const walk = (path) =>
  readdirSync(path, { withFileTypes: true }).flatMap((entry) =>
    entry.isDirectory() ? walk(path + '/' + entry.name) : [path + '/' + entry.name]
  );
test('all languages expose identical keys and every static UI label resolves', () => {
  const keys = Object.keys(langConfig.en).sort();
  for (const lang of ['zh', 'ja']) assert.deepEqual(Object.keys(langConfig[lang]).sort(), keys);
  for (const file of walk('src/newtab').filter((path) => /\.(vue|js)$/.test(path))) {
    if (file.includes('/locales/')) continue;
    const source = readFileSync(file, 'utf8');
    for (const match of source.matchAll(/(?:\$t|\bt)\(\s*['"]([^'"]+)['"]\s*\)/g)) {
      assert.ok(keys.includes(match[1]), file + ': missing locale ' + match[1]);
    }
  }
});
