// Persistent world-space ocean foam carpet (adapted from mavericks/src/foam-field.js).
//
// Runs a lightweight 256x256 GPU ping-pong HalfFloat FBO over the active coastal
// stage bounds so breaking whitewater leaves 12-32 s advected foam carpets that
// survive lulls and visibly climb incoming wave faces (webLace + lipClear).
//
// Seek safety: whenever simTime jumps (first frame, #sim=42, setSim(), or any
// spot/tide/ocean state change), the FBO clears and executes 48 deterministic
// 0.5 s steps from simTime - 24.0 up to simTime so #sim=42&speed=0 is bit-
// reproducible across headless captures and live sessions.

import * as THREE from 'three';
import { MODEL_GLSL } from '../../shared/model-glsl.js';
import { compileFor } from './compile.js';

export const FOAM_FIELD_SIZE = 256;
// Bounds cover the entire 600x500 m core grid and every mapped spot's
// breakLine (down to -242 m at Sewers) and shoreline (up to +315 m at Sewers)
// with generous border margin for the 8% edge taper.
export const FOAM_FIELD_BOUNDS = Object.freeze([-420, -340, 840, 680]);
export const FOAM_PREWARM_STEPS = 48;
export const FOAM_PREWARM_DT = 0.5;

const FOAM_PASS_VERT = `
varying vec2 vUv;
void main() {
  vUv = position.xy * 0.5 + 0.5;
  gl_Position = vec4(position.xy, 0.0, 1.0);
}
`;

const FOAM_CLEAR_FRAG = `
void main() {
  gl_FragColor = vec4(0.0, 0.0, 0.0, 1.0);
}
`;

