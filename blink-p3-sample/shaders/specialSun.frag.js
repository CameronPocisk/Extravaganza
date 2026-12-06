const shaderSource = String.raw`#version 300 es
precision highp float;

uniform vec3 uColor;
uniform float uIntensity;
uniform bool uInvertColors;
uniform bool uCycleSunColor;
uniform bool uPulseBrightnessOn;
uniform float uTime;

out vec4 fragColor;

vec3 hsvToRgb(float hue) {
  vec3 rgb = clamp(abs(mod(hue * 6.0 + vec3(0.0, 4.0, 2.0), 6.0) - 3.0) - 1.0,
                   0.0, 1.0);
  return rgb;
}

void main() {
  float pulse = uPulseBrightnessOn ? 1.0 + 0.04 * sin(uTime * 2.5) : 1.0;
  // One complete rainbow every 10 seconds; this also lines up with scene time's
  // 1000-second wrap, so the hue does not jump when the timer wraps.
  vec3 sunColor = uCycleSunColor ? hsvToRgb(fract(uTime * 0.1)) : uColor;
  vec3 color = clamp(sunColor * uIntensity * pulse, 0.0, 1.0);
  if (uInvertColors) color = vec3(1.0) - color;
  fragColor = vec4(color, 1.0);
}
`;
export default shaderSource;
