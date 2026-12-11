// The essay's inlined figures must match the files the generators wrote, and
// every figure must call each break by the one name the prose uses.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

import { splice, blocks } from '../docs/figures/inline_figures.mjs';

const essay = readFileSync(new URL('../docs/figures/index.html', import.meta.url), 'utf8');

test('the inlined figures are current with the generated files', () => {
  assert.ok(splice(essay) === essay,
    'index.html is behind the figure files: run node docs/figures/inline_figures.mjs');
});

test('figures use one name per break, the name the prose uses', () => {
  // The data files' OpenStreetMap names, which readers should never meet.
  const dataNames = [/Sewer Peak/, /Shark(?:'|&#39;|&#8217;|’)s Cove/, /Private(?:'|&#39;|&#8217;|’)s\b/, />38th</];
  for (const [name, body] of Object.entries(blocks())) {
    const visible = body.replace(/<!--[\s\S]*?-->/g, ' ').replace(/<(style|title|desc)>[\s\S]*?<\/\1>/g, ' ');
    for (const pat of dataNames) assert.ok(!pat.test(visible), `${name} shows the data name ${pat}`);
  }
});

test('the phone forms exist for the map and the strips', () => {
  const b = blocks();
  assert.match(b['fig-topology'], /class="fig-frame fig-phone"/);
  assert.match(b['fig-topology'], /class="brk-key fig-phone"/);
  assert.match(b['fig-ladder'], /<table class="brk-table">/);
  assert.equal((b['fig-week'].match(/<li>/g) || []).length, 7);
});