export const FOAM_STEP_FRAG = `
precision highp float;
varying vec2 vUv;
uniform sampler2D u_ffPrev;
uniform vec4 u_ffBounds; // xMin, zMin, width, depth
uniform float u_ffTime;
uniform float u_ffDt;
${MODEL_GLSL}

void main() {
  vec2 xz = u_ffBounds.xy + vUv * u_ffBounds.zw;
  float t = u_ffTime;
  float dt = max(u_ffDt, 0.0);

  // Smooth fade to zero near the FBO border so ClampToEdge never smears an edge.
  float ffBorder = smoothstep(0.0, 0.06, vUv.x) * smoothstep(1.0, 0.94, vUv.x)
                 * smoothstep(0.0, 0.06, vUv.y) * smoothstep(1.0, 0.94, vUv.y);
  if (ffBorder <= 0.001) {
    gl_FragColor = vec4(0.0, 0.0, 0.0, 1.0);
    return;
  }

  // Local propagation direction from the warped wave phase (wavePhaseAt).
  float e = 2.0;
  vec2 pg = vec2(
    wavePhaseAt(xz + vec2(e, 0.0), t) - wavePhaseAt(xz - vec2(e, 0.0), t),
    wavePhaseAt(xz + vec2(0.0, e), t) - wavePhaseAt(xz - vec2(0.0, e), t)
  ) / (2.0 * e);
  vec2 waveDir = length(pg) > 1e-4 ? normalize(pg) : vec2(0.0, 1.0);
  vec2 alongDir = vec2(waveDir.y, -waveDir.x);

  float lift = setupLiftM(xz, t);
  float rawDep = mix(99.0, waterDepthM(xz), u_depthMix) + lift;
  float dep = modelDepthM(xz) + lift;

  // Read energy at current cell to scale advection and decay rate.
  vec4 curSample = texture2D(u_ffPrev, vUv);
  float prevE = curSample.b;
  float w = 2.0 * PI / max(u_T, 1.0);
  float theta = w * t - wavePhaseAt(xz, t);
  float borePush = smoothstep(-0.30, 0.80, cos(theta));
  float shoreBrake = smoothstep(0.15, 1.25, rawDep);
  float undertow = -0.28 * (1.0 - borePush) * smoothstep(0.9, 3.6, rawDep);
  float backwash = -0.50 * (1.0 - smoothstep(0.15, 0.90, rawDep)) * (1.0 - borePush);

  // Shoreward bore transport (~1.2-2.8 m/s in active surf, gentle drift in lulls).
  float driftSpeed = (0.75 + 1.50 * prevE * borePush + 0.45 * curSample.r) * shoreBrake + undertow + backwash;
  float alongSpeed = 0.28 * (0.25 + 0.75 * prevE) * shoreBrake;
  vec2 vel = waveDir * driftSpeed + alongDir * alongSpeed;

  vec2 prevUV = vUv - (vel * dt) / max(u_ffBounds.zw, vec2(1.0));
  vec3 prev = vec3(0.0);
  if (all(greaterThanEqual(prevUV, vec2(0.0))) && all(lessThanEqual(prevUV, vec2(1.0)))) {
    prev = texture2D(u_ffPrev, prevUV).rgb;
  }

  // Energy-dependent exponential decay (mavericks dual-tau fresh/web decay).
  float freshTau = 3.8 + 4.2 * prev.b;
  float webTau   = 12.0 + 20.0 * prev.b;
  float nf   = prev.r * exp(-dt / freshTau);
  float nweb = max(prev.g, prev.r * 0.86) * exp(-dt / webTau);
  float ne   = prev.b * exp(-dt / (webTau * 1.35));

  // Inject breaking activity from MODEL_GLSL authority (impact, bore, inner re-breaking).
  float x = xz.x;
  float z = xz.y;
  float zb = breakLine(x);
  float reef = reefWindow(x);
  float mask = breakMask(x);
  float inside = smoothstep(-6.0, 14.0, z - zb);

  float Ks = shoalingKsAt(dep);
  float Heff = u_H0 * shelterAt(x);
  float Hsh = Heff * Ks;
  float Hlim = GAMMA * dep;
  float excess = Hsh / max(Hlim, 0.05);
  float gate = smoothstep(0.90, 1.25, excess);
  float brkW = mix(reef * mask, max(reef * mask, gate), u_depthMix);
  float brk = inside * brkW;

  float env = setEnvAt(xz, t);
  float env2 = env * env;
  vec4 life = breakerLifecycleAtX(x, t);
  float frontWidth = (2.8 + 0.90 * life.x) * max(u_frontW, 0.05);
  float frontBand = exp(-0.5 * pow((z - life.y) / frontWidth, 2.0));
  float impactBand = frontBand * life.z;
  float boreBand = frontBand * life.w;

  // Passing inner-surf crests re-break over shallow reef and replenish the foam carpet.
  float crestPass = smoothstep(0.50, 0.96, cos(theta));
  float reBrk = smoothstep(1.00, 1.32, excess) * brk;
  float sizeAmp = foamSizeAt(x);
  float wetGate = mix(1.0, smoothstep(0.15, 0.55, rawDep), u_depthMix);
  float dryDecay = mix(0.25, 1.0, wetGate);

  float boreDissip = crestPass * max(reBrk * 0.72, brk * reef * 0.52) * env * sizeAmp;
  float activeBreak = clamp((1.35 * impactBand + 0.95 * boreBand + boreDissip) * wetGate, 0.0, 1.0);
  float webSeed = clamp((0.88 * impactBand + 0.82 * boreBand + 0.85 * boreDissip + 0.22 * brk * env2 * sizeAmp) * wetGate, 0.0, 1.0);
  float waveEnergy = clamp(smoothstep(0.45, 2.40, Heff) * (0.35 + 0.65 * env), 0.12, 1.0) * step(0.05, activeBreak + webSeed);

  nf   = clamp(max(nf * dryDecay, activeBreak) * ffBorder, 0.0, 1.0);
  nweb = clamp(max(nweb * dryDecay, webSeed) * ffBorder, 0.0, 1.0);
  ne   = clamp(max(ne * dryDecay, waveEnergy * ffBorder), 0.0, 1.0);

  if (!(nf == nf)) nf = 0.0;
  if (!(nweb == nweb)) nweb = 0.0;
  if (!(ne == ne)) ne = 0.0;

  gl_FragColor = vec4(nf, nweb, ne, 1.0);
}
`;

export function buildFoamFieldConfigKey(uniforms) {
  const u = uniforms || {};
  const g = (k, d = 0) => u[k]?.value ?? d;
  const cf = u.u_contourFit?.value;
  return [
    g('u_T', 14).toFixed(3),
    g('u_H0', 1.5).toFixed(3),
    g('u_alpha', 0.7).toFixed(4),
    g('u_xi', 0.65).toFixed(3),
    g('u_sections', 0.15).toFixed(3),
    g('u_dF', 0.006).toFixed(5),
    g('u_waterLevel', 0).toFixed(3),
    g('u_bedShape', 0),
    g('u_geoMix', 1),
    g('u_depthMix', 1),
    g('u_breakMix', 1),
    g('u_psiMix', 1),
    g('u_shelterMix', 1),
    g('u_aframe', 0),
    g('u_crestWarp', 1).toFixed(3),
    g('u_vis', 1).toFixed(3),
    (cf?.x ?? 0).toFixed(7),
    (cf?.y ?? 0).toFixed(9),
  ].join('|');
}

