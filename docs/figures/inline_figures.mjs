// Splice the generated figures into the essay.
//
// The generators (gen_topology.py, gen_ladder.py, gen_week.py) write standalone
// files beside this script. The essay inlines them so their text is selectable
// and they load without extra requests. Each figure sits between a pair of
// GEN comments in index.html; this script rewrites what is between them.
//
//   python3 docs/figures/gen_topology.py && python3 docs/figures/gen_ladder.py \
//     && python3 docs/figures/gen_week.py && node docs/figures/inline_figures.mjs
//
// tests/essay-figures.test.js fails when index.html is behind the files here.
import { readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const here = (name) => new URL(name, import.meta.url);
const read = (name) => readFileSync(here(name), 'utf8');

// Inlined SVGs share one document, so each one's classes and ids get a prefix.
export function namespace(svg, prefix) {
  let out = svg.replace(/<\?xml[^>]*\?>/, '').trim();
  const style = (out.match(/<style>([\s\S]*?)<\/style>/) || [, ''])[1];
  const classes = [...new Set([...style.matchAll(/\.([A-Za-z][\w-]*)/g)].map((m) => m[1]))];
  const ids = [...new Set([...out.matchAll(/\bid="([^"]+)"/g)].map((m) => m[1]))];
  const cls = new RegExp(`\\.(${classes.join('|')})(?![\\w-])`, 'g');
  if (classes.length) {
    out = out.replace(/<style>[\s\S]*?<\/style>/, (s) => s.replace(cls, `.${prefix}$1`));
    out = out.replace(/\bclass="([^"]*)"/g, (_, list) =>
      `class="${list.split(/\s+/).filter(Boolean).map((c) => (classes.includes(c) ? prefix + c : c)).join(' ')}"`);
  }
  for (const id of ids) {
    out = out.split(`id="${id}"`).join(`id="${prefix}${id}"`)
      .split(`url(#${id})`).join(`url(#${prefix}${id})`)
      .split(`href="#${id}"`).join(`href="#${prefix}${id}"`);
  }
  return out;
}

// The seven names beside their numbers, for the phone map.
function key() {
  const src = read('figure_names.py');
  const names = [...src.matchAll(/^\s*\("[^"]+",\s*"[^"]+",\s*"([^"]+)"\),/gm)].map((m) => m[1]);
  return `<ol class="brk-key fig-phone">${names.map((n, i) =>
    `<li><span class="brk-n">${i + 1}</span> ${n.replace("'", '&rsquo;')}</li>`).join('')}<li><span class="brk-corner">&#9670;</span> the corner</li></ol>`;
}

export function blocks() {
  return {
    'fig-topology':
      `<div class="fig-frame fig-desktop">\n${namespace(read('fig-topology.svg'), 'topo-')}\n</div>\n` +
      `<div class="fig-frame fig-phone">\n${namespace(read('fig-topology-phone.svg'), 'topop-')}\n</div>\n${key()}`,
    'fig-ladder':
      `<div class="fig-frame fig-desktop">\n${namespace(read('fig-ladder.svg'), 'ladder-')}\n</div>\n` +
      `<div class="fig-phone">\n${read('fig-ladder-phone.html')}</div>`,
    'fig-week': `<div class="fig-frame fig-wide">\n${read('fig-week-cards.html')}</div>`,
  };
}

export function splice(html) {
  let out = html;
  for (const [name, body] of Object.entries(blocks())) {
    const open = `<!-- GEN:${name} BEGIN: written by docs/figures/inline_figures.mjs, do not edit -->`;
    const close = `<!-- GEN:${name} END -->`;
    const a = out.indexOf(open), b = out.indexOf(close);
    if (a < 0 || b < a) throw new Error(`index.html has no GEN:${name} block`);
    out = `${out.slice(0, a + open.length)}\n${body}\n${out.slice(b)}`;
  }
  return out;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const before = read('index.html');
  const after = splice(before);
  if (after !== before) writeFileSync(here('index.html'), after);
  console.log(after === before ? 'index.html already current' : 'index.html updated');
}
