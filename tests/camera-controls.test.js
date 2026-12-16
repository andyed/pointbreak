import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { registerHooks } from 'node:module';

registerHooks({
  resolve(specifier, context, nextResolve) {
    if (specifier === 'three') {
      return {
        url: new URL('../web-three/vendor/three.module.js', import.meta.url).href,
        shortCircuit: true,
      };
    }
    return nextResolve(specifier, context);
  },
});

const THREE = await import('three');
const {
  FLY_DAMP_RATE, FLY_MIN_SPEED, FLY_MAX_SPEED,
  FOLLOW_ZOOM_MIN, FOLLOW_ZOOM_MAX,
  ORBIT_MIN_DISTANCE, ORBIT_MAX_DISTANCE,
  ORBIT_MAX_POLAR_ABOVE, ORBIT_MAX_POLAR_COVER, ORBIT_MAX_POLAR_UNDER,
  quinticSmootherstep, flyBaseSpeed, classifyFlyKey, shouldYieldToSurferTrim,
  computeFlyAxes, stepFlyVelocity, clearOrbitMomentum, applySphericalOrbitOffset,
  stepZoomMultiplier, intersectWaterOrBed, resolveMaxPolarAngle,
} = await import('../web-three/js/camera-controls.js');

const orbitSrc = readFileSync(new URL('../web-three/vendor/OrbitControls.js', import.meta.url), 'utf8');
const mainSrc = readFileSync(new URL('../web-three/js/main.js', import.meta.url), 'utf8');
const controlsDoc = readFileSync(new URL('../docs/CONTROLS.md', import.meta.url), 'utf8');

test('quinticSmootherstep is C2 smooth, bounded in [0, 1], and safe on bad inputs', () => {
  assert.equal(quinticSmootherstep(-1), 0);
  assert.equal(quinticSmootherstep(0), 0);
  assert.equal(quinticSmootherstep(0.5), 0.5);
  assert.equal(quinticSmootherstep(1), 1);
  assert.equal(quinticSmootherstep(2), 1);
  assert.equal(quinticSmootherstep(NaN), 1);
  let prev = 0;
  for (let i = 1; i <= 20; i++) {
    const val = quinticSmootherstep(i / 20);
    assert.ok(val >= prev, `non-monotonic at step ${i}: ${val} < ${prev}`);
    prev = val;
  }
  // Endpoint slope is ~0 (quintic ease-in/ease-out)
  assert.ok(quinticSmootherstep(0.01) < 1e-4);
  assert.ok(1 - quinticSmootherstep(0.99) < 1e-4);
});

test('flyBaseSpeed scales with distance and clamps to [18, 120] m/s', () => {
  assert.equal(flyBaseSpeed(0), FLY_MIN_SPEED);
  assert.equal(flyBaseSpeed(-50), FLY_MIN_SPEED);
  assert.equal(flyBaseSpeed(NaN), FLY_MIN_SPEED);
  assert.equal(flyBaseSpeed(20), 18);
  assert.equal(flyBaseSpeed(100), 45);
  assert.equal(flyBaseSpeed(300), 120);
  assert.equal(flyBaseSpeed(1000), FLY_MAX_SPEED);
});

test('classifyFlyKey and computeFlyAxes map WASD, Arrows, E, Q, Z accurately', () => {
  assert.equal(classifyFlyKey('w'), 'fwd');
  assert.equal(classifyFlyKey('W'), 'fwd');
  assert.equal(classifyFlyKey('ArrowUp'), 'fwd');
  assert.equal(classifyFlyKey('s'), 'back');
  assert.equal(classifyFlyKey('ArrowDown'), 'back');
  assert.equal(classifyFlyKey('a'), 'left');
  assert.equal(classifyFlyKey('ArrowLeft'), 'left');
  assert.equal(classifyFlyKey('d'), 'right');
  assert.equal(classifyFlyKey('ArrowRight'), 'right');
  assert.equal(classifyFlyKey('e'), 'up');
  assert.equal(classifyFlyKey('q'), 'down');
  assert.equal(classifyFlyKey('Z'), 'down');
  assert.equal(classifyFlyKey('x'), null);
  assert.equal(classifyFlyKey('v'), null);

  const held = new Set(['fwd', 'right', 'up']);
  assert.deepEqual(computeFlyAxes(held), { f: 1, r: 1, lift: 1, active: true });
  assert.deepEqual(computeFlyAxes(new Set()), { f: 0, r: 0, lift: 0, active: false });
});

