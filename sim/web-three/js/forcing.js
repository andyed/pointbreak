// Equivalent deep-water forcing for the renderer’s derived oceans.
//
// `u_H0` is declared deep-water and the shared GLSL re-shoals it with
// `shoalingKsAt(h)` = sqrt(cg0/cg(h)) at every station. CDIP MOP SC116
// `waveHs` is already at the MOP prediction site, 15.03 m (metaWaterDepth in
// both SC116 files), so feeding it straight into `u_H0` — which is what
// the legacy `#day=live` path does — shoals it twice: the drawn height at
// every depth is Hs*Ks(h) instead of Hs*Ks(h)/Ks(15.03). The month table has
// the same defect with a different sign convention: pp_monthly_ocean.js was
// divided by a SHALLOW-water Ks (0.9759 at 14.8 s) that the shader no longer
// uses (finite-depth cg since commit 09c7f4a).
//
// The correction is the coastal-engineering "equivalent deep-water height":
//
//     H0' = Hs_site / Ks(T, site depth)
//
// Refraction is deliberately NOT divided out: MOP carried the swell through
// it, and the model applies no Kr from deep water on its default path (the
// Psi bake starts at the stated reference depth when #direction= is used).
//
// Twin: scripts/audit_forcing.py deshoal_h0(); tests/deshoal.test.js pins the
// two to 1e-4 through docs/research/assets/forcing-2026-09-23/q1_deshoal.json.
// Flag design and the numbers: docs/research/FORCING_AUDIT_2026-09-23.md.
//
// Renderer opt-in: #deshoal=1. Authored cards and explicit H0 bypass this.
// The script entry point re-exports these functions; there is one JS authority.

import { groupVelocityAt, G } from './dispersion.js';

export const SC116_SITE_DEPTH_M = 15.03;

// shoalingKsAt() in shared/model-glsl.js, unclamped inputs, same clamp.
export function shoalingKs(T, h) {
  const omega = 2 * Math.PI / T;
  const cg0 = G * T / (4 * Math.PI);
  const ks = Math.sqrt(cg0 / groupVelocityAt(omega, h));
  return Math.min(Math.max(ks, 0.7), 2.6);
}

// Equivalent deep-water height for a site Hs at `siteDepthM`. Finite-guarded:
// a NaN Hs or T returns null so a caller can fall back to the raw value.
export function deshoalH0(hsSite, T, siteDepthM = SC116_SITE_DEPTH_M) {
  if (!Number.isFinite(hsSite) || !Number.isFinite(T) || T <= 0
      || !Number.isFinite(siteDepthM) || siteDepthM <= 0) return null;
  const ks = shoalingKs(T, siteDepthM);
  return Number.isFinite(ks) && ks > 0 ? hsSite / ks : null;
}

// Both live and monthly observations enter on the site-Hs axis. The retired
// monthly table also carries its old precomputed H0 for exact default parity.
// `setPeakFactor` (1 by default; LIVE_SET_PEAK_FACTOR = 1.27 on live SC116)
// maps significant wave height Hs onto the shader's set-envelope peak H0.
// Conversion precedes the model's range and peel-floor clamps; the caller can
// therefore disclose both the physical request and what the renderer draws.
export function derivedOceanForcing(hsSite, T, {
  enabled = false, legacyH0 = hsSite, setPeakFactor = 1,
} = {}) {
  if (!Number.isFinite(hsSite) || hsSite < 0 || !Number.isFinite(T) || T <= 0
      || !Number.isFinite(legacyH0) || !Number.isFinite(setPeakFactor) || setPeakFactor <= 0) return null;
  const baseH0 = enabled ? deshoalH0(hsSite, T) : legacyH0;
  if (!Number.isFinite(baseH0)) return null;
  const H0 = baseH0 * setPeakFactor;
  const out = {
    hsSite, T, H0, corrected: enabled,
    Ks: enabled ? shoalingKs(T, SC116_SITE_DEPTH_M) : null,
  };
  if (setPeakFactor !== 1) out.setPeakFactor = setPeakFactor;
  return out;
}

export function describeForcing(forcing, drawnH0) {
  if (!forcing) return '';
  const hasScale = Number.isFinite(forcing.setPeakFactor) && forcing.setPeakFactor !== 1;
  if (forcing.corrected && hasScale) {
    return `Hs(15 m) ${forcing.hsSite.toFixed(2)} m → H₁/₁₀ set H₀ = ${forcing.setPeakFactor.toFixed(2)}·Hs/Ks(${forcing.Ks.toFixed(3)})`
      + ` = ${forcing.H0.toFixed(2)} m · drawn ${drawnH0.toFixed(2)} m`;
  }
  if (forcing.corrected) {
    return `Hs(15 m) ${forcing.hsSite.toFixed(2)} m → H₀ = Hs/Ks(${forcing.Ks.toFixed(3)})`
      + ` = ${forcing.H0.toFixed(2)} m · drawn ${drawnH0.toFixed(2)} m`;
  }
  if (hasScale) {
    return `SC116 Hs ${forcing.hsSite.toFixed(2)} m → H₁/₁₀ set peak H₀ = ${forcing.setPeakFactor.toFixed(2)}·Hs`
      + ` = ${forcing.H0.toFixed(2)} m · drawn ${drawnH0.toFixed(2)} m`;
  }
  return '';
}
