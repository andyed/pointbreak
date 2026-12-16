// Pure helpers for 6-DoF free flight, quintic camera transitions, spherical
// orbit offsets, zoom stepping, and double-click ocean/bed raycasting.
//
// Kept THREE-free and DOM-free so tests can import and verify every movement,
// damping, transition, and raycast calculation directly in Node.

export const FLY_DAMP_RATE = 14;         // exponential velocity damping (1/s)
export const FLY_MIN_SPEED = 18;         // base flight speed floor (m/s)
export const FLY_MAX_SPEED = 120;        // base flight speed ceiling (m/s)
export const FLY_DIST_FACTOR = 0.45;     // base speed = clamp(dist * 0.45, 18, 120)
export const FLY_SPRINT_MULT = 3;        // Shift sprint multiplier

export const GLIDE_DURATION_S = 0.50;    // interactive camera/spot transition duration

export const FOLLOW_ZOOM_MIN = 0.45;     // Follow / Tour zoom multiplier range
export const FOLLOW_ZOOM_MAX = 2.8;

export const ORBIT_MIN_DISTANCE = 2.5;
export const ORBIT_MAX_DISTANCE = 650;
export const ORBIT_MAX_POLAR_ABOVE = Math.PI * 0.495;
export const ORBIT_MAX_POLAR_COVER = Math.PI * 0.65;
export const ORBIT_MAX_POLAR_UNDER = Math.PI * 0.96;

// Calibrated 3D regional envelope in canonical STAGE coordinates (x along-shore,
// z shoreward, y up). Bounds keep interactive orbit, pan, zoom, and 6-DoF
// free-fly snugly inside the 1280x1040 m NCEI DEM + OSM neighborhood patch
// ([-640, 640] x [-520, 520]) so rectangular house/DEM borders and the 4 km
// outer water skirt never expose floating edges, while preserving full
// headroom for every built-in preset across all seven Pleasure Point breaks.
export const REGION_BOUNDS = Object.freeze({
  targetXMin: -320,
  targetXMax: 320,
  targetZMin: -250,
  targetZMax: 220,
  targetYMin: -30,
  targetYMax: 520,
  eyeXMin: -440,
  eyeXMax: 440,
  eyeZMin: -445,
  eyeZMax: 310,
  eyeCornerRadius: 140,
  eyeYMin: -30,
  eyeYMax: 585,
  eyeYRimMax: 125,
  canopyCoreX: 110,
  canopyCoreZMin: -80,
  canopyCoreZMax: 210,
  canopyTaperM: 260,
});

const FLY_KEY_MAP = Object.freeze({
  w: 'fwd',
  arrowup: 'fwd',
  s: 'back',
  arrowdown: 'back',
  a: 'left',
  arrowleft: 'left',
  d: 'right',
  arrowright: 'right',
  e: 'up',
  q: 'down',
  z: 'down',
});

/**
 * Quintic smootherstep C2 easing: 6t^5 - 15t^4 + 10t^3 on [0, 1].
 */
export function quinticSmootherstep(t) {
  if (!Number.isFinite(t)) return 1;
  const x = Math.min(Math.max(t, 0), 1);
  return x * x * x * (x * (x * 6 - 15) + 10);
}

/**
 * Altitude/target-distance-scaled base free-fly speed (m/s).
 */
export function flyBaseSpeed(dist) {
  if (!Number.isFinite(dist) || dist <= 0) return FLY_MIN_SPEED;
  return Math.min(FLY_MAX_SPEED, Math.max(FLY_MIN_SPEED, dist * FLY_DIST_FACTOR));
}

/**
 * Maps a KeyboardEvent.key value to a canonical 6-DoF flight axis token, or null.
 */
export function classifyFlyKey(key) {
  if (typeof key !== 'string' || !key) return null;
  return FLY_KEY_MAP[key.toLowerCase()] || null;
}