test('surfer trim only claims W/S/Arrows when surfer is active in Follow or POV with #board > 0', () => {
  assert.equal(shouldYieldToSurferTrim({ boardMps: 0, surferOn: true, camName: 'Follow' }), false);
  assert.equal(shouldYieldToSurferTrim({ boardMps: 8, surferOn: false, camName: 'Follow' }), false);
  assert.equal(shouldYieldToSurferTrim({ boardMps: 8, surferOn: true, camName: 'Free' }), false);
  assert.equal(shouldYieldToSurferTrim({ boardMps: 8, surferOn: true, camName: 'Cliff' }), false);
  assert.equal(shouldYieldToSurferTrim({ boardMps: 8, surferOn: true, camName: 'Drone' }), false);
  assert.equal(shouldYieldToSurferTrim({ boardMps: 8, surferOn: true, camName: 'Follow' }), true);
  assert.equal(shouldYieldToSurferTrim({ boardMps: 8, surferOn: true, camName: 'POV' }), true);
  assert.equal(shouldYieldToSurferTrim({ boardMps: 8, surferOn: true, camName: 'Tour', tourLegName: 'Drone' }), false);
  assert.equal(shouldYieldToSurferTrim({ boardMps: 8, surferOn: true, camName: 'Tour', tourLegName: 'Follow' }), true);
});

test('stepFlyVelocity is rate-independent and decays cleanly to zero', () => {
  const vOne = { x: 0, y: 0, z: 0 };
  const vTwo = { x: 0, y: 0, z: 0 };
  const target = { x: 30, y: -12, z: 18 };
  stepFlyVelocity(vOne, target, 0.032, FLY_DAMP_RATE);
  stepFlyVelocity(vTwo, target, 0.016, FLY_DAMP_RATE);
  stepFlyVelocity(vTwo, target, 0.016, FLY_DAMP_RATE);
  assert.ok(Math.abs(vOne.x - vTwo.x) < 1e-12);
  assert.ok(Math.abs(vOne.y - vTwo.y) < 1e-12);
  assert.ok(Math.abs(vOne.z - vTwo.z) < 1e-12);

  // Release: decays to exact zero
  const zero = { x: 0, y: 0, z: 0 };
  for (let i = 0; i < 120; i++) stepFlyVelocity(vOne, zero, 1 / 60, FLY_DAMP_RATE);
  assert.deepEqual(vOne, { x: 0, y: 0, z: 0 });
});

test('clearOrbitMomentum flushes damping deltas without shifting the new target/position', () => {
  let deltaTheta = 0.25;
  let panDelta = new THREE.Vector3(12, 0, -8);
  const cam = { position: new THREE.Vector3(10, 20, 30) };
  const mockControls = {
    object: cam,
    target: new THREE.Vector3(1, 2, 3),
    enableDamping: true,
    update() {
      if (this.enableDamping) {
        this.target.addScaledVector(panDelta, 0.1);
        this.object.position.x += deltaTheta * 5;
        deltaTheta *= 0.9;
        panDelta.multiplyScalar(0.9);
      } else {
        this.target.add(panDelta);
        this.object.position.x += deltaTheta * 5;
        deltaTheta = 0;
        panDelta.set(0, 0, 0);
      }
    },
  };
  clearOrbitMomentum(mockControls);
  assert.equal(mockControls.enableDamping, true);
  assert.deepEqual(cam.position.toArray(), [10, 20, 30]);
  assert.deepEqual(mockControls.target.toArray(), [1, 2, 3]);
  // Subsequent damped update produces zero drift
  mockControls.update();
  assert.deepEqual(cam.position.toArray(), [10, 20, 30]);
  assert.deepEqual(mockControls.target.toArray(), [1, 2, 3]);
});

test('applySphericalOrbitOffset orbits around target at fixed radius and clamps pitch', () => {
  const target = new THREE.Vector3(20, 2, -40);
  const pos = new THREE.Vector3(20, 20, 60);
  const r0 = pos.distanceTo(target);
  applySphericalOrbitOffset(pos, target, Math.PI / 2, 0.2);
  const r1 = pos.distanceTo(target);
  assert.ok(Math.abs(r1 - r0) < 1e-6, `radius changed ${r0} -> ${r1}`);
  // Extreme downward offset clamps safely without flipping below horizon
  applySphericalOrbitOffset(pos, target, 0, -10);
  assert.ok(pos.y > target.y - r0 * 0.2);
});

test('stepZoomMultiplier bounds [0.45, 2.8], clamps single-event spikes, and softens ctrlKey pinch zoom', () => {
  const normal = stepZoomMultiplier(1, -20, { ctrlKey: false });
  const pinch = stepZoomMultiplier(1, -20, { ctrlKey: true });
  assert.ok(normal > 1 && pinch > normal && pinch < 1.25);
  // Single large spike is capped rather than jumping directly to max
  const spike = stepZoomMultiplier(1, -99999);
  assert.ok(spike > 1.3 && spike < 1.5);
  let zMax = 1;
  let zMin = 1;
  for (let i = 0; i < 20; i++) {
    zMax = stepZoomMultiplier(zMax, -99999);
    zMin = stepZoomMultiplier(zMin, 99999);
  }
  assert.equal(zMax, FOLLOW_ZOOM_MAX);
  assert.equal(zMin, FOLLOW_ZOOM_MIN);
});

