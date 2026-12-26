// One rider authority (MODEL.md 4.5). main.js solves the rider once a frame
// (m4RideSolve) and uploads it as u_surferPos; the shaders read that uniform.
// A second solve in GLSL would put the rider on the breakpoint in closed form,
// and disagree with the JS rider as soon as he can fall behind the peel.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { join, dirname } from 'node:path';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');

test('no shader source solves the rider for itself', () => {
  for (const dir of [join(ROOT, 'web-three', 'js'), join(ROOT, 'shared')]) {
    for (const name of readdirSync(dir).filter((n) => n.endsWith('.js'))) {
      assert.doesNotMatch(readFileSync(join(dir, name), 'utf8'), /\bvec4\s+surferState\s*\(/,
        `${name} defines a GLSL rider; read u_surferPos instead`);
    }
  }
});

test('main.js uploads u_surferPos from the one solve', () => {
  const main = readFileSync(join(ROOT, 'web-three', 'js', 'main.js'), 'utf8');
  const writes = main.split('\n').filter((l) => /u_surferPos\.value\.set\(/.test(l));
  assert.equal(writes.length, 1,
    `exactly one writer for u_surferPos, found ${writes.length}:\n${writes.join('\n')}`);
});
