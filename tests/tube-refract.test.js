import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const tubeSrc = readFileSync(new URL('../web-three/js/tube.js', import.meta.url), 'utf8');
const mainSrc = readFileSync(new URL('../web-three/js/main.js', import.meta.url), 'utf8');
const controlsSrc = readFileSync(new URL('../docs/CONTROLS.md', import.meta.url), 'utf8');

test('main.js mounts a single FramebufferTexture backdrop pass before tubeMesh', () => {
  assert.match(mainSrc, /new THREE\.FramebufferTexture\(/);
  assert.match(mainSrc, /tubeBackdrop\.minFilter = THREE\.LinearFilter/);
  assert.match(mainSrc, /tubeMesh\.renderOrder = 1/);
  assert.match(mainSrc, /tubeMesh\.onBeforeRender/);
  assert.match(mainSrc, /copyFramebufferToTexture\(tubeBackdrop\)/);
  assert.match(mainSrc, /u_backdropSize\.value\.set\(_tubeBackdropW, _tubeBackdropH\)/);
  assert.match(mainSrc, /u_tubeRefract:\s*\{\s*value:\s*1\s*\}/);
  assert.match(mainSrc, /h\.get\('tuberefract'\)\s*===\s*'0'/);
  assert.match(controlsSrc, /^\| `tuberefract` \|/m);
  assert.match(controlsSrc, /^\| `warp` \|/m);
});

test('TUBE_FRAG implements screen-space normal refraction, Beer-Lambert extinction, tubeEscape, ditherIGN, rim highlight, and fog', () => {
  assert.match(tubeSrc, /uniform sampler2D u_backdrop;/);
  assert.match(tubeSrc, /uniform vec2\s+u_backdropSize;/);
  assert.match(tubeSrc, /uniform vec3\s+u_refractSigma;/);
  assert.match(tubeSrc, /exp\(-u_refractSigma \* thickM\)/);
  assert.match(tubeSrc, /texture2D\(u_backdrop, ruv/);
  assert.match(tubeSrc, /dot\(Rv, normalize\(vTubeTan\)\)/);
  assert.match(tubeSrc, /tubeDitherIGN\(gl_FragCoord\.xy\)/);
  assert.match(tubeSrc, /rimOut\s*=\s*normalize/);
  assert.match(tubeSrc, /vTubeFog\.rgb/);
  assert.match(tubeSrc, /vTubeFog\.a/);
});

test('TUBE_VERT preserves probe_tube fragment compile contract, anchors face leg across ages, and enforces lip underside clearance', () => {
  const vertPart = tubeSrc.slice(tubeSrc.indexOf('export const TUBE_VERT'), tubeSrc.indexOf('export const TUBE_FRAG'));
  // probe_tube.mjs compiles TUBE_VERT as a fragment shader and replaces only the final gl_Position line;
  // vertex-only built-ins like normalMatrix must not appear elsewhere in TUBE_VERT.
  const withoutFinal = vertPart.replace('gl_Position = projectionMatrix * modelViewMatrix * vec4(P, 1.0);', '');
  assert.doesNotMatch(withoutFinal, /\bnormalMatrix\b/);
  assert.doesNotMatch(withoutFinal, /\bmodelViewMatrix\b/);
  // Landing seam anchors across all ages so concave face leg never drops below waterMesh before impact
  assert.match(vertPart, /float wL = smoothstep\(0\.84, 1\.0, u\);/);
  // enforceLipEnvelope-style underside clearance
  assert.match(vertPart, /W\.y = max\(W\.y, chordY \+ minClear\);/);
  // Boundary discontinuity guard against -2.0 m column spikes
  assert.match(vertPart, /bool nearLive = live \|\| livePrev \|\| liveNext;/);
  assert.match(vertPart, /bool discJump = /);
});
