// How high the drawn water stands at the camera.
//
// The CPU twin (model-js.js oceanH) is up to 1.7 m off the water the GPU draws
// at the Cover camera's eye (rms 0.3-0.6 m, 2026-12-26), and that camera
// floats 0.5 m up. So the height comes from the GPU (camera-query.js).
//
// The CPU height still serves until a reading lands, and wherever a reading
// does not apply: over land, or after a jump in time, place or configuration.
// Going from one to the other is eased, because the Cover camera floats on it.

export const CAMERA_WATER = {
  nearM: 8,      // ask the GPU only this close to the surface, where it decides something
  movedM: 1.5,   // a reading serves an eye this close to where it was taken, in plan
  offM: 0.5,     // the drawn point must stand this close to the asked one
  jumpM: 10,     // the eye was put somewhere else, not moved there
  jumpS: 1,      // and the same for the sim clock
  easeMs: 400,
  renewS: 0.2,   // ask again once this much of a reading is used up...
  renewM: 0.5,   // ...or the eye has moved this far; a read can stall a busy GPU
};

// The height at `time` from a strip of moments, or null where it says nothing.
export function stripHeight(strip, x, z, time, key, limits = CAMERA_WATER) {
  if (!strip || strip.key !== key || strip.land) return null;
  if (!(Math.hypot(strip.x - x, strip.z - z) <= limits.movedM)) return null;
  const at = (time - strip.time) / strip.step, last = strip.y.length - 1;
  if (!(at >= -1e-6 && at <= last + 1e-6)) return null;
  const i = Math.min(Math.max(Math.floor(at), 0), last - 1), f = Math.min(Math.max(at - i, 0), 1);
  if (!(Math.max(strip.off[i], strip.off[i + 1]) <= limits.offM)) return null;
  const y = strip.y[i] + (strip.y[i + 1] - strip.y[i]) * f;
  return Number.isFinite(y) ? y : null;
}

export function makeCameraWater(query, cpuHeight, limits = CAMERA_WATER) {
  // diff: GPU minus CPU at the last good reading; weight: how much of it is in
  let diff = 0, weight = 0, last = null;
  const jumped = (x, z, time, key) => !last || last.key !== key || Math.abs(time - last.time) > limits.jumpS
    || Math.hypot(x - last.x, z - last.z) > limits.jumpM;
  const nearby = (y, cpu) => Math.abs(y - cpu) <= limits.nearM;

  // Any number of times a frame, wherever the eye is on its way through it.
  function heightAt(x, y, z, time, key) {
    const cpu = cpuHeight(x, z, time);
    if (!Number.isFinite(cpu) || weight === 0 || jumped(x, z, time, key)) return cpu;
    const gpu = nearby(y, cpu) ? stripHeight(query.latest(), x, z, time, key, limits) : null;
    return cpu + weight * (gpu === null ? diff : gpu - cpu);
  }

  // Once a frame, where the eye ended up: asks for the next reading there.
  function update(x, y, z, time, key, now = performance.now()) {
    const cpu = cpuHeight(x, z, time);
    if (!Number.isFinite(cpu)) return;
    if (jumped(x, z, time, key)) { weight = 0; diff = 0; last = { now }; }
    const step = Math.max(now - last.now, 0) / limits.easeMs;
    last = { x, z, time, key, now };
    const gpu = nearby(y, cpu) ? stripHeight(query.latest(), x, z, time, key, limits) : null;
    if (gpu === null) weight = Math.max(weight - step, 0);
    else { diff = gpu - cpu; weight = Math.min(weight + step, 1); }
    if (!nearby(y, cpu)) return;
    const have = query.latest();
    const fresh = gpu !== null && time - have.time < limits.renewS
      && Math.hypot(have.x - x, have.z - z) < limits.renewM;
    if (!fresh) query.ask(x, z, time, key);
  }

  return { heightAt, update, gpuShare: () => weight };
}
