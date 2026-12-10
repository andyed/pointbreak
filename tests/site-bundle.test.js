import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';

// The deployed app is the bundle scripts/build_site.py assembles, not the
// repo. A module the app imports from data/ or shared/ that the bundle does
// not copy is a 404 on the live page and a blank screen, and nothing local
// shows it. (2026-12-10: the tide constituents and the wind table were added
// to the app and not to the bundle; caught before the first deploy.)
test('every data and shared module the app imports is in the site bundle', () => {
  const build = readFileSync(new URL('../scripts/build_site.py', import.meta.url), 'utf8');
  const shipped = new Set([...build.matchAll(/\('([^']+)',\s*'sim\//g)].map((m) => m[1]));
  const roots = { 'web-three/js': '../web-three/js/', shared: '../shared/' };
  const missing = [];
  for (const [dir, rel] of Object.entries(roots)) {
    for (const f of readdirSync(new URL(rel, import.meta.url))) {
      if (!f.endsWith('.js')) continue;
      const src = readFileSync(new URL(rel + f, import.meta.url), 'utf8');
      for (const m of src.matchAll(/from\s+'((?:\.\.\/)+(?:data|shared)\/[^']+)'/g)) {
        // Resolve the specifier against the importing file's directory.
        const parts = dir.split('/');
        for (const seg of m[1].split('/')) {
          if (seg === '..') parts.pop(); else parts.push(seg);
        }
        const path = parts.join('/');
        if (!shipped.has(path)) missing.push(`${dir}/${f} imports ${path}`);
      }
    }
  }
  assert.deepEqual(missing, []);
});
