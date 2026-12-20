// Matched capture rig for the pocket scoop (#scoop=1, roadmap item
// lip-to-trough-curve). Short frame SEQUENCES, never one frame: this model
// cannot be graded from a still (the head, the body and the foam all live on
// clocks). Every arm is its own boot (about:blank between), the camera is a
// fixed stage-space pose set through __pointbreak.setView, and every frame is
// a pure function of the sim clock at speed=0; the pose and the clock are
// recorded per frame so arm-to-arm drift would show (MEASUREMENT_LESSONS 11).
//
// Rigs (stage coordinates, metres):
//   sewers   larger day: Sewers card month (H0 2.2 m, T 15 s, xi 1.15), a low
//            eye down the line from the head as it crosses x ~ 16
//   sharks   small spilling day: Sharks card month (H0 1.0 m, T 13 s,
//            xi 0.45), the same kind of pose on the head near x ~ 48
// Arms: default (today), scoop (#scoop=1), breaking (#breaking=1, the opt-in
//   attached-body bundle), breakingscoop (#breaking=1&scoop=1).
//
// --parity compares the branch's default boot against MAIN_URL (a server on
// the pristine tree) at two frames per rig, PNG decoded and diffed pixel for
// pixel, and writes
// parity.json: the evidence that flag off is today's picture.
//
// Usage: node scripts/capture_pocket_scoop.mjs [--out=qa/pocket-scoop-2026-12-20]
//        [--rigs=sewers,sharks] [--arms=default,scoop,breaking,breakingscoop]
//        [--q=60] [--parity [--parityarm=default|breaking]] [--preview]
// BASE_URL (default http://127.0.0.1:8161), MAIN_URL (parity), PLAYWRIGHT_DIR.
import { mkdirSync, writeFileSync, readFileSync, statSync } from 'node:fs';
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
const MAIN_URL = process.env.MAIN_URL || '';
const Q = Number(flags.q ?? 60);
mkdirSync(OUT, { recursive: true });

const PIN = 'surfer=0&hud=0&controls=0&speed=0&q=high';
const ARMS = { default: '', scoop: '&scoop=1', breaking: '&breaking=1', breakingscoop: '&breaking=1&scoop=1' };
const VIEW = { width: 880, height: 495 };
const RIGS = {
  sewers: { hash: `preset=sewers&month=card&${PIN}`, setView: [[-6, 2.0, -166], [16, 1.0, -173]],
            sims: [41.7, 41.85, 42.0, 42.15, 42.3, 42.45] },
  sharks: { hash: `preset=sharks&month=card&${PIN}`, setView: [[34, 2.4, -59], [48, 0.7, -66]],
            sims: [43.7, 43.85, 44.0, 44.15, 44.3, 44.45] },
};
const rigNames = (flags.rigs || Object.keys(RIGS).join(',')).split(',');
const armNames = (flags.arms || Object.keys(ARMS).join(',')).split(',');

const browser = await chromium.launch({ args: ['--use-angle=metal'] });
const errors = [];
async function boot(ctx, url, rig) {
  const page = await ctx.newPage();
  page.on('pageerror', (e) => errors.push(String(e)));
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
  await page.goto('about:blank');
  await page.goto(url);
  await page.waitForFunction(() => !!window.__pointbreak?.uniforms?.u_time, null, { timeout: 60000 });
  await page.waitForTimeout(2600);
  await page.evaluate((v) => { const p = window.__pointbreak; p.controls.dispatchEvent({ type: 'start' }); p.setView(...v); }, rig.setView);
  return page;
}
async function frameAt(page, sim, settle = 3) {
  return page.evaluate(async ({ sim, settle }) => {
    const p = window.__pointbreak;
    p.setSim(sim);
    for (let i = 0; i < settle; i++) await new Promise((r) => requestAnimationFrame(r));
    if (Math.abs(p.uniforms.u_time.value - sim) > 1e-5) throw new Error('clock mismatch');
    return { sim: p.sim(), camera: p.camera.position.toArray().map((v) => +v.toFixed(3)),
             target: p.controls.target.toArray().map((v) => +v.toFixed(3)),
             scoop: p.uniforms.u_scoop?.value ?? null, scoopBuild: !!p.scoopBuild, breakingBuild: !!p.breakingBuild,
             state: { H0: p.state.H0, T: p.state.T, xi: p.state.xi, tide: p.state.tide } };
  }, { sim, settle });
}