/**
 * W/S and Up/Down yield to surfer trim ONLY when the surfer is enabled and
 * actively tracked by Follow or POV with a dynamic board speed (#board > 0).
 */
export function shouldYieldToSurferTrim({ boardMps, surferOn, camName, tourLegName = null }) {
  if (!(boardMps > 0) || !surferOn) return false;
  const effective = camName === 'Tour' ? tourLegName : camName;
  return effective === 'Follow' || effective === 'POV';
}

/**
 * Computes normalized local axes { f, r, lift } from held flight tokens.
 */
export function computeFlyAxes(held) {
  const has = (k) => (held instanceof Set ? held.has(k) : Boolean(held?.[k]));
  const f = (has('fwd') ? 1 : 0) - (has('back') ? 1 : 0);
  const r = (has('right') ? 1 : 0) - (has('left') ? 1 : 0);
  const lift = (has('up') ? 1 : 0) - (has('down') ? 1 : 0);
  return { f, r, lift, active: f !== 0 || r !== 0 || lift !== 0 };
}

/**
 * Rate-independent exponential velocity smoothing toward desiredVel.
 */
export function stepFlyVelocity(vel, desiredVel, dt, rate = FLY_DAMP_RATE) {
  if (!vel || !desiredVel || !(dt > 0) || !Number.isFinite(dt)) return vel;
  const alpha = 1 - Math.exp(-rate * dt);
  vel.x += (desiredVel.x - vel.x) * alpha;
  vel.y += (desiredVel.y - vel.y) * alpha;
  vel.z += (desiredVel.z - vel.z) * alpha;
  if (desiredVel.x === 0 && desiredVel.y === 0 && desiredVel.z === 0
      && (vel.x * vel.x + vel.y * vel.y + vel.z * vel.z) < 1e-4) {
    vel.x = 0;
    vel.y = 0;
    vel.z = 0;
  }
  return vel;
}

/**
 * Flushes residual OrbitControls damping deltas without perturbing the newly
 * assigned camera position or orbit target.
 */
export function clearOrbitMomentum(controls, { preserveDistance = false } = {}) {
  if (!controls) return;
  const pos = controls.object.position.clone();
  const tgt = controls.target.clone();
  const wasDamping = controls.enableDamping;
  const prevMinDist = controls.minDistance;
  const prevMaxDist = controls.maxDistance;
  if (preserveDistance) {
    controls.minDistance = 0;
    controls.maxDistance = Infinity;
  }
  controls.enableDamping = false;
  controls.update();
  controls.enableDamping = wasDamping;
  controls.object.position.copy(pos);
  controls.target.copy(tgt);
  controls.update();
  if (preserveDistance) {
    controls.minDistance = prevMinDist;
    controls.maxDistance = prevMaxDist;
  }
}

/**
 * Applies a spherical yaw/pitch offset around `target` to `pos` in place,
 * preserving the base elevation if the authored shot sits outside the clamp.
 */
export function applySphericalOrbitOffset(pos, target, yawOffset, pitchOffset, {
  minPitch = -0.15,
  maxPitch = 1.35,
} = {}) {
  if (!pos || !target || (!yawOffset && !pitchOffset)) return pos;
  const dx = pos.x - target.x;
  const dy = pos.y - target.y;
  const dz = pos.z - target.z;
  const r = Math.hypot(dx, dy, dz);
  if (!(r > 1e-6)) return pos;
  const baseYaw = Math.atan2(dx, dz);
  const basePitch = Math.asin(Math.min(1, Math.max(-1, dy / r)));
  const yaw = baseYaw + (Number.isFinite(yawOffset) ? yawOffset : 0);
  const lo = Math.min(minPitch, basePitch);
  const hi = Math.max(maxPitch, basePitch);
  const pitch = Math.min(hi, Math.max(lo, basePitch + (Number.isFinite(pitchOffset) ? pitchOffset : 0)));
  const horiz = r * Math.cos(pitch);
  pos.x = target.x + horiz * Math.sin(yaw);
  pos.y = target.y + r * Math.sin(pitch);
  pos.z = target.z + horiz * Math.cos(yaw);
  return pos;
}

