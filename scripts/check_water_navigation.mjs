// Serve the repo root on BASE_URL, then run with PLAYWRIGHT_DIR pointing to
// playwright/index.mjs. Real hash history and a dragged orbit need a browser.
import assert from 'node:assert/strict';
const { chromium } = await import(process.env.PLAYWRIGHT_DIR || 'playwright');
const browser = await chromium.launch({ args: ['--use-angle=metal'] });
try {
  const page = await browser.newPage({ viewport: { width: 840, height: 480 } });
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  page.on('console', m => { if (m.type() === 'error') errors.push(m.text()); });
  const base = process.env.BASE_URL || 'http://127.0.0.1:8145';
  await page.goto(base + '/web-three/#preset=secondpeak&cam=free&q=low&speed=0&sim=42&waterDetail=natural');
  await page.waitForFunction(() => window.__pointbreak?.waterDetail().requested.crest === 50);
  const snapshot = () => page.evaluate(() => {
    const pb = window.__pointbreak;
    return { eye: pb.camera.position.toArray(), aim: pb.controls.target.toArray(),
      clock: pb.sim(), height: pb.state.H0, requested: pb.waterDetail().requested };
  });
  const start = await snapshot();
  await page.mouse.move(465, 234);
  await page.mouse.down();
  await page.mouse.move(585, 244, { steps: 12 });
  await page.mouse.up();
  await page.waitForFunction(() => location.hash.includes('month=card'));
  // Let any damped motion settle before comparing poses.
  await page.evaluate(async () => {
    for (let i = 0; i < 240; i++) await new Promise(requestAnimationFrame);
  });
  const moved = await snapshot();
  assert.notDeepEqual(moved.eye, start.eye);
  async function check(profile, crest) {
    await page.waitForFunction(([id, expected]) =>
      new URLSearchParams(location.hash.slice(1)).get('waterDetail') === id &&
      window.__pointbreak.waterDetail().requested.crest === expected,
      [profile, crest], { timeout: 5000 });
    await page.evaluate(() => new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r))));
    const shot = await snapshot();
    for (const key of ['eye', 'aim']) {
      assert.ok(shot[key].every((v, i) => Math.abs(v - moved[key][i]) < .001), key);
    }
    assert.equal(shot.clock, 42);
    assert.equal(shot.height, moved.height);
  }
  await page.evaluate(() => { location.hash = location.hash.replace('natural', 'big-day'); });
  await check('big-day', 85);
  await page.evaluate(() => history.back());
  await check('natural', 50);
  await page.evaluate(() => history.forward());
  await check('big-day', 85);
  await page.evaluate(() => { location.hash += '&waterCrest=0'; });
  await check('big-day', 0);
  assert.deepEqual(errors, []);
  console.log('Water edit, Back, Forward and explicit zero preserve the orbit and clock.');
} finally {
  await browser.close();
}
