// Front-face profile probe for the pocket scoop (#scoop=1, roadmap item
// lip-to-trough-curve). Reads the SHIPPED displaced surface back through
// __pointbreak.curlProbe (surfacePos, the text GRID_VERT compiles) along
// shore-normal transects through the breaking head, and reports, per arm:
//
//   knee   the sharpest concave turn on the front face: the change in face
//          angle between the 2 m of arc above a point and the 2 m below it,
//          the point's height as a fraction of the face height, both on the
//          displaced surface (what is drawn) and on the source heightfield
//          (y against z0, what ocean() alone makes);
//   table  face angle at fixed fractions of the face height, and the
//          horizontal distance of each from the crest;
//   folds  reversed segments of z0 -> z (a fold in the mesh) and the smallest
//          dz/dz0 along the transect.
//
// Arms are separate boots (about:blank between). Every number is a pure
// function of the sim clock at speed=0.
//
// Usage: node scripts/probe_pocket_scoop.mjs [--out=qa/pocket-scoop-2026-12-20]
//        [--arms=default,scoop,breaking,breakingscoop] [--rigs=sewers,sharks]
// BASE_URL (default http://127.0.0.1:8161), PLAYWRIGHT_DIR.
import { mkdirSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import assert from 'node:assert/strict';
let chromium;
for (const path of [process.env.PLAYWRIGHT_DIR,
  new URL('../../psychodeli-webgl-port/node_modules/playwright/index.mjs', import.meta.url).pathname,
  new URL('../node_modules/playwright/index.mjs', import.meta.url).pathname].filter(Boolean)) {
  try { ({ chromium } = await import(path)); break; } catch { /* next */ }
}
assert.ok(chromium, 'Set PLAYWRIGHT_DIR to the Playwright index.mjs');
const flags = Object.fromEntries(process.argv.slice(2).filter((a) => a.startsWith('--')).map((a) => {
  const body = a.replace(/^--/, ''), i = body.indexOf('=');
  return i < 0 ? [body, '1'] : [body.slice(0, i), body.slice(i + 1)];
}));
const OUT = resolve(flags.out || 'qa/pocket-scoop-2026-12-20');
const BASE_URL = process.env.BASE_URL || 'http://127.0.0.1:8161';
mkdirSync(OUT, { recursive: true });

const PIN = 'surfer=0&hud=0&controls=0&speed=0';
const ARMS = { default: '', scoop: '&scoop=1', breaking: '&breaking=1', breakingscoop: '&breaking=1&scoop=1' };
// Stations through the head at clocks where the pocket bell is on the line
// (found by scanning pocket along the stage at each clock).
const RIGS = {
  sewers: { hash: `preset=sewers&month=card&${PIN}`, cuts: [[42, 16], [45, -72], [48, -48], [48, -56]] },
  sharks: { hash: `preset=sharks&month=card&${PIN}`, cuts: [[40, 24], [44, 48], [48, 64]] },
};
const rigNames = (flags.rigs || Object.keys(RIGS).join(',')).split(',');
const armNames = (flags.arms || Object.keys(ARMS).join(',')).split(',');
const FRACS = [0.9, 0.75, 0.6, 0.5, 0.4, 0.3, 0.25, 0.2, 0.1, 0.05, 0.02];

function analyse(rows) {
  const n = rows.length;
  const wet = rows.map((r, i) => (r.land < 0.5 ? i : -1)).filter((i) => i >= 0);
  const ic = wet.reduce((a, i) => (rows[i].y > rows[a].y ? i : a), wet[0]);
  // shoreward (+z) trough: the front face. Stop once the surface has risen
  // 30% of the face back up (the next crest) past a short minimum run.
  let it = ic;
  for (let i = ic + 1; i < n && rows[i].land < 0.5; i++) {
    if (rows[i].y < rows[it].y) it = i;
    if (rows[i].y > rows[it].y + 0.3 * (rows[ic].y - rows[it].y) && i - ic > 20) break;
  }
  const H = rows[ic].y - rows[it].y;
  const idx = []; for (let i = ic; i <= it; i++) idx.push(i);
  const knee = (key, W) => {
    const s = [0];
    for (let j = 1; j < idx.length; j++) {
      const a = rows[idx[j - 1]], b = rows[idx[j]];
      s.push(s[j - 1] + Math.hypot(b[key] - a[key], b.y - a.y));
    }
    let best = { turn: 0 };
    for (let a = 0; a < idx.length; a++) {
      let lo = a; while (lo > 0 && s[a] - s[lo] < W) lo--;
      let hi = a; while (hi < idx.length - 1 && s[hi] - s[a] < W) hi++;
      if (s[a] - s[lo] < W || s[hi] - s[a] < W) continue;
      const A = rows[idx[lo]], B = rows[idx[a]], C = rows[idx[hi]];
      const up = Math.atan2(-(B.y - A.y), B[key] - A[key]) * 180 / Math.PI;
      const dn = Math.atan2(-(C.y - B.y), C[key] - B[key]) * 180 / Math.PI;
      if (up - dn > best.turn) best = { turn: +(up - dn).toFixed(1), above: +up.toFixed(1), below: +dn.toFixed(1),
                                        atFrac: +((B.y - rows[it].y) / H).toFixed(2) };
    }
    return best;
  };
  const table = FRACS.map((f) => {
    const target = rows[it].y + f * H;
    const j = idx.find((k) => rows[k].y <= target) ?? it;
    const a = Math.max(j - 3, ic), b = Math.min(j + 3, it);
    const ang = (key) => +(Math.atan2(-(rows[b].y - rows[a].y), rows[b][key] - rows[a][key]) * 180 / Math.PI).toFixed(1);
    return { frac: f, dzFromCrest: +(rows[j].z - rows[ic].z).toFixed(1), angle: ang('z'), angleSource: ang('z0'), foam: +rows[j].foam.toFixed(2) };
  });
  let reversed = 0, minJ = Infinity;
  for (let i = 0; i < n - 1; i++) {
    if (rows[i].land >= 0.5 || rows[i + 1].land >= 0.5) continue;
    const J = (rows[i + 1].z - rows[i].z) / (rows[i + 1].z0 - rows[i].z0);
    if (J <= 0) reversed++;
    minJ = Math.min(minJ, J);
  }
  return { crestZ0: +rows[ic].z0.toFixed(1), crestY: +rows[ic].y.toFixed(2), faceH: +H.toFixed(2),
           crestToTroughM: +(rows[it].z - rows[ic].z).toFixed(1),
           knee: knee('z', 2), kneeSource: knee('z0', 2), knee1m: knee('z', 1), table,
           folds: { reversed, minJ: +minJ.toFixed(2) } };
}

const browser = await chromium.launch({ args: ['--use-angle=metal'] });
const errors = [];
const result = { baseUrl: BASE_URL, units: 'metres, degrees; y is physical height (#vis=1)', rigs: {} };
for (const rigName of rigNames) {
  const rig = RIGS[rigName];
  result.rigs[rigName] = { hash: rig.hash, arms: {} };
  for (const armName of armNames) {
    const ctx = await browser.newContext({ viewport: { width: 640, height: 400 } });
    const page = await ctx.newPage();
    page.on('pageerror', (e) => errors.push(String(e)));
    await page.goto('about:blank');
    await page.goto(`${BASE_URL}/web-three/#${rig.hash}${ARMS[armName]}`);
    await page.waitForFunction(() => !!window.__pointbreak?.uniforms?.u_time, null, { timeout: 60000 });
    await page.waitForTimeout(2500);
    const cuts = [];
    for (const [sim, x] of rig.cuts) {
      const r = await page.evaluate(async ({ sim, x }) => {
        const p = window.__pointbreak; p.setSim(sim);
        for (let i = 0; i < 2; i++) await new Promise((res) => requestAnimationFrame(res));
        const bl = p.curlProbe(x, 0, 1, 2)[0].bLine;
        const tr = p.curlProbe(x, bl - 70, bl + 50, 1201);
        return { bl, scoop: p.uniforms.u_scoop.value, scoopBuild: !!p.scoopBuild, breakingBuild: !!p.breakingBuild,
                 renderer: (() => { const gl = document.createElement('canvas').getContext('webgl2');
                   const e = gl.getExtension('WEBGL_debug_renderer_info'); return gl.getParameter(e.UNMASKED_RENDERER_WEBGL); })(),
                 rows: tr.map((s) => ({ z0: s.z0, y: s.y, z: s.z, land: s.land, foam: s.foam })) };
      }, { sim, x });
      cuts.push({ sim, x, breakLine: +r.bl.toFixed(1), scoop: r.scoop, scoopBuild: r.scoopBuild,
                  breakingBuild: r.breakingBuild, renderer: r.renderer, ...analyse(r.rows) });
      const c = cuts[cuts.length - 1];
      console.log(`${rigName} ${armName} sim ${sim} x ${x}: knee ${c.knee.turn} deg (${c.knee.above} -> ${c.knee.below}) at ${c.knee.atFrac} H; `
        + `source ${c.kneeSource.turn}; folds ${c.folds.reversed}, min J ${c.folds.minJ}`);
    }
    result.rigs[rigName].arms[armName] = cuts;
    await ctx.close();
  }
}
await browser.close();
result.errors = errors;
writeFileSync(join(OUT, 'probe.json'), JSON.stringify(result, null, 1));
console.log(`wrote ${join(OUT, 'probe.json')}; page errors: ${errors.length}`);
