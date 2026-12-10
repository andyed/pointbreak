// Touch and pointer gestures for the screensaver, as a pure tracker.
//
// Three things a hand can mean, and they must not be confused:
//   * a tap (or a mouse click) leaves the screensaver;
//   * a sideways swipe steps to the next or previous break;
//   * two fingers pinching zoom the tour's lens.
// The donor's rule (mavericks src/waveTour.js pinchTracker) is kept: once a
// second finger has touched, nothing in that gesture is a tap, even after one
// finger lifts.
//
// No DOM here. Feed it pointer ids, positions in CSS pixels and times in ms;
// it returns what the gesture meant, or null.

export const TAP_MAX_PX = 12;         // a finger that moved less than this did not swipe
export const TAP_MAX_MS = 600;        // and one held longer than this did not tap
export const SWIPE_MIN_PX = 56;       // sideways travel that counts as a swipe
export const SWIPE_MAX_MS = 900;
export const SWIPE_SLOPE = 0.6;       // at most this much vertical per horizontal

export function createGestureTracker() {
  const pts = new Map();              // id -> { x0, y0, t0, x, y }
  let multi = false;                  // a second finger touched during this gesture
  let moved = false;                  // a single finger travelled past the tap radius
  let spread = null;

  const spreadNow = () => {
    if (pts.size < 2) return null;
    const [a, b] = [...pts.values()];
    return Math.hypot(a.x - b.x, a.y - b.y);
  };

  return {
    get active() { return pts.size; },

    down(id, x, y, t) {
      if (pts.size === 0) { multi = false; moved = false; }
      pts.set(id, { x0: x, y0: y, t0: t, x, y });
      if (pts.size > 1) multi = true;
      spread = spreadNow();
      return null;
    },

    // Returns { type: 'pinch', factor } while two fingers move, else null.
    // factor > 1 means the fingers moved apart: zoom in.
    move(id, x, y) {
      const p = pts.get(id);
      if (!p) return null;
      p.x = x; p.y = y;
      if (Math.hypot(x - p.x0, y - p.y0) > TAP_MAX_PX) moved = true;
      const now = spreadNow();
      const was = spread;
      spread = now;
      if (now !== null && was !== null && was > 1 && Number.isFinite(now / was)) {
        return { type: 'pinch', factor: now / was };
      }
      return null;
    },

    // Returns { type: 'tap' }, { type: 'swipe', dir } or null. dir is +1 for a
    // swipe to the left (the next break slides in from the right), -1 for a
    // swipe to the right.
    up(id, x, y, t) {
      const p = pts.get(id);
      if (!p) return null;
      pts.delete(id);
      spread = spreadNow();
      if (pts.size > 0 || multi) return null;      // part of a pinch: not a tap, not a swipe
      const dx = x - p.x0, dy = y - p.y0, dt = t - p.t0;
      if (!Number.isFinite(dx + dy + dt)) return null;
      if (Math.abs(dx) >= SWIPE_MIN_PX && Math.abs(dy) <= SWIPE_SLOPE*Math.abs(dx) && dt <= SWIPE_MAX_MS) {
        return { type: 'swipe', dir: dx < 0 ? 1 : -1 };
      }
      if (!moved && Math.hypot(dx, dy) <= TAP_MAX_PX && dt <= TAP_MAX_MS) return { type: 'tap' };
      return null;                                  // a drag, a long press: nothing
    },

    cancel(id) {
      pts.delete(id);
      spread = spreadNow();
      if (pts.size === 0) { multi = false; moved = false; }
    },
  };
}
