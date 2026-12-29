import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { makeState, applyPreset } from '../shared/params.js';
import { swellPhi } from '../web-three/js/model-js.js';

const model = readFileSync(new URL('../shared/model-glsl.js', import.meta.url), 'utf8');
const shaders = readFileSync(new URL('../web-three/js/shaders.js', import.meta.url), 'utf8');
const main = readFileSync(new URL('../web-three/js/main.js', import.meta.url), 'utf8');
const controls = readFileSync(new URL('../docs/CONTROLS.md', import.meta.url), 'utf8');

function glslConstant(name) {
  const match = model.match(new RegExp(`const float ${name} = ([0-9.]+);`));
  assert.ok(match, `missing GLSL constant ${name}`);
  return Number(match[1]);
}

function modelParams(state) {
  return {
    T: state.T, H0: state.H0, alphaRad: state.alpha*Math.PI/180,
    xi: state.xi, sections: state.sections, dF: state.dF,
    chop: state.chop, aframe: state.aframe, geoMix: state.geoMix,
    contourX2: state.contourX2, contourX3: state.contourX3,
    stageStart: state.stageStart, stageEnd: state.stageEnd, rideOffset: 0,
  };
}

test('breaker consequences share one canonical lifecycle clock', () => {
  assert.match(model, /vec4 breakerLifecycleAtX\(float x, float t\)/);
  assert.match(model, /vec4 life = breakerLifecycleAtX\(x, t\)/);
  assert.match(shaders, /breakerLifecycleAtX\(x0, u_time\)/);
});

test('crest smoothing cannot rejuvenate foam ahead of the zipper', () => {
  // crestClockS deliberately broadens the carrier/residue injection so the
  // surface foam stays attached. The along-line lifecycle is already the
  // causal signed ordering: 0 at the head, increasing behind it, near T ahead
  // of the next head. Wrapping that clock mapped near-T back toward zero and
  // painted bright comet foam on the unbroken side (the chasing-foam defect).
  assert.match(model, /float tSince = crestClockS\(mod\(thetaL, 2\.0\*PI\)\/w\);/);
  assert.match(shaders, /float rawPhaseAge = mod\(wA\*t - phaseHere, 2\.0\*PI\)\/wA;[\s\S]{0,600}?float tSince = crestClockS\(rawPhaseAge\);/);
  assert.match(model, /float cometClk = life\.x;/);
  assert.match(shaders, /float lifeClk = lifeC\.x;/);
  assert.doesNotMatch(model, /crestClockS\(life\.x\)/);
  assert.doesNotMatch(shaders, /crestClockS\(lifeC\.x\)/);
});

test('the crest pocket keeps a compact metric leader without whitening the broad unbroken side', () => {
  // pocket locates the carrier crest and is symmetric by construction. Its
  // broad whitewater stays causal, while the pre-crossing side gets only a
  // wave-scaled leading edge computed in metres from the local phase gradient.
  assert.match(model, /float breakerCausalGate\(float ageS\)[\s\S]{0,180}?1\.0 - smoothstep\(0\.72\*u_T, 0\.90\*u_T, ageS\)/);
  assert.match(model, /float breakerLeadGate\(float ageS, float phaseGrad\)[\s\S]{0,260}?max\(u_T - ageS, 0\.0\) \* w \/ max\(phaseGrad, 1e-3\)[\s\S]{0,120}?0\.12\*LAM/);
  assert.match(model, /float pocketGate = max\(breakerCausalGate\(life\.x\),\s*breakerLeadGate\(life\.x, dSdxLine\)\);/);
  assert.match(model, /float foamPocket = pocket \* pocketGate;/);
  assert.match(model, /float lipFoam = foamPocket \*/);
  assert.match(shaders, /float pocketGateF = max\(breakerCausalGate\(lifeC\.x\),\s*breakerLeadGate\(lifeC\.x, dSdxC\)\);/);
  assert.match(shaders, /float foamPocketF = vPocket \* pocketGateF;/);
  assert.match(shaders, /clamp\(foamPocketF\*1\.5, 0\.0, 1\.0\)/);
  assert.match(shaders, /clamp\(foamPocketF\*1\.4, 0\.0, 1\.0\)/);
});