export function createFoamField(renderer, sharedUniforms, defines = {}, {
  size = FOAM_FIELD_SIZE,
  bounds = FOAM_FIELD_BOUNDS,
} = {}) {
  const makeTarget = () => new THREE.WebGLRenderTarget(size, size, {
    type: THREE.HalfFloatType,
    format: THREE.RGBAFormat,
    depthBuffer: false,
    stencilBuffer: false,
    minFilter: THREE.LinearFilter,
    magFilter: THREE.LinearFilter,
    wrapS: THREE.ClampToEdgeWrapping,
    wrapT: THREE.ClampToEdgeWrapping,
  });

  const ping = [makeTarget(), makeTarget()];
  let readIdx = 0;

  const boundsVec = new THREE.Vector4(bounds[0], bounds[1], bounds[2], bounds[3]);
  const ffPrevUniform = { value: ping[0].texture };
  const ffTimeUniform = { value: 0 };
  const ffDtUniform = { value: FOAM_PREWARM_DT };
  const ffBoundsUniform = { value: boundsVec };

  const stepMaterial = new THREE.ShaderMaterial({
    uniforms: Object.assign({
      u_ffPrev: ffPrevUniform,
      u_ffBounds: ffBoundsUniform,
      u_ffTime: ffTimeUniform,
      u_ffDt: ffDtUniform,
    }, sharedUniforms),
    defines: Object.assign({}, defines),
    vertexShader: FOAM_PASS_VERT,
    fragmentShader: FOAM_STEP_FRAG,
    depthTest: false,
    depthWrite: false,
  });

  const clearMaterial = new THREE.ShaderMaterial({
    vertexShader: FOAM_PASS_VERT,
    fragmentShader: FOAM_CLEAR_FRAG,
    depthTest: false,
    depthWrite: false,
  });

  const passScene = new THREE.Scene();
  const passCamera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), clearMaterial);
  quad.frustumCulled = false;
  passScene.add(quad);

  let lastT = null;
  let lastConfigKey = null;
  let prewarmCount = 0;
  let stepCount = 0;

  function renderPass(material, target) {
    quad.material = material;
    renderer.setRenderTarget(target);
    renderer.render(passScene, passCamera);
  }

  function clearTargets() {
    renderPass(clearMaterial, ping[0]);
    renderPass(clearMaterial, ping[1]);
    readIdx = 0;
  }

  {
    const prevTarget = renderer.getRenderTarget();
    clearTargets();
    renderer.setRenderTarget(prevTarget);
  }

  // Resolves once the step pass can draw without stalling (compile.js).
  function compile() {
    quad.material = stepMaterial;
    return compileFor(renderer, passScene, passCamera, ping[0]);
  }

  function stepOnce(tStep, dt) {
    const writeIdx = 1 - readIdx;
    ffPrevUniform.value = ping[readIdx].texture;
    ffTimeUniform.value = tStep;
    ffDtUniform.value = dt;
    renderPass(stepMaterial, ping[writeIdx]);
    readIdx = writeIdx;
    stepCount++;
  }

  function update(simTime) {
    if (!Number.isFinite(simTime)) return ping[readIdx].texture;

    const cfgKey = buildFoamFieldConfigKey(sharedUniforms);
    const cfgChanged = cfgKey !== lastConfigKey;
    const jumped = lastT === null || simTime < lastT - 1e-4 || simTime - lastT > 0.5;

    if (cfgChanged || jumped) {
      const prevTarget = renderer.getRenderTarget();
      clearTargets();
      for (let k = 0; k < FOAM_PREWARM_STEPS; k++) {
        const tStep = simTime - (FOAM_PREWARM_STEPS - 1 - k) * FOAM_PREWARM_DT;
        stepOnce(tStep, FOAM_PREWARM_DT);
      }
      renderer.setRenderTarget(prevTarget);
      lastT = simTime;
      lastConfigKey = cfgKey;
      prewarmCount++;
      return ping[readIdx].texture;
    }

    const dt = simTime - lastT;
    if (dt <= 1e-6) {
      return ping[readIdx].texture;
    }

    const prevTarget = renderer.getRenderTarget();
    const subSteps = dt > 0.15 ? Math.ceil(dt / 0.15) : 1;
    const subDt = dt / subSteps;
    for (let s = 1; s <= subSteps; s++) {
      stepOnce(lastT + s * subDt, subDt);
    }
    renderer.setRenderTarget(prevTarget);
    lastT = simTime;
    return ping[readIdx].texture;
  }

  function reset() {
    lastT = null;
    lastConfigKey = null;
  }

  function dispose() {
    ping[0].dispose();
    ping[1].dispose();
    stepMaterial.dispose();
    clearMaterial.dispose();
    quad.geometry.dispose();
  }

  return {
    get texture() { return ping[readIdx].texture; },
    bounds: boundsVec,
    compile,
    update,
    reset,
    dispose,
    stats: () => ({
      size,
      bounds: boundsVec.toArray(),
      lastT,
      prewarmCount,
      stepCount,
    }),
  };
}
