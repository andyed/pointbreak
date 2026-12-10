// 10-component directional Gerstner (2nd-order Eulerian trochoid) open-ocean sea.
// Backported from mavericks/src/water.js (commit e428339): replaces flat single-train
// ocean motion between sets with multi-directional groundswell, oblique cross-swell
// (diamond interference), and directional wind-sea chop at seeded phases.
//
// Each component sharpens crests and flattens troughs via
//   u + s * (u * u - 0.5)   (exact zero-mean trochoid for u = sin(theta))
// Wavelengths span ~157 m down to ~22 m; RMS is ~0.18 m, typical peaks ~0.45-0.58 m.
// GERSTNER_SEA_GLSL is generated directly from OCEAN_WAVES so CPU and GPU stay
// bit-for-bit aligned and vertex normals are computed analytically in one pass.

export const OCEAN_WAVES = Object.freeze([
  // Primary groundswell (+z shoreward, slight directional spread)
  { a: 0.175, kx:  0.0110, kz: 0.0520, w: 0.92, phi: 0.42, s: 0.28 },
  { a: 0.115, kx: -0.0082, kz: 0.0392, w: 0.68, phi: 1.93, s: 0.26 },
  { a: 0.082, kx:  0.0269, kz: 0.0782, w: 0.98, phi: 4.17, s: 0.30 },
  // Secondary cross-swell (oblique trains creating diamond interference)
  { a: 0.074, kx: -0.0410, kz: 0.0870, w: 1.37, phi: 1.30, s: 0.28 },
  { a: 0.052, kx:  0.0808, kz: 0.0837, w: 1.18, phi: 5.29, s: 0.32 },
  { a: 0.040, kx: -0.1151, kz: 0.0900, w: 1.32, phi: 0.87, s: 0.32 },
  // Directional wind sea / chop (steeper crests, broader spread)
  { a: 0.032, kx:  0.1541, kz: 0.0819, w: 1.56, phi: 3.44, s: 0.36 },
  { a: 0.025, kx: -0.0824, kz: 0.1852, w: 1.72, phi: 1.22, s: 0.36 },
  { a: 0.020, kx:  0.1488, kz: 0.1904, w: 1.94, phi: 4.86, s: 0.38 },
  { a: 0.015, kx: -0.2648, kz: 0.1070, w: 2.18, phi: 2.15, s: 0.38 },
].map(Object.freeze));

const OW_N = OCEAN_WAVES.length;
const OW_A = new Float64Array(OW_N);
const OW_KX = new Float64Array(OW_N);
const OW_KZ = new Float64Array(OW_N);
const OW_W = new Float64Array(OW_N);
const OW_PHI = new Float64Array(OW_N);
const OW_S = new Float64Array(OW_N);
for (let i = 0; i < OW_N; i++) {
  const c = OCEAN_WAVES[i];
  OW_A[i] = c.a; OW_KX[i] = c.kx; OW_KZ[i] = c.kz;
  OW_W[i] = c.w; OW_PHI[i] = c.phi; OW_S[i] = c.s;
}

export function gerstnerSeaY(x, z, t) {
  if (!Number.isFinite(x) || !Number.isFinite(z) || !Number.isFinite(t)) return 0;
  let y = 0;
  for (let i = 0; i < OW_N; i++) {
    const u = Math.sin(OW_KX[i] * x + OW_KZ[i] * z - OW_W[i] * t + OW_PHI[i]);
    y += OW_A[i] * (u + OW_S[i] * (u * u - 0.5));
  }
  return y;
}

export function gerstnerSeaGradY(x, z, t) {
  if (!Number.isFinite(x) || !Number.isFinite(z) || !Number.isFinite(t)) {
    return { gx: 0, gz: 0, y: 0 };
  }
  let y = 0, gx = 0, gz = 0;
  for (let i = 0; i < OW_N; i++) {
    const th = OW_KX[i] * x + OW_KZ[i] * z - OW_W[i] * t + OW_PHI[i];
    const u = Math.sin(th);
    y += OW_A[i] * (u + OW_S[i] * (u * u - 0.5));
    const d = OW_A[i] * Math.cos(th) * (1 + 2 * OW_S[i] * u);
    gx += OW_KX[i] * d;
    gz += OW_KZ[i] * d;
  }
  return { gx, gz, y };
}

const glslFloat = (n) => (Number.isInteger(n) ? `${n}.0` : `${n}`);

const SEA_Y_TERMS = OCEAN_WAVES.map(
  ({ a, kx, kz, w, phi, s }) =>
    `  u = sin(${glslFloat(kx)} * p.x + ${glslFloat(kz)} * p.y - ${glslFloat(w)} * t + ${glslFloat(phi)});\n`
    + `  y += ${glslFloat(a)} * (u + ${glslFloat(s)} * (u * u - 0.5));`
).join('\n');

const SEA_GRAD_TERMS = OCEAN_WAVES.map(
  ({ a, kx, kz, w, phi, s }) =>
    `  th = ${glslFloat(kx)} * p.x + ${glslFloat(kz)} * p.y - ${glslFloat(w)} * t + ${glslFloat(phi)};\n`
    + `  u = sin(th);\n`
    + `  y += ${glslFloat(a)} * (u + ${glslFloat(s)} * (u * u - 0.5));\n`
    + `  d = ${glslFloat(a)} * cos(th) * (1.0 + ${glslFloat(+(2 * s).toFixed(4))} * u);\n`
    + `  gx += ${glslFloat(kx)} * d;\n`
    + `  gz += ${glslFloat(kz)} * d;`
).join('\n');

export const GERSTNER_SEA_GLSL = `
float gerstnerSeaY(vec2 p, float t) {
  float y = 0.0;
  float u;
${SEA_Y_TERMS}
  return y;
}
vec3 gerstnerSeaGradY(vec2 p, float t) {
  float y = 0.0;
  float gx = 0.0;
  float gz = 0.0;
  float th, u, d;
${SEA_GRAD_TERMS}
  return vec3(gx, gz, y);
}
`;