/**
 * Exponential wheel/pinch zoom multiplier step in [min, max].
 * Positive deltaY zooms out (smaller multiplier); negative zooms in.
 */
export function stepZoomMultiplier(current, deltaY, {
  min = FOLLOW_ZOOM_MIN,
  max = FOLLOW_ZOOM_MAX,
  rate = 0.0018,
  ctrlKey = false,
} = {}) {
  if (!Number.isFinite(current)) return 1;
  if (!Number.isFinite(deltaY) || deltaY === 0) return current;
  const scaled = Math.max(-180, Math.min(180, deltaY * (ctrlKey ? 2.4 : 1)));
  const next = current * Math.exp(-scaled * rate);
  return Math.min(max, Math.max(min, next));
}

/**
 * Returns the OrbitControls maxPolarAngle appropriate for the active preset
 * and underwater submersion state.
 */
export function resolveMaxPolarAngle({ camName, camUnder }) {
  if (camUnder || camName === 'Dive') return ORBIT_MAX_POLAR_UNDER;
  if (camName === 'Cover') return ORBIT_MAX_POLAR_COVER;
  return ORBIT_MAX_POLAR_ABOVE;
}

/**
 * Intersects a world-space camera ray against the above-water stage bed (if any)
 * and horizontal sea level y = 0, converting world z -> stage z via zSign.
 */
export function intersectWaterOrBed(rayOrigin, rayDir, {
  groundAtStageY,
  zSign = -1,
  maxDist = ORBIT_MAX_DISTANCE,
  maxReachX = 1150,
  maxReachZ = 950,
} = {}) {
  if (!rayOrigin || !rayDir) return null;
  const dirLen = Math.hypot(rayDir.x, rayDir.y, rayDir.z);
  if (!(dirLen > 1e-8)) return null;
  const dx = rayDir.x / dirLen;
  const dy = rayDir.y / dirLen;
  const dz = rayDir.z / dirLen;

  const surfaceY = (wx, wz) => {
    if (typeof groundAtStageY === 'function') {
      const g = groundAtStageY(wx, wz * zSign);
      if (Number.isFinite(g) && g > 0) return g;
    }
    return 0;
  };

  let prevT = 2;
  let prevDelta = (rayOrigin.y + dy * prevT) - surfaceY(
    rayOrigin.x + dx * prevT,
    rayOrigin.z + dz * prevT,
  );
  let hitT = null;
  const steps = 64;
  for (let i = 1; i <= steps; i++) {
    const u = i / steps;
    const t = 2 + (maxDist - 2) * (u * u);
    const x = rayOrigin.x + dx * t;
    const y = rayOrigin.y + dy * t;
    const z = rayOrigin.z + dz * t;
    const delta = y - surfaceY(x, z);
    if (prevDelta > 0 && delta <= 0) {
      let lo = prevT;
      let hi = t;
      for (let b = 0; b < 10; b++) {
        const mid = 0.5 * (lo + hi);
        const mx = rayOrigin.x + dx * mid;
        const my = rayOrigin.y + dy * mid;
        const mz = rayOrigin.z + dz * mid;
        if (my - surfaceY(mx, mz) > 0) lo = mid;
        else hi = mid;
      }
      hitT = hi;
      break;
    }
    prevT = t;
    prevDelta = delta;
  }

  // Fallback for underwater upward rays or grazing sea-level plane crossings
  if (hitT === null && Math.abs(dy) > 1e-4) {
    const t0 = -rayOrigin.y / dy;
    if (t0 >= 2 && t0 <= maxDist) hitT = t0;
  }
  if (hitT === null) return null;

  const rawX = rayOrigin.x + dx * hitT;
  const rawZ = rayOrigin.z + dz * hitT;
  const hx = Math.min(maxReachX, Math.max(-maxReachX, rawX));
  const hz = Math.min(maxReachZ, Math.max(-maxReachZ, rawZ));
  const clamped = hx !== rawX || hz !== rawZ;
  const rayY = rayOrigin.y + dy * hitT;
  const surfY = surfaceY(hx, hz);
  const hy = clamped
    ? Math.max(0, rayY)
    : (surfY > 0 ? Math.max(0, Math.min(surfY, rayY >= 0 ? rayY : surfY)) : 0);
  if (!Number.isFinite(hx) || !Number.isFinite(hy) || !Number.isFinite(hz)) return null;
  return { x: hx, y: hy, z: hz, dist: hitT };
}

