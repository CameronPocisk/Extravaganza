// Full-screen shaders for the bloom post-process.

export const bloomVertexSource = String.raw`#version 300 es
// One triangle that covers the whole screen (corners at -1,-1 / 3,-1 / -1,3).
out vec2 vUV;
void main() {
  vec2 corner = vec2(float((gl_VertexID << 1) & 2), float(gl_VertexID & 2));
  vUV = corner;
  gl_Position = vec4(corner * 2.0 - 1.0, 0.0, 1.0);
}
`;

// Extract bright areas.
export const brightFragmentSource = String.raw`#version 300 es
precision highp float;
in vec2 vUV;
uniform sampler2D uImage;
uniform float uThreshold;   // brightness (0..1) where glowing starts
out vec4 fragColor;
void main() {
  vec3 c = texture(uImage, vUV).rgb;
  float brightness = max(c.r, max(c.g, c.b));
  float amount = smoothstep(uThreshold, 1.0, brightness);
  fragColor = vec4(c * amount, 1.0);
}
`;

// Blur horizontally and vertically.
export const blurFragmentSource = String.raw`#version 300 es
precision highp float;
in vec2 vUV;
uniform sampler2D uImage;
uniform vec2 uDirection;    // one texel step, along x or y
out vec4 fragColor;
void main() {
  // Separable Gaussian blur.
  float w[5] = float[](0.227027, 0.1945946, 0.1216216, 0.054054, 0.016216);
  vec3 sum = texture(uImage, vUV).rgb * w[0];
  for (int i = 1; i < 5; i++) {
    vec2 offset = uDirection * float(i) * 1.5;
    sum += texture(uImage, vUV + offset).rgb * w[i];
    sum += texture(uImage, vUV - offset).rgb * w[i];
  }
  fragColor = vec4(sum, 1.0);
}
`;

// Composite the scene and glow.
export const compositeFragmentSource = String.raw`#version 300 es
precision highp float;
in vec2 vUV;
uniform sampler2D uScene;
uniform sampler2D uGlowNear;   // small blur: tight glow around lights
uniform sampler2D uGlowWide;   // big blur: soft haze
uniform float uStrength;
out vec4 fragColor;
void main() {
  vec3 scene = texture(uScene, vUV).rgb;
  vec3 glow = texture(uGlowNear, vUV).rgb * 0.8 + texture(uGlowWide, vUV).rgb * 1.2;
  vec3 c = scene + glow * uStrength;
  fragColor = vec4(c / (1.0 + max(c - 1.0, 0.0)), 1.0);   // soften anything pushed past white
}
`;