if (!flags.parity) {
  let manifest = { baseUrl: BASE_URL, jpegQuality: Q, view: VIEW, frames: [] };
  try {
    const prev = JSON.parse(readFileSync(join(OUT, 'manifest.json'), 'utf8'));
    manifest.frames = (prev.frames || []).filter((f) => !rigNames.includes(f.rig));
  } catch { /* first run */ }
  for (const rigName of rigNames) {
    const rig = RIGS[rigName];
    const sims = flags.preview ? [rig.sims[Math.floor(rig.sims.length / 2)]] : rig.sims;
    for (const armName of armNames) {
      const ctx = await browser.newContext({ viewport: VIEW, deviceScaleFactor: 1 });
      const page = await boot(ctx, `${BASE_URL}/web-three/#${rig.hash}${ARMS[armName]}`, rig);
      for (const sim of sims) {
        const probe = await frameAt(page, sim);
        const f = `${rigName}_${armName}_${String(sim).replace('.', 'p')}.jpg`;
        await page.screenshot({ path: join(OUT, f), type: 'jpeg', quality: Q });
        const rec = { rig: rigName, arm: armName, file: f, bytes: statSync(join(OUT, f)).size, ...probe };
        manifest.frames.push(rec);
        console.log(`captured ${f}  cam ${probe.camera}  scoop ${probe.scoop}  ${(rec.bytes / 1024).toFixed(0)} KB`);
      }
      await ctx.close();
    }
  }
  manifest.totalBytes = manifest.frames.reduce((s, f) => s + f.bytes, 0);
  manifest.errors = errors;
  if (!flags.preview) writeFileSync(join(OUT, 'manifest.json'), JSON.stringify(manifest, null, 1));
  console.log(`frames: ${manifest.frames.length}, ${(manifest.totalBytes / 1e6).toFixed(2)} MB, page errors ${errors.length}`);
}

// ---- default parity against the pristine tree: lossless PNG, pixel for pixel ----
if (flags.parity) {
  assert.ok(MAIN_URL, 'set MAIN_URL to a server on the pristine tree');
  const parityArm = flags.parityarm || 'default';
  assert.ok(parityArm === 'default' || parityArm === 'breaking', 'parity compares flag-off arms only');
  let parity = { baseUrl: BASE_URL, mainUrl: MAIN_URL, cases: [] };
  try { parity.cases = JSON.parse(readFileSync(join(OUT, 'parity.json'), 'utf8')).cases.filter((c) => c.arm !== parityArm); } catch { /* first run */ }
  for (const rigName of rigNames) {
    const rig = RIGS[rigName];
    for (const sim of [rig.sims[0], rig.sims[3]]) {
      const shots = {};
      for (const [label, url] of [['branch', BASE_URL], ['main', MAIN_URL]]) {
        const ctx = await browser.newContext({ viewport: VIEW, deviceScaleFactor: 1 });
        const page = await boot(ctx, `${url}/web-three/#${rig.hash}${ARMS[parityArm]}`, rig);
        await frameAt(page, sim);
        // Lossless PNG of the page; decoded and diffed below.
        const png = await page.screenshot({ type: 'png' });
        shots[label] = { png, scoopBuild: await page.evaluate(() => !!window.__pointbreak.scoopBuild) };
        await ctx.close();
      }
      const ctxD = await browser.newContext();
      const pageD = await ctxD.newPage();
      const diff = await pageD.evaluate(async ([pa, pb]) => {
        const load = (b64) => new Promise((res, rej) => { const im = new Image(); im.onload = () => res(im); im.onerror = rej; im.src = 'data:image/png;base64,' + b64; });
        const [ia, ib] = await Promise.all([load(pa), load(pb)]);
        const px = (im) => { const c = document.createElement('canvas'); c.width = im.width; c.height = im.height;
          const g = c.getContext('2d'); g.drawImage(im, 0, 0); return g.getImageData(0, 0, im.width, im.height).data; };
        const a = px(ia), b = px(ib);
        let differing = 0, maxDelta = 0;
        for (let i = 0; i < a.length; i += 4) {
          const dd = Math.max(Math.abs(a[i] - b[i]), Math.abs(a[i + 1] - b[i + 1]), Math.abs(a[i + 2] - b[i + 2]));
          if (dd) differing++;
          if (dd > maxDelta) maxDelta = dd;
        }
        return { w: ia.width, h: ia.height, differing, maxDelta };
      }, [shots.branch.png.toString('base64'), shots.main.png.toString('base64')]);
      await ctxD.close();
      const rec = { rig: rigName, arm: parityArm, sim, size: [diff.w, diff.h], pngBytesEqual: shots.branch.png.equals(shots.main.png),
                    differingPixels: diff.differing, maxChannelDelta: diff.maxDelta, branchScoopBuild: shots.branch.scoopBuild };
      parity.cases.push(rec);
      console.log(`parity ${rigName} ${sim}: ${rec.differingPixels} differing px, max delta ${rec.maxChannelDelta}, png bytes equal ${rec.pngBytesEqual}`);
    }
  }
  parity.errors = errors;
  writeFileSync(join(OUT, 'parity.json'), JSON.stringify(parity, null, 1));
}
await browser.close();
