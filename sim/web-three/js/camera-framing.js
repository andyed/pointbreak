// Camera framing that follows the wave and the land, as pure functions.
//
// Two things the presets could not know when they were authored:
//   * how tall the drawn wave is. The close-up was framed for a ~5 m drawn
//     crest (Second Peak's 1.5 m card at the 3.2x display gain). Since
//     2026-12-10 the default gain is 1, and a month or a day can make the wave
//     a third of the card again, so a fixed 16 m standoff frames a low swell.
//   * that houses would stand on the cliff. The cliff camera's station is
//     12 m inland of the waterline, and the OSM footprints added on
//     2026-11-30 put a house on it at Second Peak: the shot was a wall.

// The drawn crest height the Cover camera's numbers were tuned against.
export const COVER_REF_DRAWN_M = 1.5 * 3.2;
export const COVER_SCALE_MIN = 0.25, COVER_SCALE_MAX = 1.6;

// How much to scale the Cover camera's standoff, eye height and aim height:
// in proportion to the drawn wave, so the wave fills the same share of the
// frame at any size. Clamped: below a quarter the lens would be in the water,
// above 1.6 the shot stops being a close-up.
export function coverScale(H0, vis) {
  const drawn = (Number.isFinite(H0) ? H0 : 1.5) * (Number.isFinite(vis) && vis > 0 ? vis : 1);
  return Math.min(COVER_SCALE_MAX, Math.max(COVER_SCALE_MIN, drawn / COVER_REF_DRAWN_M));
}

// Even-odd point in polygon; ring is [[x, z], ...].
export function pointInRing(ring, x, z) {
  let inside = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [xi, zi] = ring[i], [xj, zj] = ring[j];
    if ((zi > z) !== (zj > z) && x < (xj - xi) * (z - zi) / (zj - zi) + xi) inside = !inside;
  }
  return inside;
}

// Is (x, z) inside any footprint, or within `margin` metres of one? `boxes`
// are the rings' bounds [x0, z0, x1, z1], for a cheap reject.
export function blockedByRings(rings, boxes, x, z, margin = 0) {
  for (let k = 0; k < rings.length; k++) {
    const b = boxes[k];
    if (x < b[0] - margin || x > b[2] + margin || z < b[1] - margin || z > b[3] + margin) continue;
    if (pointInRing(rings[k], x, z)) return true;
    if (margin > 0) {
      for (let a = 0; a < 8; a++) {
        const th = a * Math.PI / 4;
        if (pointInRing(rings[k], x + margin * Math.cos(th), z + margin * Math.sin(th))) return true;
      }
    }
  }
  return false;
}

// Where the cliff camera stands. (x, z) is the authored station on the cliff
// top, `elev` its ground height above the water. Stage z is landward, so the
// sea is toward -z.
//
// The authored station is kept when it is clear of buildings AND nothing
// stands between it and the sea. Otherwise the camera goes to the cliff edge:
// the most seaward ground still at cliff-top height, `back` metres in from the
// drop, at this station or the nearest one alongshore that is clear. At the
// edge there is no house in front of the lens by construction. A first cut
// only stepped out of the footprint and left a wall across the frame at three
// of seven breaks (renders, 2026-12-10).
//
// `blocked(x, z)` and `ground(x, z)` (metres above the water) are injected.
// Returns { x, z, elev, moved } and never throws; with nowhere clear inside
// `reach` it returns the original point, moved: false.
export function clearStation(x, z, elev, {
  blocked, ground, reach = 60, step = 4, minElev = 1.5, maxDrop = 4, back = 2, sight = 40, scan = 80,
} = {}) {
  if (!blocked) return { x, z, elev, moved: false };
  const floor = Math.max(minElev, elev - maxDrop);
  const onTop = (cx, cz) => {
    const e = ground ? ground(cx, cz) : elev;
    return Number.isFinite(e) && e >= floor;
  };
  // Clear where it stands, and clear to seaward for as long as it is still land.
  const open = (cx, cz) => {
    if (blocked(cx, cz)) return false;
    for (let d = 4; d <= sight; d += 4) {
      if (!onTop(cx, cz - d)) break;
      if (blocked(cx, cz - d)) return false;
    }
    return true;
  };
  if (open(x, z)) return { x, z, elev, moved: false };
  for (let r = 0; r <= reach; r += step) {
    for (const dx of r === 0 ? [0] : [r, -r]) {
      const cx = x + dx;
      if (!onTop(cx, z)) continue;
      let edge = z;
      for (let d = 1; d <= scan && onTop(cx, z - d); d++) edge = z - d;
      const cz = Math.min(z, edge + back);
      if (!blocked(cx, cz)) {
        return { x: cx, z: cz, elev: ground ? ground(cx, cz) : elev, moved: true };
      }
    }
  }
  return { x, z, elev, moved: false };
}
