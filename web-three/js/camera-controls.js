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
export const ORBIT_MAX_DISTANCE = 2200;
export const ORBIT_MAX_POLAR_ABOVE = Math.PI * 0.495;
export const ORBIT_MAX_POLAR_COVER = Math.PI * 0.65;
export const ORBIT_MAX_POLAR_UNDER = Math.PI * 0.96;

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
export function clearOrbitMomentum(controls) {
  if (!controls) return;
  const pos = controls.object.position.clone();
  const tgt = controls.target.clone();
  const wasDamping = controls.enableDamping;
  controls.enableDamping = false;
  controls.update();
  controls.enableDamping = wasDamping;
  controls.object.position.copy(pos);
  controls.target.copy(tgt);
  controls.update();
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