function clampVal(v, lo, hi) {
  return Math.min(Math.max(v, lo), hi);
}

function canopyCeilingAndGrad(x, stageZ, bounds = REGION_BOUNDS) {
  const cx = clampVal(x, -bounds.canopyCoreX, bounds.canopyCoreX);
  const cz = clampVal(stageZ, bounds.canopyCoreZMin, bounds.canopyCoreZMax);
  const dx = x - cx;
  const dz = stageZ - cz;
  const d = Math.hypot(dx, dz);
  const taper = Math.max(bounds.canopyTaperM, 1);
  const u = clampVal(d / taper, 0, 1);
  const s = u * u * (3 - 2 * u);
  const spanY = bounds.eyeYRimMax - bounds.eyeYMax;
  const maxY = bounds.eyeYMax + spanY * s;
  let dYdX = 0;
  let dYdZ = 0;
  if (d > 1e-6 && u > 0 && u < 1) {
    const dSdD = (6 * u * (1 - u)) / taper;
    const slope = spanY * dSdD;
    dYdX = slope * (dx / d);
    dYdZ = slope * (dz / d);
  }
  return { maxY, dYdX, dYdZ };
}

/**
 * Smooth C1 overhead altitude ceiling (m above still water) at stage (x, z).
 * Allows full Point/Drone altitude over the stage core and tapers toward the
 * outer perimeter so high-offshore views cannot expose DEM/neighborhood seams.
 */
export function regionMaxEyeYAt(x, stageZ, bounds = REGION_BOUNDS) {
  if (!Number.isFinite(x) || !Number.isFinite(stageZ)) return bounds.eyeYMax;
  return canopyCeilingAndGrad(x, stageZ, bounds).maxY;
}

function clampHorizontalRoundedBox(x, stageZ, bounds = REGION_BOUNDS) {
  const r = Math.max(0, bounds.eyeCornerRadius || 0);
  const x0 = bounds.eyeXMin + r;
  const x1 = bounds.eyeXMax - r;
  const z0 = bounds.eyeZMin + r;
  const z1 = bounds.eyeZMax - r;
  const qx = clampVal(x, Math.min(x0, x1), Math.max(x0, x1));
  const qz = clampVal(stageZ, Math.min(z0, z1), Math.max(z0, z1));
  const hx = x - qx;
  const hz = stageZ - qz;
  const hd = Math.hypot(hx, hz);
  if (hd > r && hd > 1e-8) {
    const s = r / hd;
    return { x: qx + hx * s, stageZ: qz + hz * s, clamped: true, nx: hx / hd, nz: hz / hd };
  }
  return { x, stageZ, clamped: false, nx: 0, nz: 0 };
}

/**
 * Resolves the active region bounds for a preset. Stage-centered presets use
 * the canonical REGION_BOUNDS directly; Lookout (anchored to fixed physical
 * 38th Ave ENU) expands locally when needed so every spot's pose starts
 * strictly inside the envelope with zero jump on first drag.
 */
