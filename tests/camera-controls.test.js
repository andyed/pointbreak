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
const { OrbitControls } = await import('../web-three/vendor/OrbitControls.js');
const {
  FLY_DAMP_RATE, FLY_MIN_SPEED, FLY_MAX_SPEED,
  FOLLOW_ZOOM_MIN, FOLLOW_ZOOM_MAX,
  ORBIT_MIN_DISTANCE, ORBIT_MAX_DISTANCE, REGION_BOUNDS,
  ORBIT_MAX_POLAR_ABOVE, ORBIT_MAX_POLAR_COVER, ORBIT_MAX_POLAR_UNDER,
  quinticSmootherstep, flyBaseSpeed, classifyFlyKey, shouldYieldToSurferTrim,
  computeFlyAxes, stepFlyVelocity, clearOrbitMomentum, applySphericalOrbitOffset,
  stepZoomMultiplier, intersectWaterOrBed, resolveMaxPolarAngle,
  regionMaxEyeYAt, resolveRegionBounds, clampTargetToRegion, clampEyeToRegion,
  stepBoundedFlyMotion, enforceOrbitRegionBounds,
} = await import('../web-three/js/camera-controls.js');
const { PRESETS, makeState, applyPreset, reefWindowKnots } = await import('../shared/params.js');
const { PP_GEO_DATA } = await import('../data/model/pp_geo_profiles.js');
const { bedElevAt, cliffTop, bakeBreakLine, breakZAt, breakGapAt, MSL_ABOVE_NAVD88 } = await import('../web-three/js/bed.js');
const { coastCurve, sectionShift, wavePhaseAt, setEnvAt, reefWindow } = await import('../web-three/js/model-js.js');
const { clearStation, blockedByRings, coverScale } = await import('../web-three/js/camera-framing.js');
const { projectFootprintToStage } = await import('../web-three/js/buildings.js');
const bldgJson = JSON.parse(readFileSync(new URL('../data/osm/pp_buildings.json', import.meta.url), 'utf8'));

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

  // preserveDistance retains out-of-range setView poses and restores limits
  const dom = {
    style: {},
    clientWidth: 1280,
    clientHeight: 720,
    addEventListener() {},
    removeEventListener() {},
    getRootNode() { return this; },
    ownerDocument: { addEventListener() {}, removeEventListener() {} },
  };
  const realCam = new THREE.PerspectiveCamera(50, 1280 / 720, 0.5, 5000);
  const realCtrl = new OrbitControls(realCam, dom);
  realCtrl.minDistance = ORBIT_MIN_DISTANCE;
  realCtrl.maxDistance = ORBIT_MAX_DISTANCE;
  realCam.position.set(0, 700, 700);
  realCtrl.target.set(0, 0, 0);
  clearOrbitMomentum(realCtrl, { preserveDistance: true });
  assert.equal(realCtrl.minDistance, ORBIT_MIN_DISTANCE);
  assert.equal(realCtrl.maxDistance, ORBIT_MAX_DISTANCE);
  assert.ok(Math.abs(realCam.position.y - 700) < 1e-6);
  assert.ok(Math.abs(realCam.position.z - 700) < 1e-6);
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

