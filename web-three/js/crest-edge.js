// Attached aerated edge. Metres along the crest and simulation seconds keep
// the detail stable through camera motion, seeks and changes of frame rate.
export const RIM_FRAGMENT = `
uniform float rimTime;
varying vec3 vRim; // station, relative height, strength
varying vec3 vRimColor;
float grain(vec2 p) {
  vec3 q = fract(p.xyx * vec3(.1031,.1030,.0973));
  q += dot(q, q.yzx + 33.33);
  return fract((q.x + q.y) * q.z);
}
float swellNoise(vec2 p) {
  vec2 i = floor(p), u = fract(p);
  u = u*u*(3.0-2.0*u);
  return mix(mix(grain(i), grain(i+vec2(1,0)), u.x),
             mix(grain(i+vec2(0,1)), grain(i+vec2(1)), u.x), u.y);
}
void main() {
  float x = vRim.x, h = vRim.y, t = rimTime;
  float mound = swellNoise(vec2(x*.94-t*.46, t*1.5));
  float fold = swellNoise(vec2(x*3.3+t*.83+.6*mound, t*2.6-h*.8));
  float fleck = swellNoise(vec2(x*10.1-t*1.35+h, t*3.6-h*2.2));
  float fine = 1.0-smoothstep(.03,.18,fwidth(x));
  float edge = -.17+.77*mound+.41*fold+fine*.26*(fleck-.5);
  float aa = max(.11, .72*fwidth(h));
  float cap = 1.0-smoothstep(edge-aa,edge+aa,h);
  float root = smoothstep(-.56,-.07,h);
  float grainMask = swellNoise(vec2(x*25.0+h*1.7,t*5.2-h*4.));
  float alpha = root*cap*vRim.z*(.41+.26*fold+.40*fine*(grainMask-.5));
  if (alpha < .008) discard;
  gl_FragColor = vec4(vRimColor*(.72+.26*fold+.13*fleck+.12*h), alpha);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}
`;
