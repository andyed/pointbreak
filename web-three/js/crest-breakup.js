import { BREAKING_SAMPLE_GLSL, SURFACE_PRELUDE, SURFACE_GLSL, SKY_GLSL, FOG_GLSL } from './shaders.js';
import { RIM_FRAGMENT } from './crest-edge.js';

// One pair of vertices per water-grid column. Search only the carrier nearest
// the break, using the same discrete cells that support the visible front.
// Pull the root below water so the depth buffer trims it against the face.
const VERT = `
${SURFACE_PRELUDE}
${SURFACE_GLSL}
${BREAKING_SAMPLE_GLSL}
${SKY_GLSL}
${FOG_GLSL}
uniform float rimGain;
uniform float gridCentreZ;
varying vec3 vRim;
varying vec3 vRimColor;
void main() {
  float x = position.x * u_cell.x;
  float zb = breakLine(x);
  float k = kLocalAt(vec2(x, zb));
  float w = 2.0*PI/u_T;
  float phase = mod(w*u_time-wavePhaseAt(vec2(x,zb),u_time)+PI,2.0*PI)-PI;
  float center = zb + phase/max(.001,k*max(.25,cos(swellPhi())));
  float z = gridCentreZ + floor((center-gridCentreZ)/u_cell.y+.5)*u_cell.y;
  vec3 top = vec3(x,-1000.,z);
  float strength = 0., height = 0.;
  // Always nine rows. A constant bound would be unrolled into nine copies of
  // the wave model by Direct3D's compiler (see choppyPos in shaders.js).
  int lastRow = u_T > 0.0 ? 4 : -4;
  for (int i=-4; i<=lastRow; i++) {
    vec2 source = vec2(x,z+float(i)*u_cell.y);
    #ifdef BREAKING_BODY
    source = breakingSampleXZ(source,u_time);
    #endif
    float f,p,b,c,l,a,r;
    vec3 q = surfacePos(source,u_time,f,p,b,c,l,a,r);
    if (q.y>top.y) {
      top=q;
      height=crestCeilM(source);
      strength=(1.-l)*smoothstep(.04,.51,max(max(a,p),f*b));
    }
  }
  float gate = (1.-smoothstep(.60, .82, abs(phase)/PI))*breakMask(x)*reefWindow(x);
  strength *= gate*smoothstep(.22,.8,top.y/max(.1,height));
  float h = position.y;
  vec3 delta = u_camStage-top;
  float d = max(.001,length(delta));
  float fog = fogAmount(d,max(delta.y,0.),top.xz,u_time);
  float day = smoothstep(-.04,.23,u_sunDir.y);
  vRimColor = mix(vec3(.24,.33,.39),vec3(.91,.965,1.),day);
  vRim = vec3(x,h,clamp(strength,0.,1.)*(1.-fog)*smoothstep(-.14,.06,delta.y/d));
  float lift = rimGain*height*strength;
  top.y += h*lift;
  top.z += (.75-.64*h)*lift;
  gl_Position=projectionMatrix*modelViewMatrix*vec4(top,1.);
}
`;

export const MAX_HALF_COLUMNS = 195; // 285 m at high quality, plus the endpoint
export function createCrestEdge(THREE, uniforms, defines, gridCentreZ) {
  const positions = [], indices = [];
  for (let i = -MAX_HALF_COLUMNS; i <= MAX_HALF_COLUMNS; i++) {
    const n = positions.length/3;
    positions.push(i,-.56,0,i,1.12,0);
    if (n) indices.push(n-2,n,n-1,n-1,n,n+1);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  g.setIndex(indices);
  const material = new THREE.ShaderMaterial({
    uniforms: { ...uniforms, rimTime: uniforms.u_time, rimGain: { value: 0 }, gridCentreZ: { value: gridCentreZ } },
    defines: { ...defines }, vertexShader: VERT, fragmentShader: RIM_FRAGMENT,
    transparent: true, depthWrite: false, side: THREE.DoubleSide,
  });
  material.forceSinglePass = true;
  const mesh = new THREE.Mesh(g, material);
  mesh.frustumCulled = false;
  return mesh;
}