export function resolveRegionBounds({
  camName = null,
  posStage = null,
  targetStage = null,
  baseBounds = REGION_BOUNDS,
  margin = 40,
} = {}) {
  if (camName !== 'Lookout' || (!posStage && !targetStage)) return baseBounds;
  const b = { ...baseBounds };
  if (Array.isArray(targetStage) && targetStage.length >= 3) {
    const [tx, ty, tz] = targetStage;
    if (Number.isFinite(tx)) {
      b.targetXMin = Math.min(b.targetXMin, tx - margin);
      b.targetXMax = Math.max(b.targetXMax, tx + margin);
    }
    if (Number.isFinite(tz)) {
      b.targetZMin = Math.min(b.targetZMin, tz - margin);
      b.targetZMax = Math.max(b.targetZMax, tz + margin);
    }
    if (Number.isFinite(ty)) {
      b.targetYMin = Math.min(b.targetYMin, ty - margin);
      b.targetYMax = Math.max(b.targetYMax, ty + margin);
    }
  }
  if (Array.isArray(posStage) && posStage.length >= 3) {
    const [px, py, pz] = posStage;
    if (Number.isFinite(px) && Number.isFinite(pz)) {
      b.eyeXMin = Math.min(b.eyeXMin, px - margin);
      b.eyeXMax = Math.max(b.eyeXMax, px + margin);
      b.eyeZMin = Math.min(b.eyeZMin, pz - margin);
      b.eyeZMax = Math.max(b.eyeZMax, pz + margin);
      const r = Math.max(0, b.eyeCornerRadius || 0);
      const x0 = b.eyeXMin + r;
      const x1 = b.eyeXMax - r;
      const z0 = b.eyeZMin + r;
      const z1 = b.eyeZMax - r;
      const dx = px < x0 ? px - x0 : (px > x1 ? px - x1 : 0);
      const dz = pz < z0 ? pz - z0 : (pz > z1 ? pz - z1 : 0);
      const d = Math.hypot(dx, dz);
      if (d > r - margin && d > 1e-6) {
        const need = d - (r - margin);
        const ux = dx / d;
        const uz = dz / d;
        if (ux < 0) b.eyeXMin += ux * need;
        else if (ux > 0) b.eyeXMax += ux * need;
        if (uz < 0) b.eyeZMin += uz * need;
        else if (uz > 0) b.eyeZMax += uz * need;
      }
    }
    if (Number.isFinite(py)) {
      b.eyeYMin = Math.min(b.eyeYMin, py - margin);
      const ceil = regionMaxEyeYAt(px, pz, b);
      if (py + margin > ceil) {
        const lift = py + margin - ceil;
        b.eyeYRimMax += lift;
        b.eyeYMax = Math.max(b.eyeYMax, b.eyeYRimMax);
      }
    }
  }
  return Object.freeze(b);
}

/**
 * Clamps a world-space orbit target to the active Pleasure Point stage box
 * (converting world z <-> stage z via zSign). Mutates `target` in place and
 * returns the applied world-space delta.
 */
export function clampTargetToRegion(target, { zSign = -1, bounds = REGION_BOUNDS } = {}) {
  if (!target) return { clamped: false, dx: 0, dy: 0, dz: 0 };
  const ox = Number.isFinite(target.x) ? target.x : 0;
  const oy = Number.isFinite(target.y) ? target.y : 0;
  const oz = Number.isFinite(target.z) ? target.z : 0;
  const sz = oz * zSign;
  const nx = clampVal(ox, bounds.targetXMin, bounds.targetXMax);
  const ny = clampVal(oy, bounds.targetYMin, bounds.targetYMax);
  const nsz = clampVal(sz, bounds.targetZMin, bounds.targetZMax);
  const nz = nsz * zSign;
  const dx = nx - ox;
  const dy = ny - oy;
  const dz = nz - oz;
  target.x = nx;
  target.y = ny;
  target.z = nz;
  return {
    clamped: dx !== 0 || dy !== 0 || dz !== 0 || !Number.isFinite(target.x),
    dx,
    dy,
    dz,
  };
}