test('main.js and CONTROLS.md wire OrbitControls guards, region bounds, shortcuts, and documentation', () => {
  assert.match(mainSrc, /controls\.zoomToCursor = true;/);
  assert.match(mainSrc, /controls\.screenSpacePanning = false;/);
  assert.match(mainSrc, /controls\.minDistance = ORBIT_MIN_DISTANCE;/);
  assert.match(mainSrc, /controls\.maxDistance = ORBIT_MAX_DISTANCE;/);
  assert.match(mainSrc, /ORBIT_MIN_DISTANCE = 2\.5|ORBIT_MIN_DISTANCE/);
  assert.equal(ORBIT_MIN_DISTANCE, 2.5);
  assert.equal(ORBIT_MAX_DISTANCE, 650);
  assert.match(mainSrc, /stepBoundedFlyMotion\(/);
  assert.match(mainSrc, /enforceOrbitRegionBounds\(/);
  assert.match(mainSrc, /resolveRegionBounds\(/);
  assert.match(mainSrc, /customSetViewActive = true/);
  assert.match(controlsDoc, /## Camera & Free-Fly Controls/);
  assert.match(controlsDoc, /maxDistance = 650 m/);
  assert.match(controlsDoc, /REGION_BOUNDS/);
  assert.match(controlsDoc, /WASD/);
  assert.match(controlsDoc, /Shift\+V/);
});

test('every built-in CAM_PRESETS pose across all 7 breaks lies strictly inside its resolved region envelope', () => {
  const STAGE_W = 600, STAGE_Z0 = 10;
  const DRONE_ALT_M = 365;
  const DRONE_OFFSET_M = DRONE_ALT_M * Math.tan((15 * Math.PI) / 180);
  const COVER_STANDOFF_M = 16, COVER_EYE_M = 2.4, COVER_AIM_Y_M = 3.2;
  const LOOKOUT = { enuM: [817.1, 542.3], headingDeg: 187.3, pitchDeg: 5.59, eyeH: 1.55 };
  const enuToStage = (pr, dE, dN) => [
    dE * pr.stageAlongENU[0] + dN * pr.stageAlongENU[1],
    dE * pr.stageShoreENU[0] + dN * pr.stageShoreENU[1],
  ];

  for (const key of Object.keys(PRESETS)) {
    const st = makeState();
    applyPreset(st, key);
    const pr = PP_GEO_DATA.profiles[st.geoSpot];
    const P = {
      T: st.T, H0: st.H0, alphaRad: (st.alpha * Math.PI) / 180,
      xi: st.xi, sections: st.sections, dF: st.dF, chop: st.chop, aframe: st.aframe,
      geoMix: st.geoMix, contourX2: st.contourX2, contourX3: st.contourX3,
      stageStart: st.stageStart, stageEnd: st.stageEnd,
      reefWin: reefWindowKnots(st.stageStart, st.stageEnd),
      rideOffset: 0, setRef: 0, setAnchor: 45, setRefPhase: 0, setDepth: 0.425, crestWarp: 1,
    };
    const breakLineJS = (x) => -coastCurve(x, P);
    const baked = bakeBreakLine(st.geoSpot, [-STAGE_W / 2, STAGE_W / 2], {
      H0: st.H0, T: st.T, tide: 0, bedShape: 0, peelPhi: 9,
    });
    let sx = 0, sz = 0, n = 0;
    const lo = (P.stageStart ?? -110) + 10;
    const hi = (P.stageEnd ?? 290) - 10;
    for (let x = lo; x <= hi; x += 5) {
      if (breakGapAt(x, baked.x0, baked.x1)) continue;
      const z = breakZAt(x, baked.x0, baked.x1);
      if (Number.isFinite(z)) { sx += x; sz += z; n++; }
    }
    const aim = n ? { x: sx / n, z: sz / n } : { x: 0, z: breakLineJS(0) };

    let bestCover = aim;
    let bestScore = -Infinity;
    const w = (2 * Math.PI) / P.T;
    for (let x = lo; x <= hi; x += 2) {
      if (breakGapAt(x, baked.x0, baked.x1)) continue;
      const zb = breakZAt(x, baked.x0, baked.x1) + sectionShift(x, P);
      if (!Number.isFinite(zb)) continue;
      const theta = w * 45 - wavePhaseAt(x, zb, 45, P);
      const u = Math.min(Math.max((Math.cos(theta) - 0.55) / (0.98 - 0.55), 0), 1);
      const score = (u * u * (3 - 2 * u)) * Math.pow(setEnvAt(x, zb, 45, P), 2) * reefWindow(x, P);
      if (score > bestScore) { bestScore = score; bestCover = { x, z: zb }; }
    }

    const rings = bldgJson.footprints.map((f) => projectFootprintToStage(f, pr)).filter((r) => r.length >= 3);
    const boxes = rings.map((r) => {
      let x0 = Infinity, z0 = Infinity, x1 = -Infinity, z1 = -Infinity;
      for (const [x, z] of r) { x0 = Math.min(x0, x); x1 = Math.max(x1, x); z0 = Math.min(z0, z); z1 = Math.max(z1, z); }
      return [x0, z0, x1, z1];
    });
    const cxRaw = Math.min(210, st.stageEnd ?? 215);
    const top = cliffTop(st.geoSpot, cxRaw, MSL_ABOVE_NAVD88);
    const cs = clearStation(cxRaw, top.z, top.elev, {
      blocked: (cx, cz) => blockedByRings(rings, boxes, cx, cz, 3),
      ground: (cx, cz) => bedElevAt(st.geoSpot, cx, cz) - MSL_ABOVE_NAVD88,
    });
    const cliffPos = [cs.x, cs.elev + 3.6, cs.z];

    const [lx, lz] = enuToStage(pr, LOOKOUT.enuM[0] - pr.stageOriginENU[0], LOOKOUT.enuM[1] - pr.stageOriginENU[1]);
    const ly = bedElevAt(st.geoSpot, lx, lz) - MSL_ABOVE_NAVD88 + LOOKOUT.eyeH;
    const hRad = (LOOKOUT.headingDeg * Math.PI) / 180;
    const [ldx, ldz] = enuToStage(pr, Math.sin(hRad), Math.cos(hRad));
    const tanP = Math.tan((LOOKOUT.pitchDeg * Math.PI) / 180);
    const lD = Math.min(Math.max(ly / Math.max(tanP, 1e-3), 40), 400);

    const ck = coverScale(st.H0, 1);
    const diveX = bestCover.x + 8;
    const diveZ = bestCover.z - 12;
    const diveDepth = MSL_ABOVE_NAVD88 - bedElevAt(st.geoSpot, diveX, diveZ);
    const diveY = Number.isFinite(diveDepth) && diveDepth > 0.9 ? -Math.min(2.2, 0.55 * diveDepth) : -0.9;

    const poses = [
      ['Free', [-140, 55, -230], [40, 0, 40]],
      ['Free', [aim.x - 180, 55, aim.z - 270], [aim.x, 0, aim.z]],
      ['Cliff', cliffPos, [aim.x, 2, aim.z]],
      ['Lookout', [lx, ly, lz], [lx + lD * ldx, ly - lD * tanP, lz + lD * ldz]],
      ['Lineup', [aim.x + 35, 8.5, aim.z - 30], [aim.x, 4, aim.z + 2]],
      ['Drone', [aim.x, DRONE_ALT_M, aim.z + DRONE_OFFSET_M], [aim.x, 0, aim.z]],
      ['Cover', [bestCover.x + ck * COVER_STANDOFF_M, Math.max(0.55, ck * COVER_EYE_M), bestCover.z + ck * COVER_STANDOFF_M * 0.55], [bestCover.x, ck * COVER_AIM_Y_M, bestCover.z]],
      ['Dive', [diveX, diveY, diveZ], [bestCover.x - 4, -0.15, bestCover.z + 3]],
      ['Point', [0, 560, 200], [0, 0, 140]],
      ['Point', [aim.x, 560, aim.z + 100], [aim.x, 0, aim.z + 40]],
      ['Follow', cliffPos, [0, 2, breakLineJS(0) - 11]],
      ['POV', [0, 2, breakLineJS(0) - 11], [30, 2, breakLineJS(30) - 11]],
      ['Tour', [0, DRONE_ALT_M, STAGE_Z0 + DRONE_OFFSET_M], [0, 0, STAGE_Z0]],
    ];

    for (const [camName, posStage, tgtStage] of poses) {
      const bounds = resolveRegionBounds({ camName, posStage, targetStage: tgtStage });
      if (camName !== 'Lookout') assert.equal(bounds, REGION_BOUNDS);
      for (const zSign of [-1, 1]) {
        const eye = { x: posStage[0], y: posStage[1], z: posStage[2] * zSign };
        const tgt = { x: tgtStage[0], y: tgtStage[1], z: tgtStage[2] * zSign };
        const eyeClamp = clampEyeToRegion(eye, { zSign, bounds });
        const tgtClamp = clampTargetToRegion(tgt, { zSign, bounds });
        assert.equal(eyeClamp.clamped, false, `${key}/${camName} (zSign=${zSign}) eye clamped: ${JSON.stringify(eyeClamp)}`);
        assert.equal(tgtClamp.clamped, false, `${key}/${camName} (zSign=${zSign}) target clamped: ${JSON.stringify(tgtClamp)}`);
        // Strictly inside: small 1 m perturbation remains inside or at least authored point clears maxDistance
        const dist = Math.hypot(posStage[0] - tgtStage[0], posStage[1] - tgtStage[1], posStage[2] - tgtStage[2]);
        assert.ok(dist < ORBIT_MAX_DISTANCE, `${key}/${camName} dist ${dist} >= ${ORBIT_MAX_DISTANCE}`);
      }
    }
  }
});

test('WASD bounded flight cushions outward velocity, allows sliding & inward return, and preserves offset under mirror=1 and mirror=0', () => {
  for (const zSign of [-1, 1]) {
    // 1. Fly straight seaward/outward into eyeZMin boundary
    const pos = new THREE.Vector3(-140, 55, -230 * zSign);
    const target = new THREE.Vector3(40, 0, 40 * zSign);
    const origOffset = pos.clone().sub(target);
    const vel = new THREE.Vector3(0, 0, -240 * zSign);

    for (let i = 0; i < 120; i++) {
      stepBoundedFlyMotion(pos, target, vel, 1 / 60, { zSign, bounds: REGION_BOUNDS });
      const stageZ = pos.z * zSign;
      assert.ok(stageZ >= REGION_BOUNDS.eyeZMin - 1e-6, `zSign=${zSign} eyeZ ${stageZ} < ${REGION_BOUNDS.eyeZMin}`);
      assert.ok(Number.isFinite(pos.x) && Number.isFinite(pos.y) && Number.isFinite(pos.z));
      assert.ok(pos.distanceTo(target) > 100);
    }
    assert.ok(Math.abs(pos.distanceTo(target) - origOffset.length()) < 1e-5, 'offset length collapsed/stretched on wall hit');
    assert.ok(Math.abs(vel.z) < 1e-6, `outward velocity not cushioned to zero: ${vel.z}`);

    // 2. Diagonal outward + lateral flight slides smoothly along boundary
    vel.set(90, 0, -120 * zSign);
    const prevX = pos.x;
    stepBoundedFlyMotion(pos, target, vel, 0.1, { zSign, bounds: REGION_BOUNDS });
    assert.ok(pos.x > prevX + 5, 'lateral velocity should slide freely along boundary');
    assert.ok(pos.z * zSign >= REGION_BOUNDS.eyeZMin - 1e-6);

    // 3. Reversing inward recovers immediately
    vel.set(0, 0, 100 * zSign);
    const edgeStageZ = pos.z * zSign;
    stepBoundedFlyMotion(pos, target, vel, 0.1, { zSign, bounds: REGION_BOUNDS });
    assert.ok(pos.z * zSign > edgeStageZ + 5, 'inward flight must leave boundary immediately');

    // 4. Sprinting outward + upward (Shift+S + Shift+E) stops cleanly under tapered canopy
    const p2 = new THREE.Vector3(-140, 55, -230 * zSign);
    const t2 = new THREE.Vector3(40, 0, 40 * zSign);
    const off2 = p2.clone().sub(t2);
    const v2 = new THREE.Vector3(-140, 260, -200 * zSign);
    for (let i = 0; i < 180; i++) {
      stepBoundedFlyMotion(p2, t2, v2, 1 / 60, { zSign, bounds: REGION_BOUNDS });
      const maxY = regionMaxEyeYAt(p2.x, p2.z * zSign);
      assert.ok(p2.y <= maxY + 1e-6, `eye.y ${p2.y} exceeded canopy ${maxY}`);
      assert.ok(t2.x >= REGION_BOUNDS.targetXMin - 1e-6 && t2.x <= REGION_BOUNDS.targetXMax + 1e-6);
      assert.ok(t2.z * zSign >= REGION_BOUNDS.targetZMin - 1e-6 && t2.z * zSign <= REGION_BOUNDS.targetZMax + 1e-6);
    }
    assert.ok(Math.abs(p2.distanceTo(t2) - off2.length()) < 1e-4, 'offset changed during canopy flight');
  }
});

test('OrbitControls pan and wheel zoom-out cannot escape region bounds and preserve view direction on pan edge', () => {
  const makeDom = () => ({
    style: {},
    clientWidth: 1280,
    clientHeight: 720,
    addEventListener() {},
    removeEventListener() {},
    getRootNode() { return this; },
    ownerDocument: { addEventListener() {}, removeEventListener() {} },
    getBoundingClientRect() { return { left: 0, top: 0, width: 1280, height: 720 }; },
  });

  for (const zSign of [-1, 1]) {
    const cam = new THREE.PerspectiveCamera(50, 1280 / 720, 0.5, 5000);
    cam.position.set(-140, 55, -230 * zSign);
    const ctrl = new OrbitControls(cam, makeDom());
    ctrl.target.set(40, 0, 40 * zSign);
    ctrl.enableDamping = false;
    ctrl.screenSpacePanning = false;
    ctrl.minDistance = ORBIT_MIN_DISTANCE;
    ctrl.maxDistance = ORBIT_MAX_DISTANCE;
    ctrl.maxPolarAngle = ORBIT_MAX_POLAR_ABOVE;
    ctrl.update();

    // 1. Wheel zoom-out stress test with zoomToCursor enabled: 60 large zoom-out steps
    ctrl.zoomToCursor = true;
    for (let i = 0; i < 60; i++) {
      const prevT = ctrl.target.clone();
      const prevD = cam.position.distanceTo(ctrl.target);
      ctrl._dollyOut(1.15);
      ctrl.update();
      enforceOrbitRegionBounds(cam.position, ctrl.target, prevT, prevD, { zSign, bounds: REGION_BOUNDS });
      assert.ok(cam.position.distanceTo(ctrl.target) <= ORBIT_MAX_DISTANCE + 1e-5);
      assert.ok(cam.position.y <= regionMaxEyeYAt(cam.position.x, cam.position.z * zSign) + 1e-5);
      assert.ok(cam.position.z * zSign >= REGION_BOUNDS.eyeZMin - 1e-5);
    }

    // 2. Right-drag pan stress test in both directions: preserves camera - target offset cleanly
    for (const [panX, panY] of [[-200, -200], [200, 200]]) {
      cam.position.set(-140, 55, -230 * zSign);
      ctrl.target.set(40, 0, 40 * zSign);
      ctrl.update();
      const initialLookVec = cam.position.clone().sub(ctrl.target);

      for (let i = 0; i < 40; i++) {
        const prevT = ctrl.target.clone();
        const prevD = cam.position.distanceTo(ctrl.target);
        ctrl._pan(panX, panY);
        ctrl.update();
        enforceOrbitRegionBounds(cam.position, ctrl.target, prevT, prevD, { zSign, bounds: REGION_BOUNDS });
        assert.ok(ctrl.target.x >= REGION_BOUNDS.targetXMin - 1e-5 && ctrl.target.x <= REGION_BOUNDS.targetXMax + 1e-5);
        assert.ok(ctrl.target.z * zSign >= REGION_BOUNDS.targetZMin - 1e-5 && ctrl.target.z * zSign <= REGION_BOUNDS.targetZMax + 1e-5);
        assert.ok(cam.position.x >= REGION_BOUNDS.eyeXMin - 1e-5 && cam.position.x <= REGION_BOUNDS.eyeXMax + 1e-5);
        assert.ok(cam.position.z * zSign >= REGION_BOUNDS.eyeZMin - 1e-5 && cam.position.z * zSign <= REGION_BOUNDS.eyeZMax + 1e-5);
        const curLookVec = cam.position.clone().sub(ctrl.target);
        assert.ok(curLookVec.distanceTo(initialLookVec) < 1e-4,
          `pan (${panX},${panY}) against boundary rotated/collapsed view: ${curLookVec.toArray()} vs ${initialLookVec.toArray()}`);
      }
    }
  }
});
