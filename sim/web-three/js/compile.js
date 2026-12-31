// Compile a scene's shaders without blocking the browser's GPU process.
//
// On Windows, Chrome and Edge compile WebGL through Direct3D, where the water
// shader takes many seconds. Drawing with a program that is still compiling
// makes the GPU process wait for it, and Chrome resets a GPU process that has
// waited about 15 s: the context is lost, every later program reports a link
// failure with an empty log, and the page stays black (2026-12-29). Compiled
// this way the work runs on the driver's threads and nothing waits.
//
// `target` must be what the scene will be drawn into. three.js keys a program
// on its output colour space, so compiling for the wrong one compiles twice.
// `into` is the scene whose lights and fog apply when `scene` is only one new
// object on its way into it.
export function compileFor(renderer, scene, camera, target = null, into = null) {
  const previous = renderer.getRenderTarget();
  renderer.setRenderTarget(target);
  try {
    return renderer.compileAsync(scene, camera, into);
  } finally {
    renderer.setRenderTarget(previous);
  }
}