/**
 * Clamps a world-space camera position to the smooth 3D rounded-stage
 * footprint and tapered overhead canopy (converting world z <-> stage z via
 * zSign). Mutates `eye` in place and returns the applied world-space delta.
 */
export function clampEyeToRegion(eye, { zSign = -1, bounds = REGION_BOUNDS } = {}) {
  if (!eye) return { clamped: false, dx: 0, dy: 0, dz: 0, horizClamped: false, ceilingClamped: false, floorClamped: false };
  const ox = Number.isFinite(eye.x) ? eye.x : 0;
  const oy = Number.isFinite(eye.y) ? eye.y : 0;
  const oz = Number.isFinite(eye.z) ? eye.z : 0;
  const sz = oz * zSign;
  const horiz = clampHorizontalRoundedBox(ox, sz, bounds);
  const { maxY } = canopyCeilingAndGrad(horiz.x, horiz.stageZ, bounds);
  const ny = clampVal(oy, bounds.eyeYMin, maxY);
  const nz = horiz.stageZ * zSign;
  const dx = horiz.x - ox;
  const dy = ny - oy;
  const dz = nz - oz;
  eye.x = horiz.x;
  eye.y = ny;
  eye.z = nz;
  return {
    clamped: dx !== 0 || dy !== 0 || dz !== 0,
    dx,
    dy,
    dz,
    horizClamped: horiz.clamped,
    ceilingClamped: oy > maxY,
    floorClamped: oy < bounds.eyeYMin,
    maxY,
  };
}

function projectVelocityOutward(vel, nOutX, nOutY, nOutZ) {
  const dot = vel.x * nOutX + vel.y * nOutY + vel.z * nOutZ;
  if (dot > 0) {
    vel.x -= nOutX * dot;
    vel.y -= nOutY * dot;
    vel.z -= nOutZ * dot;
  }
}

/**
 * Advances coupled 6-DoF WASD free-fly `(pos, target)` with a soft velocity
 * cushion: reaching a region boundary zeroes only the outward velocity
 * component so sliding along the boundary and reversing inward stay smooth,
 * while preserving the `pos - target` offset without collapsing or stretching.
 */
