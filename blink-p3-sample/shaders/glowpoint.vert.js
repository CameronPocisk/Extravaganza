const shaderSource = String.raw`#version 300 es
// glowpoint.vert — small glowing lights drawn as point sprites (one vertex = one light).
// Used for the ship's navigation lights and engine glow.

layout(location = 0) in vec3 aPosition;   // world space
layout(location = 1) in vec4 aColor;      // rgb, a = intensity
layout(location = 2) in float aSize;      // world-space size of the glow

uniform mat4 uViewProjection;
uniform float uPixelsPerUnit;  // viewport height * projection[1][1] / 2
uniform float uMinPixels;      // never smaller than this, so far-away lights still show

out vec4 vColor;

void main() {
  gl_Position = uViewProjection * vec4(aPosition, 1.0);
  // Perspective: farther away = smaller (divide by w, the distance from the camera).
  float pixels = aSize * uPixelsPerUnit / gl_Position.w;
  gl_PointSize = max(pixels, uMinPixels);
  // A light clamped to the minimum size gets dimmer instead of staying fully bright.
  vColor = vec4(aColor.rgb * aColor.a * min(1.0, pixels / uMinPixels + 0.35), 1.0);
}
`;
export default shaderSource;