test('structural pocket is compact and legacy remains reversible', () => {
  // Structural pins, not literal ones: the bell must stay a compact Gaussian
  // whose footprint is scaled by pockS (H_eff coupling, 2026-08-14), and the
  // coupling must stay clamped and gated on u_depthMix*u_pockSize. The tuned
  // numbers themselves are free to move without failing the suite.
  assert.match(model, /2\.0\*\([\d.]+\*pockS\)\*\([\d.]+\*pockS\)/);
  assert.match(model, /clamp\(u_H0\*shelterAt\(x\)\/[\d.]+, [\d.]+, [\d.]+\), u_depthMix\*u_pockSize/);
  assert.match(model, /mix\(pocketLegacy, pocketCompact, clamp\(u_breakShape/);
  assert.match(main, /h\.get\('shape'\) === 'legacy'/);
  assert.match(main, /setBreakerShape/);
});

test('field-fidelity full look replaces the detached fold with a connected hinge', () => {
  // Structural claims only: the connected look must temper apparent steepness,
  // cap S below the fold threshold, and shrink lip throw/drop — which exact
  // numbers do that is tuning, and a retune must not fail the suite.
  assert.match(shaders, /uniform float u_fidelityLook;/);
  // 2026-08-25: the base strength is u_sApp (#sapp=, unbundled from the full
  // look so the approach calibration can be judged alone); the full arm's own
  // constant still wins through the same mix, so the structural claim — the
  // connected look tempers the approach — is unchanged.
  assert.match(shaders, /float Sapp\s+= mix\(u_sApp, [\d.]+, connectedLook\) \* steep/);
  assert.match(main, /u_sApp:\s+\{ value: 0\.22 \}/);
  assert.match(main, /h\.has\('sapp'\)/);
  assert.match(shaders, /if \(connectedLook > 0\.5\) S = min\(S, [\d.]+\)/);
  // throwMag is a uniform branch since the 2026-08-22 cusp-length re-form
  // (#throwlen), so — exactly like dropMag below — the claim is made once per
  // arm: BOTH must still shrink with the connected look, whichever length the
  // throw is measured in. Structural, not tuned.
  assert.match(shaders, /throwMag = mix\(THROW_FRAC, THROW_FRAC_FULL, connectedLook\)/);
  assert.match(shaders, /throwMag = mix\([\d.]+, [\d.]+, connectedLook\)/);
  // dropMag is a uniform branch since the 2026-08-18 re-scope (#drop=legacy),
  // so the claim is made once per arm: BOTH must still shrink with the
  // connected look. Same structural-not-tuned rule as the rest of this test.
  assert.match(shaders, /dropMag = mix\([\d.]+, [\d.]+, connectedLook\)/);
  assert.match(shaders, /dropMag = clamp\(mix\([\d.]+, [\d.]+, connectedLook\)/);
  assert.match(shaders, /float pocketSteepGate = mix/);
  assert.match(shaders, /if \(fullLook > 0\.5 && !gl_FrontFacing\) discard/);
  assert.match(shaders, /float facePocket = fullLook \* steepF/);
  assert.match(shaders, /float connectedLip = max\(vPocket/);
});

test('the judged breaker-anatomy bundle ships together and remains revertible', () => {
  assert.match(main, /u_lipAer:\s+\{ value: 1 \}/);
  assert.match(main, /u_curl:\s+\{ value: 1 \}/);
  assert.match(main, /u_onset:\s+\{ value: 1 \}/);
  assert.match(main, /curtainMesh\.visible = true/);

  assert.match(main, /h\.get\('lip'\) === '0'[\s\S]{0,80}?u_lipAer\.value = 0/);
  assert.match(main, /h\.get\('curl'\) === '0'[\s\S]{0,80}?u_curl\.value = 0/);
  assert.match(main, /h\.get\('onset'\) === '0'[\s\S]{0,80}?u_onset\.value = 0/);
  assert.match(main, /h\.get\('curtain'\) === '0'[\s\S]{0,80}?curtainMesh\.visible = false/);
});

test('the curl accelerates into impact and releases into the shipped crash', () => {
  // A curl is an event, not a held deformation: zero angular velocity at
  // onset, convex growth into the shared impact time, then a rapid release.
  assert.match(model, /float breakerCurlCycle\(float ageS\)[\s\S]{0,360}?float accelerate = u\*u;[\s\S]{0,220}?CRASH_PEAK_S \+ 1\.5\*CRASH_SIGMA_S[\s\S]{0,120}?return accelerate\*release;/);
  assert.match(shaders, /bendOnset = aheadCut \* breakerCurlCycle\(ageB\);/);
  assert.doesNotMatch(shaders, /bendOnset = aheadCut \* smoothstep/);

  // Impact is a handoff: the burst begins while the bend releases, and the
  // airborne pass no longer launches droplets before impact on the live arm.
  assert.match(model, /float crashRelease = smoothstep\(CRASH_PEAK_S,\s*CRASH_PEAK_S \+ CRASH_SIGMA_S, life\.x\);/);
  assert.match(model, /float crashAmp = u_splash[\s\S]{0,260}?impactAgeS \* crashRelease;/);
  assert.match(shaders, /float delayCrash\s*= CRASH_PEAK_S \+ CRASH_SIGMA_S\*h1;/);
  assert.match(shaders, /mix\(delayLegacy, delayCrash, step\(0\.001, u_splash\)\)/);
  assert.match(main, /u_splash:\s+\{ value: 1 \}/);
  assert.match(main, /v >= 0 && v <= 3/);
});

test('the visible crash is concentrated ballistic spray, never raised water geometry', () => {
  // The crash is split by physical role: the water field retains its connected
  // structural mound, splashBurst paints impact aeration, and SPRAY_VERT owns
  // the vertical mass. Raising either crash signal in h recreates the detached
  // triangular fountain; spreading spray over too long a launch window loses
  // the crash by leaving too little airborne volume at any instant.
  assert.match(model, /h \+= mix\(legacyMound, structuralMound, shape\);/);
  assert.match(model, /float crashAmp\s*= u_splash/);
  assert.match(model, /float splashBurst\s*= crashAmp \* splashBand \* splashRag/);
  assert.match(model, /float splashFoamN = clamp\(splashBurst\//);
  assert.doesNotMatch(model, /h\s*\+=\s*(?:splash|crash)(?:Up|Burst|Lift)\s*;/);

  assert.match(shaders, /float crashMode = step\(0\.001, u_splash\);/);
  // One coordinate system: the shipped surface supplies x/y/z and the
  // ballistic is only a vertical offset. Both ends of the arc are therefore
  // on the wave instead of on an independent still-water datum.
  assert.match(shaders, /vec3 base = surfacePos\(vec2\(x, z\), u_time,[\s\S]{0,130}?vec3 world = base \+ vec3\(0\.0, sprayY, 0\.0\);/);
  assert.doesNotMatch(shaders, /yLipLegacy|yLipCrash|float yLip/);
  // Spray scale and duration both come from the local breaking event. An
  // independent H0*VIS apex and random flight clock imply a new coordinate
  // system and a different gravity for every seed.
  assert.match(shaders, /float breakScale = breakerCeilM\(vec2\(x0, zLaunch\)\);\s*float sprayLift = breakScale\*\(0\.06 \+ 0\.22\*seedY\)/);
  assert.match(shaders, /float v0 = sqrt\(2\.0\*G\*max\(sprayLift, 0\.0\)\);\s*float Tf = 2\.0\*v0\/G;/);
  assert.match(shaders, /float sprayY = max\(v0\*tf - 0\.5\*G\*tf\*tf, 0\.0\);/);
  assert.doesNotMatch(shaders, /float Tf\s*=\s*0\.45 \+ 0\.75\*seedY/);
  // The crash alpha gain is TUNING and is pinned structurally, not by literal.
  const gainOf = (name) => {
    const m = new RegExp(`float ${name} = mix\\(1\\.0, ([\\d.]+), crashMode\\);`).exec(shaders);
    assert.ok(m, `${name} must be a crashMode-gated mix so #splash=0 reverts exactly`);
    return Number(m[1]);
  };
  const alphaGain = gainOf('crashGain');
  assert.ok(alphaGain >= 1.0 && alphaGain <= 1.6,
            `crash alpha gain ${alphaGain} saturates droplets into opaque objects`);

  // Airborne water is physical, velocity-aligned geometry. Camera-facing point
  // discs merge into a saturated circular object however well their centres
  // are modeled, so neither point-size nor radial point-coordinate paths may
  // return.
  assert.match(main, /new THREE\.InstancedBufferGeometry\(\)/);
  assert.match(main, /new THREE\.InstancedBufferAttribute\(seeds, 3\)/);
  assert.match(shaders, /vec3 velocityWorld = vec3\([\s\S]{0,180}?vec2 along = velocityView\/max\(length\(velocityView\), 1e-4\);/);
  assert.match(shaders, /float filamentLength = breakScale\*\(0\.035 \+ 0\.085\*seedY\)[\s\S]{0,180}?float filamentWidth = breakScale\*\(0\.004 \+ 0\.006\*seedZ\)/);
  assert.match(shaders, /gl_VertexID[\s\S]{0,160}?mv\.xy \+= along\*\(0\.5\*filamentLength\*corner0\.x\)[\s\S]{0,100}?across\*\(0\.5\*filamentWidth\*corner0\.y\);/);
  assert.doesNotMatch(shaders, /gl_PointSize|gl_PointCoord|float r = length\(q\)/);

  const liftGain = /sprayLift \*= mix\(1\.0, ([\d.]+), crashMode\);/.exec(shaders);
  assert.ok(liftGain && Number(liftGain[1]) <= 1.15,
            'crash lift multiplier re-inflates the apex above the crest');
  const birthRamp = /float ends = smoothstep\(0\.0, ([\d.]+), u01\)/.exec(shaders);
  assert.ok(birthRamp && Number(birthRamp[1]) <= 0.03,
            `spray stays invisible until ${birthRamp?.[1]} of its arc and leaves a gap above the wave`);
  assert.doesNotMatch(shaders, /vCurtCrash|zyCrash|crashBulge/);

  const sigma = glslConstant('CRASH_SIGMA_S');
  assert.ok(Math.abs(sigma - 0.20) < 1e-9,
            'crash spray launch window drifted from 0.20 s');
  assert.ok(sigma < 0.70, 'crash spray is still spread like the lost-crash build');
});

test('airborne whitewater is a separate deterministic filament render pass', () => {
  assert.match(main, /let seed = 0x51f15e/);
  assert.match(main, /new THREE\.Mesh\(makeSprayGeometry\(\), sprayMat\)/);
  assert.match(shaders, /export const SPRAY_VERT/);
  assert.match(shaders, /export const SPRAY_FRAG/);
});

test('per-stripe lifecycle clock is canonical, phase-lagged, and flag-gated', () => {
  // Structural pins only (retunes must not fail the suite):
  // 1. the canonical clock lives in the shared model (stripeAgeAt): tSince
  //    plus the line->here travel phase — the phase-lagged copy of the
  //    zipper's along-crest clock;
  // 2. the READ is the fragment's post-threshold carve consuming that clock,
  //    decomposed age = alongF + lagF: the within-stripe along-crest ramp on
  //    a period-relative e-fold (a u_T multiple), the stripe lag on the foam
  //    clock family (a u_tau multiple) — all in seconds, never frames — and
  //    capped at 1.0 (a carve dissolves tails, never brightens);
  // 3. ocean() must NOT multiply its foam terms by this clock — that
  //    placement was built and falsified 2026-08-18 (see stripeAgeAt's
  //    header): pre-threshold it is invisible at set-peak clocks and stacked
  //    with the carve it crushes the heads;
  // 4. gated behind u_stripeLife (#slife=1, default OFF in main.js).
  assert.match(model, /uniform float u_stripeLife;/);
  assert.match(model, /float stripeAgeAt\(vec2 xz, float t\)/);
  assert.match(model, /rayPhase\(xz\) - rayPhase\(vec2\(xz\.x, zb\)\)/);
  assert.match(model, /tSince \+ phaseLag\/max\(w, [\de.-]+\)/);
  assert.doesNotMatch(model, /stripeMod/);
  assert.match(shaders, /if \(u_stripeLife > 0\.5\)/);
  // The lifecycle belongs to the source water, not the horizontally displaced
  // fragment position; otherwise the fold asks a neighbouring crest for age.
  assert.match(shaders, /float stripeAgeF = stripeAgeAt\(sourceXZ, t\)/);
  assert.match(shaders, /float alongF = mod\(stripeAgeF, u_T\)/);
  assert.match(shaders, /float lagF = stripeAgeF - alongF/);
  assert.match(shaders, /exp\(-alongF\/max\([\d.]+\*u_T, [\d.]+\)\)/);
  assert.match(shaders, /exp\(-lagF\/max\([\d.]+\*u_tau, [\d.]+\)\)/);
  assert.match(shaders, /min\(stripeCarve, 1\.0\)/);
  assert.match(main, /u_stripeLife: \{ value: 0 \}/);
  assert.match(main, /h\.get\('slife'\) === '1'/);
});

test('First Peak crash head and wake reveal the physics-owned zipper', () => {
  const state = makeState();
  applyPreset(state, 'firstpeak');
  const phi = swellPhi(modelParams(state));
  const peelSpeed = (90/state.T)/Math.max(Math.sin(phi), 0.05);
  const headM = 2*glslConstant('CRASH_SIGMA_S')*peelSpeed;
  const wakeM = glslConstant('BORE_END_S')*peelSpeed;

  assert.ok(headM >= 12 && headM <= 18, `impact head ${headM.toFixed(1)} m`);
  assert.ok(wakeM >= 100 && wakeM <= 160, `foam wake ${wakeM.toFixed(1)} m`);
  assert.match(model, /1\.0 - smoothstep\(BORE_FADE_START_S, BORE_END_S, age\)/);
});

test('the lip drop cannot flatten the pocket crest', () => {
  // The 2026-08-18 defect was structural, not a tuning miss: dropMag was
  // proportional to hM = h/VIS — the height it is subtracted FROM — so it was a
  // multiplicative shrink of the whole water column wherever pocket > 0, and it
  // bit hardest at the crest. These pin the SHAPE of the repair, not its
  // constants, so a retune stays free:
  //  * the shipped arm is a FRACTION of the band above the bend line, clamped
  //    below 1 (a drop that could exceed the band inverts the crest, which is
  //    the failure mode being removed);
  //  * it is gated on frontPhase, which is zero at the crest (theta = 0), so
  //    the crest itself can never be pulled down;
  //  * the bend line comes from crestCeilM, the depth-limited ceiling — the
  //    same authority #curl bends from (MODEL.md 4.5: physics owns the cap).
  assert.match(shaders, /float crestCeilM\(float dep, float Ks\)/);
  assert.match(shaders, /float yBendD = [\d.]+\*crestCeilM\(depQ, KsQ\)/);
  assert.match(shaders, /float dyD\s+= max\(h - yBendD, 0\.0\)/);
  assert.match(shaders, /dropMag = clamp\(mix\([\d.]+, [\d.]+, connectedLook\)[\s\S]{0,120}?frontPhase, 0\.0, 0\.\d+\) \* dyD/);
  assert.match(shaders, /uniform float u_legacyDrop;/);
  assert.match(shaders, /if \(u_legacyDrop > 0\.5\)/);
  assert.match(main, /u_legacyDrop: \{ value: 0 \}/);
  assert.match(main, /h\.get\('drop'\) === 'legacy'/);
  // #curl must keep reading the SAME ceiling, or the two mechanisms disagree
  // about where the lip starts.
  assert.match(shaders, /float hCrest = crestCeilM\(depQ, KsQ\)/);
});

test('the aeration curtain keys off the mechanism that is actually drawing the lip', () => {
  // #lip and #curl contradicted each other until 2026-08-18: the curtain keyed
  // off throwMag, which #curl computes and then never applies, so both flags on
  // painted an aerated curtain across water with no lip in it. The key must
  // switch with u_curl — vCurl (turns of overturn) when the bend is running,
  // the applied throw when it is not.
  assert.match(shaders, /float lipKey = u_curl > 0\.5 \? smoothstep\([\d.]+, [\d.]+, curl\)/);
  assert.match(shaders, /clamp\(throwMag \/ max\([\d.]+\*hM, [\d.]+\), 0\.0, 1\.0\)/);
  // 2026-08-25: the same principle, one step further — on the curl arm the
  // S-cusp factor was a SECOND authority on the question lipKey already
  // answers, and the two disagreed exactly at the advancing head (fold
  // 10.9 m, aer 0.01 — the bare "alien ship" plate). Curl arm: overturn
  // count alone. Throw arm: lip and cusp are separate mechanisms, so the
  // S-gate AND is earned there and must stay.
  assert.match(shaders, /float aerCurtain = u_curl > 0\.5 \? lipKey/);
  assert.match(shaders, /: smoothstep\([\d.]+, [\d.]+, Sapp \+ Sover\) \* lipKey/);
  // curl is written before the aeration block reads it, or the key is stale.
  assert.ok(shaders.indexOf('curl   = th/PI;') < shaders.indexOf('float lipKey'),
            'curl must be written before the aeration key reads it');
});

// ---------------------------------------------------------------------------
// The foam field's size contract, 2026-08-19 (#lipn=0 reverts)
// ---------------------------------------------------------------------------
// Every foam term is normalized by ONE size factor — exactly 1.0 at the
// H0 = 1.5 m model-card day at the reef anchor — reaching each term either as
// sizeFoam/sizeAmp or, for the pocket->whitewater path, through u_lipSize.
// Two terms used to sit outside it: model lipFoam (documented "xi-owned",
// which is a claim about xi and not a substitute for size) and GRID_FRAG's
// pocket foam floor (a RELATIVE claim — "never dimmer than its own trailing
// bore" — written as the ABSOLUTE constant 0.72). Measured at Sewers, that
// made stage-max foam read 0.929 at H0 = 0.585 m against 0.385 at H0 = 0.801 m.
//
// Structural pins only: the clamp bounds and the 0.72 floor are tuning and may
// move. What may not move is WHICH TERMS ARE INSIDE THE CONTRACT.
test('every foam term carries the one size factor, pocket path included', () => {
  // One named definition, not three copies — a factor you cannot point at is a
  // factor the next term forgets.
  assert.match(model, /float foamSizeAt\(float x\)\{[\s\S]{0,200}?clamp\(u_H0\*shelterAt\(x\)\/[\d.]+, [\d.]+, [\d.]+\), u_depthMix\)/);
  assert.match(model, /float sizeFoam = foamSizeAt\(x\);/);
  assert.match(model, /float sizeAmp = foamSizeAt\(x\);/);
  // The model's lip term is size-normalized, reversibly.
  assert.match(model, /uniform float u_lipSize;/);
  assert.match(model, /foam \+= lipFoam\*mix\([\d.]+, [\d.]+, shape\)\*mix\(1\.0, sizeFoam, u_lipSize\);/);
  // The fragment's pocket foam floor carries the same factor through the same
  // flag, or the two limbs of one defect can drift apart.
  assert.match(shaders, /foamM = max\(foamM, u_crestRead \* [\d.]+ \* mix\(1\.0, foamSizeAt\(sourceXZ\.x\), u_lipSize\)/);
  // Wired ON by default with the A/B revert reachable from the hash.
  assert.match(main, /u_lipSize:\s+\{ value: 1 \}/);
  assert.match(main, /h\.get\('lipn'\) === '0'/);
  // The clamp bound is a real calibration limit, so the HUD says when it binds
  // instead of rendering a size-blind field silently.
  assert.match(main, /foam size ×[\d.]+ floor/);
});

// ---------------------------------------------------------------------------
// The transported crash (#roller — NEXT_INVESTMENTS 2, slices 1-3, 2026-09-01)
// ---------------------------------------------------------------------------
// Flag-gated prototype, NOT promoted. These pin the three things the
// investment note says a wrong build would get wrong: it must be OFF by
// default and revert through one gain; it must read the lifecycle clock and
// the curtain's landing rather than deciding anew where the wave breaks; and
// it must be seeded in SOURCE water, never queried at the displaced world
// position. Tuning constants are free to move; the structure is not.
test('the transported crash is OFF by default and reverts through one gain', () => {
  assert.match(main, /u_roller:\s+\{ value: 0 \}/);
  assert.match(main, /h\.has\('roller'\)/);
  assert.match(main, /uniforms\.u_roller\.value = v/);
  assert.match(model, /#ifdef ROLLER\s*uniform float u_roller;\s*#endif/);
  // The default build compiles the pristine TEXT: every roller symbol is under
  // #define ROLLER, which main.js sets on the grid material only when the page
  // boots with #roller (a uniform branch alone moved 1-3 default pixels).
  assert.match(main, /const ROLLER_BUILD = [\s\S]{0,200}?readHashParams\(\)\.get\('roller'\)/);
  assert.match(main, /defines: ROLLER_BUILD \? \{ ROLLER: 1 \} : \{\}/);
  assert.match(main, /curlProbeMat = new THREE\.ShaderMaterial\(\{[\s\S]{0,600}?defines: \{ ROLLER: 1 \}/,
    'the instrument must always compile the roller symbols so probe row 3 exists');
  assert.match(model, /#ifdef ROLLER\s*float rollDeposit = 0\.0, rollMass = 0\.0;/);
  assert.match(shaders, /#ifdef ROLLER\s*float rollerM = 0\.0, rollerRim = 0\.0, rollerTex = 0\.5, rollerW = 0\.0;/);
  assert.match(shaders, /#ifdef ROLLER\s*if \(u_roller > 0\.0\) freshCore/);
  assert.match(controls, /^\| `roller` \|/m);
  // Every consumer sits behind the uniform gate and every accumulator is
  // initialised to zero outside it, so the default frame is the shipped frame
  // bit-for-bit (measured against the pristine tree by
  // scripts/measure_crash_transport.mjs --baseline).
  assert.match(model, /float rollDeposit = 0\.0, rollMass = 0\.0;\s*if \(u_roller > 0\.0\) \{\s*vec4 impGeo;\s*vec4 imp = impactSourceAt\(xz, t, impGeo\);/);
  assert.match(shaders, /float rollerM = 0\.0, rollerRim = 0\.0, rollerTex = 0\.5, rollerW = 0\.0;\s*if \(u_roller > 0\.0\) \{\s*vec4 geoF;\s*vec4 impF = impactSourceAt\(sourceXZ, t, geoF\);/);
  assert.match(model, /if \(gain <= 0\.0\) return vec4\(0\.0\);/);
  // The DEPOSIT may not lift the water: a narrow raised strip at the landing
  // outlived the curl as a detached plate once already (1fa3f84). Only the
  // roller — a mass with volume, moving with the bore — carries a mound, and
  // (second pass) it is sized off the EMITTER's ceiling, not the deep-water
  // swell: breaking scale, not a bank.
  assert.match(model, /h \+= ROLLER_MOUND_FRAC\*\(impGeo\.x\/VIS\)\*rollMass\*moundNoise;/);
  assert.doesNotMatch(model, /h\s*\+=[^;\n]*rollDeposit/);
  assert.doesNotMatch(model, /h \+= [\d.]+\*u_H0\*rollMass/);
});

test('the splash-up sheet and the relocated spray are consumers of one landing, built only for a #roller boot', () => {
  // ONE landing function feeds the deposit, the roller's emitter, the sheet
  // and the spray. Nothing downstream re-derives the curtain landing.
  assert.match(model, /vec4 impactLandingAt\(float x, float t\)\{/);
  assert.match(model, /float zL   = zc \+ CURT_REACH\*hC;/);
  assert.equal((model.match(/\+ CURT_REACH\*/g) || []).length, 1, 'the landing is derived in exactly one place in the model');
  assert.match(model, /vec4  landHere = impactLandingAt\(x, t\);/);
  assert.match(model, /vec4  land0 = impactLandingAt\(x0, t\);/);
  assert.match(shaders, /vec4  land = impactLandingAt\(x0, u_time\);/);
  assert.match(shaders, /vec4 landS = impactLandingAt\(x0, u_time\);/);
  // The sheet's vertical extent is a BALLISTIC in physical metres under G,
  // displayed through VIS: no duration constant, so its life is set by the
  // breaking height. Rate independence: tauD is seconds off the lifecycle.
  assert.match(model, /const float SPLASHUP_FRAC = [\d.]+;/);
  assert.match(model, /float splashUpFlightS\(float hC\)\{ return 2\.0\*sqrt\(2\.0\*splashUpPeakM\(hC\)\/VIS\/G\); \}/);
  assert.match(model, /float v0 = sqrt\(2\.0\*G\*hs\);\s*float y  = v0\*tauD - 0\.5\*G\*tauD\*tauD;\s*return max\(y, 0\.0\)\*VIS;/);
  assert.doesNotMatch(model, /const float SPLASHUP_(?:TAU|LIFE|END)_S/);
  // The sheet is a mesh like the curtain, with its foot ON the shipped surface
  // at the landing; it never lifts the water grid (1fa3f84).
  assert.match(shaders, /export const SPLASHUP_VERT/);
  assert.match(shaders, /export const SPLASHUP_FRAG/);
  assert.match(shaders, /vec3  Pb = surfacePos\(vec2\(x0, land\.x\), u_time/);
  assert.match(shaders, /float hUp = splashUpHeight\(tauD, land\.y\)\*rag;/);
  assert.doesNotMatch(model, /h\s*\+=[^;\n]*splashUp/);
  // Built only for a #roller boot: a default page has no mesh, no material,
  // no draw call. Alpha is the landing's own strength, so setRoller(0) at
  // runtime draws nothing too (the rig's on/off diff depends on that).
  assert.match(main, /let splashUpMesh = null;\s*if \(ROLLER_BUILD\) \{/);
  assert.match(main, /vertexShader: SPLASHUP_VERT,\s*fragmentShader: SPLASHUP_FRAG,\s*uniforms,\s*defines: \{ ROLLER: 1 \}/);
  assert.match(shaders, /float gate = clamp\(land\.w, 0\.0, 1\.0\)/);
  // The spray, the curtain-adjacent point pass and the rider's surface query
  // all compile the same flag as the water, so a #roller boot moves one
  // world, not three.
  assert.match(main, /fragmentShader: SPRAY_FRAG,\s*uniforms,[\s\S]{0,400}?defines: ROLLER_BUILD \? \{ ROLLER: 1 \} : \{\}/);
  // (#scoop's define rides along: it moves the standable face, so the query
  // must compile it too; tests/pocket-scoop.test.js pins that half.)
  assert.match(main, /const QUERY_DEFINES = Object\.assign\(ROLLER_BUILD \? \{ ROLLER: 1 \} : \{\},\s*BREAKING_BUILD \? SECTION_DEFINES : \{\}(, SCOOP_DEFINES)?\)/);
  assert.match(main, /makeSurfaceQuery\(renderer, uniforms, QUERY_DEFINES\)/);
  assert.match(main, /makeCameraQuery\(renderer, uniforms, QUERY_DEFINES\)/);
  assert.match(readFileSync(new URL('../web-three/js/surface-query.js', import.meta.url), 'utf8'), /defines,\s*vertexShader/);
  // Spray relocation: under the flag the droplets launch from the landing on
  // the same clock. Surface anchoring sits after the branch, so default and
  // roller builds share one surfacePos() authority.
  assert.match(shaders, /#ifdef ROLLER\s*if \(u_roller > 0\.0\) \{\s*vec4 landS = impactLandingAt\(x0, u_time\);[\s\S]{0,500}?z = landS\.x \+ vz\*travelT;\s*sprayLift = peakS;[\s\S]{0,120}?#endif[\s\S]{0,1000}?vec3 base = surfacePos\(vec2\(x, z\), u_time/);
  assert.match(shaders, /float peakS = splashUpPeakM\(landS\.y\)\*\(0\.35 \+ 0\.65\*seedY\);/);
  assert.doesNotMatch(shaders, /ocean\(vec2\(x0, landS\.x\)/);
  // The roller's material is its own: texture advected with the mass at the
  // lifecycle's own front speed (geoF.w), a leading-edge rim keyed to the
  // field, a denser floor than the pocket's, and shading applied AFTER the
  // film mix so it never ages into lace.
  assert.match(shaders, /vec2  rq = vec2\(sourceXZ\.x, sourceXZ\.y - geoF\.w\*t\);/);
  assert.match(shaders, /rollerRim = impF\.y \* smoothstep\(/);
  assert.match(shaders, /foamM = max\(foamM, rollerM\*\(0\.80 \+ 0\.20\*er\)\);/);
  assert.ok(shaders.indexOf('foamCol = mix(foamCol, filmCol,') < shaders.indexOf('foamCol = mix(foamCol, rollCol, rollerW);'),
    'roller shading must come after the film mix');
  // The probe still reads the two-argument field so the rig is unchanged.
  assert.match(model, /vec4 impactSourceAt\(vec2 sourceXZ, float t\)\{\s*vec4 geo;\s*return impactSourceAt\(sourceXZ, t, geo\);\s*\}/);
});

test('impactSourceAt reads the lifecycle clock and the curtain landing, not a second break authority', () => {
  assert.match(model, /vec4 impactSourceAt\(vec2 sourceXZ, float t\)/);
  // The clock is breakerLifecycleAtX's own idiom: age at the break line,
  // contact at CRASH_PEAK_S — the instant the bend releases and the impact
  // bell peaks. No new onset.
  assert.match(model, /float ageHere = mod\(w\*t - rayPhase\(vec2\(x, breakLine\(x\)\)\), 2\.0\*PI\)\/w;/);
  assert.match(model, /float tauD = ageHere - CRASH_PEAK_S;/);
  // The locus is the curtain's landing: the crest source at impact plus
  // CURT_REACH times the ceiling — one constant, owned by the model and read by
  // CURTAIN_VERT, never redeclared in the renderer.
  assert.match(model, /const float CURT_REACH = 0\.9;/);
  assert.doesNotMatch(shaders, /const float CURT_REACH/);
  assert.match(shaders, /landXZ  = vec2\(x0, zc \+ CURT_REACH\*hC\);[\s\S]*?surfacePos\(i == 0 \? tipXZ : landXZ,/);
  assert.match(model, /float zL   = zc \+ CURT_REACH\*hC;/);
  assert.match(model, /geo\.z = landHere\.x;/);
  assert.match(model, /zr = land0\.x \+ vel\.y\*tau;/);
  // One ceiling. crestCeilM keeps its name for the bend, the curtain and the
  // instruments, but its body is the model's breakerCeilM.
  assert.match(model, /float breakerCeilM\(float dep, float Ks\)\{\s*return clamp\(0\.8\*VIS\*min\(u_H0\*Ks, GAMMA\*dep\), 0\.5, 14\.0\);/);
  assert.match(shaders, /float crestCeilM\(float dep, float Ks\)\{\s*return breakerCeilM\(dep, Ks\);/);
  assert.doesNotMatch(shaders, /crestCeilM\(float dep, float Ks\)\{\s*return clamp\(/);
  // Strength is the lifecycle's impact gain at its PEAK — the same factors
  // life.z multiplies — read at emission time, not a new strength bank.
  assert.match(model, /float breakerImpactPeakAtX\(float x, float tEmit\)[\s\S]{0,400}?return activity\*\(0\.18 \+ 0\.82\*plunge\)\*foamSizeAt\(x\);/);
  assert.match(model, /float impact = activity\*impactAge\*\(0\.18 \+ 0\.82\*plunge\)\*sizeAmp;/);
  assert.match(model, /strength = gain \* breakerImpactPeakAtX\(x, t - tauD\);/);
  assert.match(model, /deposit = landHere\.w/);
  assert.match(model, /roller = land0\.w/);
  // Transport is the bore's own speed along the wave's own ray — no velocity
  // constant is introduced (the NEXT_INVESTMENTS "unowned quantity" caveat).
  assert.match(model, /float frontSpeed = mix\(2\.4, 4\.1, plunge\);\s*vec2\s+vel = dir\*frontSpeed;/);
  assert.match(model, /vec2\s+dir = normalize\(vec2\(sin\(phi\) \+ cos\(phi\)\*coastCurveSlope\(x\), cos\(phi\)\)\);/);
  // Zero before contact and past the roller's life, by construction.
  assert.match(model, /if \(tauD > 0\.0 && tauD < ROLLER_END_S\)/);
  assert.match(model, /if \(tau > 0\.0 && tau < ROLLER_END_S\)/);
  // The one documented split: contact is gated on the bend's xi->curvature map
  // because curl is a vertex-stage output the model cannot read.
  assert.match(model, /float contact = smoothstep\([\d.]+, [\d.]+, plunge\);/);
  assert.doesNotMatch(model, /impactSourceAt[\s\S]{0,3000}?crestCeilM\(/);
});

test('the roller dies before the lifecycle clock can hand it to the next carrier', () => {
  // age wraps at T and breakerCausalGate begins fading at 0.72*T; a roller
  // still alive there would be re-attributed to the approaching crest — the
  // teleport the acceptance gate forbids. Checked against every shipped
  // preset's period, shortest first.
  const peak = glslConstant('CRASH_PEAK_S');
  const end = glslConstant('ROLLER_END_S');
  const tauR = glslConstant('ROLLER_TAU_S');
  const tauD = glslConstant('DEPOSIT_TAU_S');
  assert.ok(tauD < tauR, 'the deposit is the SHORT mechanism, the roller the long one');
  assert.ok(end > 2*tauR, 'the roller end must not truncate its own e-fold');
  for (const key of ['sewers', 'firstpeak', 'secondpeak', 'jacks', 'thehook', 'sharks', 'privates']) {
    const st = makeState(); applyPreset(st, key);
    assert.ok(peak + end < 0.72*st.T,
      `${key}: roller life ${peak + end} s reaches the causal gate at ${0.72*st.T} s`);
  }
  assert.match(model, /1\.0 - smoothstep\(0\.70\*ROLLER_END_S, ROLLER_END_S, tau\)/);
});

test('the transported crash is read at the source coordinate, never the displaced world position', () => {
  // ocean()'s xz IS the source coordinate; the fragment reads sourceXZ.
  assert.match(model, /vec4 imp = impactSourceAt\(xz, t, impGeo\);/);
  assert.match(shaders, /vec4 impF = impactSourceAt\(sourceXZ, t, geoF\);/);
  assert.doesNotMatch(shaders, /impactSourceAt\(worldXZ/);
  assert.doesNotMatch(shaders, /impactSourceAt\(vWorldPos/);
  // The material floor sits AFTER the comet/stripe carves: those dissolve
  // tails, and freshly landed mass is not a tail.
  assert.ok(shaders.indexOf('foamM *= mix(1.0, 0.45 + 0.55*carveTail') < shaders.indexOf('vec4 impF = impactSourceAt'),
    'the roller floor must come after the comet carve');
  assert.match(shaders, /foamM = max\(foamM, rollerM\*/);
  assert.match(shaders, /if \(u_roller > 0\.0\) freshCore = max\(freshCore, rollerM/);
  assert.match(model, /if \(u_roller > 0\.0\) \{\s*float rollerFoam = [\s\S]{0,160}?structuralFoam \+= rollerFoam;\s*\}/);
  // The probe exposes the field so the rig measures the shipped shader, not a twin.
  assert.match(main, /gl_FragColor = impactSourceAt\(xz, u_time\);/);
  assert.match(main, /deposit: buf\[r\], roller: buf\[r \+ 1\], rollerZ: buf\[r \+ 2\], rollerTau: buf\[r \+ 3\]/);
});

// The aerated wedge (#bore — the bore behind the head as a body, 2026-09-24)
// ---------------------------------------------------------------------------
// Flag-gated prototype, NOT promoted. Structure pins, not tuning pins: OFF by
// default behind one gain and one build define; rides the CREST (carrier
// phase) on the lifecycle's clock with the break's own permission — no second
// clock, no second break line; its top stays level with the crest; and it
// withdraws the structural bore mound it replaces so one mechanism owns the
// bore's volume.
test('the aerated wedge is OFF by default, build-gated, and reads the shared authorities', () => {
  assert.match(main, /u_bore:\s+\{ value: 0 \}/);
  assert.match(main, /h\.has\('bore'\)/);
  assert.match(main, /uniforms\.u_bore\.value = v/);
  assert.match(main, /const BORE_BUILD = [\s\S]{0,200}?readHashParams\(\)\.get\('bore'\)/);
  assert.match(main, /if \(BORE_BUILD\) mat\.defines\.BORE = 1;/);
  assert.match(main, /if \(BORE_BUILD\) curlProbeMat\.defines\.BORE = 1;/);
  assert.match(model, /#ifdef BORE\s*uniform float u_bore;\s*#endif/);
  assert.match(controls, /^\| `bore` \|/m);
  // Locus is the carrier phase and the break line; clock is the lifecycle's
  // (the crest index read off the phase), permission is passed in (ocean()
  // hands its own brkW; the fragment recomputes the same expression).
  assert.match(model, /float boreWedgeAt\(vec2 xz, float t, float permission, out float ageB, out float fracB\)/);
  assert.match(model, /float thetaHere\s*=\s*w\*t - rayPhase\(xz\);\s*float thetaBreak = w\*t - rayPhase\(vec2\(xz\.x, zb\)\);/);
  assert.match(model, /ageB\s*=\s*\(thetaBreak - 2\.0\*PI\*m\)\/w;/);
  assert.match(model, /float gB = boreWedgeAt\(xz, t, brkW, ageB, fracB\);/);
  assert.match(shaders, /float gB = boreWedgeAt\(sourceXZ, t, breakPermissionAt\(sourceXZ, t\), ageB, fracB\);/);
  assert.doesNotMatch(model, /boreWedgeAt[\s\S]{0,2500}?mod\(thetaBreak, 2\.0\*PI\)/,
    'the wedge must not mint a second lifecycle clock');
  // Volume: a fraction of the LOCAL carrier range (thins with the wave), a
  // bulge that is exactly zero at the crest, and the old bore mound withdrawn.
  assert.match(model, /h \+= BORE_H_FRAC \* \(2\.0\*amp\) \* boreBulge\(fracB\)/);
  assert.match(model, /return fracB > 0\.0 \? sin\(PI\*u\) : 0\.0;/);
  assert.match(model, /h -= min\(u_bore, 1\.0\) \* shape \* u_H0\*0\.27\*boreBand\*moundNoise\*u_moundH;/);
  assert.doesNotMatch(model, /h \+= [\d.]+\*u_H0[^;\n]*boreBulge/);
  // Every consumer sits behind the uniform gate inside the define, and every
  // accumulator is initialised outside it, so the default frame is the
  // shipped frame byte-for-byte (qa/bore-2026-09-24/parity.json).
  assert.match(model, /#ifdef BORE\s*float boreFoamB = 0\.0;\s*if \(u_bore > 0\.0\) \{/);
  assert.match(shaders, /#ifdef BORE\s*float boreM = 0\.0, boreK = 0\.0, boreLumpT = 0\.5, ageB = -1\.0;\s*(?:#ifdef BREAKING_BODY[\s\S]*?#endif\s*)?if \(u_bore > 0\.0\) \{/);
  assert.ok(shaders.indexOf('foamCol = mix(foamCol, filmCol,') < shaders.indexOf('foamCol  = mix(foamCol, boreCol, boreM);'),
    'wedge shading must come after the film mix');
});

test('the wedge outlives the shipped bore clock and stays inside the period', () => {
  const end = glslConstant('BORE_END_S');
  const tau = glslConstant('BORE_TAU_S');
  const birth = glslConstant('BORE_BIRTH_S');
  const depth = glslConstant('BORE_DEPTH_FRAC');
  const hFrac = glslConstant('BORE_H_FRAC');
  assert.ok(tau > 2*end, 'the field bore runs 8 s+ behind the head; the wedge must not die with the 3.8 s band');
  assert.ok(birth >= glslConstant('CRASH_PEAK_S'), 'the bulge forms as the impact releases, not before it');
  assert.ok(depth >= 0.4 && depth <= 0.65, 'white depth inside the field bracket 0.4-0.65 H_f');
  // The bulge peaks at half the wedge depth, where the face has dropped
  // depth/2 of the range: a bulge shorter than that keeps the top below the crest.
  assert.ok(hFrac < depth/2, 'the wedge top must stay level with or below the crest');
});