export function stepBoundedFlyMotion(pos, target, vel, dt, { zSign = -1, bounds = REGION_BOUNDS } = {}) {
  if (!pos || !target || !vel || !(dt > 0) || !Number.isFinite(dt)) return { moved: false };
  const origOffsetX = pos.x - target.x;
  const origOffsetY = pos.y - target.y;
  const origOffsetZ = pos.z - target.z;

  // Two projection passes resolve corner meetings between target box and eye canopy cleanly.
  for (let pass = 0; pass < 2; pass++) {
    const cx = pos.x + vel.x * dt;
    const cy = pos.y + vel.y * dt;
    const cz = pos.z + vel.z * dt;
    const csz = cz * zSign;

    const horiz = clampHorizontalRoundedBox(cx, csz, bounds);
    if (horiz.clamped) {
      projectVelocityOutward(vel, horiz.nx, 0, horiz.nz * zSign);
    }
    const { maxY, dYdX, dYdZ } = canopyCeilingAndGrad(horiz.x, horiz.stageZ, bounds);
    if (cy > maxY) {
      const nLen = Math.hypot(dYdX, 1, dYdZ) || 1;
      projectVelocityOutward(vel, -dYdX / nLen, 1 / nLen, (-dYdZ / nLen) * zSign);
    } else if (cy < bounds.eyeYMin) {
      projectVelocityOutward(vel, 0, -1, 0);
    }

    const tx = target.x + vel.x * dt;
    const ty = target.y + vel.y * dt;
    const tz = target.z + vel.z * dt;
    const tsz = tz * zSign;
    if (tx < bounds.targetXMin && vel.x < 0) vel.x = 0;
    else if (tx > bounds.targetXMax && vel.x > 0) vel.x = 0;
    if (ty < bounds.targetYMin && vel.y < 0) vel.y = 0;
    else if (ty > bounds.targetYMax && vel.y > 0) vel.y = 0;
    if (tsz < bounds.targetZMin && vel.z * zSign < 0) vel.z = 0;
    else if (tsz > bounds.targetZMax && vel.z * zSign > 0) vel.z = 0;
  }

  const candPos = { x: pos.x + vel.x * dt, y: pos.y + vel.y * dt, z: pos.z + vel.z * dt };
  clampEyeToRegion(candPos, { zSign, bounds });
  let moveX = candPos.x - pos.x;
  let moveY = candPos.y - pos.y;
  let moveZ = candPos.z - pos.z;

  const candTarget = { x: target.x + moveX, y: target.y + moveY, z: target.z + moveZ };
  const tClamp = clampTargetToRegion(candTarget, { zSign, bounds });
  if (tClamp.clamped) {
    moveX += tClamp.dx;
    moveY += tClamp.dy;
    moveZ += tClamp.dz;
  }

  pos.x += moveX;
  pos.y += moveY;
  pos.z += moveZ;
  target.x += moveX;
  target.y += moveY;
  target.z += moveZ;

  // Final safety clamp guarantees both vectors remain inside bounds even if
  // the starting pose was near a steep corner; preserves offset whenever valid.
  const finalEye = clampEyeToRegion(pos, { zSign, bounds });
  if (finalEye.clamped) {
    target.x = pos.x - origOffsetX;
    target.y = pos.y - origOffsetY;
    target.z = pos.z - origOffsetZ;
    clampTargetToRegion(target, { zSign, bounds });
  }
  return { moved: moveX !== 0 || moveY !== 0 || moveZ !== 0 };
}

/**
 * Enforces the 3D region envelope after OrbitControls.update(). When panning
 * pushes `target` into its boundary, applies the same delta to `pos` so the
 * `pos - target` view direction does not unexpectedly rotate; when panning
 * pushes `pos` into a horizontal eye wall, pulls `target` smoothly to keep
 * the pan offset intact. Pure orbit and zoom leave `target` anchored.
 */
export function enforceOrbitRegionBounds(pos, target, prevTarget, prevDist, { zSign = -1, bounds = REGION_BOUNDS } = {}) {
  if (!pos || !target) return { adjusted: false, targetClamped: false, eyeClamped: false };
  const postDist = Math.hypot(pos.x - target.x, pos.y - target.y, pos.z - target.z);
  const tShiftX = prevTarget ? target.x - prevTarget.x : 0;
  const tShiftY = prevTarget ? target.y - prevTarget.y : 0;
  const tShiftZ = prevTarget ? target.z - prevTarget.z : 0;
  const isPurePan = prevTarget
    && (tShiftX * tShiftX + tShiftY * tShiftY + tShiftZ * tShiftZ) > 1e-10
    && Math.abs(postDist - prevDist) <= 1e-3 * Math.max(1, prevDist);

  const tRes = clampTargetToRegion(target, { zSign, bounds });
  if (tRes.clamped) {
    pos.x += tRes.dx;
    pos.y += tRes.dy;
    pos.z += tRes.dz;
  }

  const eRes = clampEyeToRegion(pos, { zSign, bounds });
  if (eRes.clamped && isPurePan && (eRes.dx !== 0 || eRes.dz !== 0)) {
    target.x += eRes.dx;
    target.z += eRes.dz;
    const tBack = clampTargetToRegion(target, { zSign, bounds });
    if (tBack.clamped) {
      pos.x += tBack.dx;
      pos.z += tBack.dz;
      clampEyeToRegion(pos, { zSign, bounds });
    }
  }

  return {
    adjusted: tRes.clamped || eRes.clamped,
    targetClamped: tRes.clamped,
    eyeClamped: eRes.clamped,
  };
}