test('resolveMaxPolarAngle keeps above-water guard and relaxes in Cover, Dive, and underwater', () => {
  assert.equal(resolveMaxPolarAngle({ camName: 'Free', camUnder: false }), ORBIT_MAX_POLAR_ABOVE);
  assert.equal(resolveMaxPolarAngle({ camName: 'Cover', camUnder: false }), ORBIT_MAX_POLAR_COVER);
  assert.equal(resolveMaxPolarAngle({ camName: 'Dive', camUnder: false }), ORBIT_MAX_POLAR_UNDER);
  assert.equal(resolveMaxPolarAngle({ camName: 'Free', camUnder: true }), ORBIT_MAX_POLAR_UNDER);
});

test('intersectWaterOrBed converts worldZ to stageZ using zSign for both mirror=1 and mirror=0', () => {
  const origin = new THREE.Vector3(0, 60, 100);
  const targetWorld = new THREE.Vector3(40, 0, -50);
  const dir = targetWorld.clone().sub(origin).normalize();

  const waterHit = intersectWaterOrBed(origin, dir, { zSign: -1 });
  assert.ok(waterHit);
  assert.ok(Math.abs(waterHit.x - 40) < 0.5);
  assert.ok(Math.abs(waterHit.y) < 1e-6);
  assert.ok(Math.abs(waterHit.z - (-50)) < 0.5);

  // Elevated coastal cliff at stage z > 30 should intercept before y=0 under mirror=1 (world z < -30)
  // and mirror=0 (world z > 30)
  const cliffGround = (sx, sz) => (sz > 30 ? 12 : -5);
  const mirrorHit = intersectWaterOrBed(new THREE.Vector3(0, 40, 20), new THREE.Vector3(0, -40, -70).normalize(), {
    zSign: -1,
    groundAtStageY: cliffGround,
  });
  assert.ok(mirrorHit && mirrorHit.y > 10 && mirrorHit.y <= 12,
    `expected cliff hit under mirror=1, got ${JSON.stringify(mirrorHit)}`);
  assert.ok(mirrorHit.z * -1 >= 30);

  const unmirroredHit = intersectWaterOrBed(new THREE.Vector3(0, 40, -20), new THREE.Vector3(0, -40, 70).normalize(), {
    zSign: 1,
    groundAtStageY: cliffGround,
  });
  assert.ok(unmirroredHit && unmirroredHit.y > 10 && unmirroredHit.y <= 12,
    `expected cliff hit under mirror=0, got ${JSON.stringify(unmirroredHit)}`);
  assert.ok(unmirroredHit.z >= 30);

  // Upward sky ray above water returns null
  assert.equal(intersectWaterOrBed(new THREE.Vector3(0, 20, 0), new THREE.Vector3(0, 0.5, -1).normalize()), null);
});

test('OrbitControls patches fix trackpad 10x pinch, deltaX swipe, dolly Y typo, and shallow zoomToCursor', () => {
  assert.doesNotMatch(orbitSrc, /deltaY \*= 10;/);
  assert.match(orbitSrc, /deltaY \*= 2\.4;/);
  assert.match(orbitSrc, /deltaX:\s*isPinch \? 0/);
  assert.match(orbitSrc, /_updateZoomParameters\(\s*event\.clientX,\s*event\.clientY\s*\)/);
  assert.doesNotMatch(orbitSrc, /_updateZoomParameters\(\s*event\.clientX,\s*event\.clientX\s*\)/);
  assert.match(orbitSrc, /_ray\.intersectPlane\(\s*_plane,\s*_v\s*\)/);
});

test('main.js and CONTROLS.md wire OrbitControls guards, shortcuts, and documentation', () => {
  assert.match(mainSrc, /controls\.zoomToCursor = true;/);
  assert.match(mainSrc, /controls\.screenSpacePanning = false;/);
  assert.match(mainSrc, /controls\.minDistance = ORBIT_MIN_DISTANCE;/);
  assert.match(mainSrc, /controls\.maxDistance = ORBIT_MAX_DISTANCE;/);
  assert.match(mainSrc, /ORBIT_MIN_DISTANCE = 2\.5|ORBIT_MIN_DISTANCE/);
  assert.equal(ORBIT_MIN_DISTANCE, 2.5);
  assert.equal(ORBIT_MAX_DISTANCE, 2200);
  assert.match(controlsDoc, /## Camera & Free-Fly Controls/);
  assert.match(controlsDoc, /WASD/);
  assert.match(controlsDoc, /Shift\+V/);
});
