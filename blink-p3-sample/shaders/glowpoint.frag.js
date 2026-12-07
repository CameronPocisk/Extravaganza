const shaderSource = String.raw`#version 300 es
// glowpoint.frag — a soft round glow: a bright core plus a wider faint halo.
// Drawn with additive blending, so overlapping glows add up like real light.
precision highp float;

in vec4 vColor;
out vec4 fragColor;

void main() {
  vec2 p = gl_PointCoord * 2.0 - 1.0;   // -1..1 across the sprite
  float d2 = dot(p, p);
  if (d2 > 1.0) discard;
  float glow = exp(-d2 * 14.0) + 0.3 * exp(-d2 * 3.5);
  fragColor = vec4(vColor.rgb * glow, 1.0);
}
`;
export default shaderSource;
