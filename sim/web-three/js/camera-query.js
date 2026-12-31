// The next half second of drawn water height above one point, from the GPU.
//
// Same SURFACE_GLSL as the water mesh and the rider's surface-query.js. A
// reading comes back a few frames after it is asked for, and a crest moves a
// good fraction of a metre in that time. The surface is a function of the sim
// clock, so one pass reads STRIP_N moments ahead and the caller takes the one
// for its own now (camera-water.js).

import * as THREE from 'three';
import { SURFACE_PRELUDE, SURFACE_GLSL } from './shaders.js';
import { compileFor } from './compile.js';

export const STRIP_N = 16;
export const STRIP_S = 0.6;   // sim seconds ahead that the strip covers

export function makeCameraQuery(renderer, sharedUniforms, defines = {}) {
  const askUniform = { value: new THREE.Vector4() };   // x, z, first moment, seconds per texel
  const target = new THREE.WebGLRenderTarget(STRIP_N, 1, {
    type: THREE.FloatType, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter, depthBuffer: false,
  });
  const material = new THREE.ShaderMaterial({
    uniforms: Object.assign({ u_ask: askUniform }, sharedUniforms),
    defines,
    vertexShader: 'void main(){ gl_Position = vec4(position.xy*2.0, 0.0, 1.0); }',
    // Choppy displacement moves the source point sideways, so the source is
    // corrected until the drawn point stands over the asked one.
    fragmentShader: `${SURFACE_PRELUDE}\n${SURFACE_GLSL}\n`
      + 'uniform vec4 u_ask;\n'
      + 'void main(){\n'
      + '  float t = u_ask.z + floor(gl_FragCoord.x)*u_ask.w;\n'
      + '  vec2 src = u_ask.xy;\n'
      + '  vec3 P = vec3(0.0);\n'
      + '  float f, p, b, c, l, a, k;\n'
      // Always 5. A constant bound would be unrolled into five copies of the
      // wave model by Direct3D's compiler (see choppyPos in shaders.js).
      + '  int steps = u_ask.w > 0.0 ? 5 : 1;\n'
      + '  for (int i = 0; i < steps; i++) {\n'
      + '    P = surfacePos(src, t, f, p, b, c, l, a, k);\n'
      + '    if (i < 4) src += u_ask.xy - P.xz;\n'
      + '  }\n'
      + '  gl_FragColor = vec4(P.y, length(P.xz - u_ask.xy), l, 1.0);\n'
      + '}',
  });
  const scene = new THREE.Scene();
  scene.add(new THREE.Mesh(new THREE.PlaneGeometry(1, 1), material));
  const camera = new THREE.Camera();
  const pixels = new Float32Array(STRIP_N * 4);
  let pending = false, latest = null, calls = 0, failures = 0;
  let ready = null;   // null = never asked, then false until the shader has compiled

  // Starts a reading unless one is in flight. The shader compiles in the
  // background on the first call (compile.js); the CPU height serves until then.
  function ask(x, z, time, key) {
    if (ready === null) {
      ready = false;
      compileFor(renderer, scene, camera, target).then(() => { ready = true; }, () => { failures++; });
    }
    if (ready && !pending) {
      const step = STRIP_S / (STRIP_N - 1), previous = renderer.getRenderTarget();
      askUniform.value.set(x, z, time, step);
      pending = true;
      try {
        renderer.setRenderTarget(target);
        renderer.render(scene, camera);
        renderer.setRenderTarget(previous);
        calls++;
        renderer.readRenderTargetPixelsAsync(target, 0, 0, STRIP_N, 1, pixels).then(() => {
          latest = { x, z, time, step, key, y: [], off: [], land: false };
          for (let i = 0; i < STRIP_N; i++) {
            latest.y.push(pixels[i * 4]);
            latest.off.push(pixels[i * 4 + 1]);
            latest.land ||= pixels[i * 4 + 2] > 0.5;
          }
          pending = false;
        }, () => { failures++; pending = false; });
      } catch {
        renderer.setRenderTarget(previous);
        failures++;
        pending = false;
      }
    }
  }

  return { ask, latest: () => latest, stats: () => ({ calls, failures, pending }) };
}
