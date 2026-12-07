const shaderSource = String.raw`#version 300 es
// dust.vert — thousands of dust specks orbiting the black hole, one vertex each.
// Each speck stores only its orbit (radius, starting angle, height, random seed);
// the GPU works out where it is at the current time, so nothing is updated per frame in JS.

layout(location = 0) in vec4 aOrbit;   // x = radius, y = start angle, z = height, w = seed 0..1

uniform mat4 uViewProjection;
uniform float uPixelsPerUnit;
uniform float uMinPixels;
uniform float uTime;
uniform vec3 uCenter;
uniform float uHoleSize;      // event horizon radius (world units)
uniform vec3 uLightColor;     // the disk's current color x brightness

out vec4 vColor;

void main() {
  float radius = aOrbit.x;
  float seed = aOrbit.w;

  // Kepler: inner specks orbit faster (angular speed ~ r^-1.5), same direction as the disk.
  float speed = 2.2 * pow(radius / uHoleSize, -1.5);
  float angle = aOrbit.y + uTime * speed;
  vec3 world = uCenter + vec3(radius * cos(angle), aOrbit.z, radius * sin(angle));

  gl_Position = uViewProjection * vec4(world, 1.0);
  float size = mix(0.08, 0.4, seed * seed);                // mostly tiny, a few bigger
  float pixels = size * uPixelsPerUnit / gl_Position.w;
  gl_PointSize = max(pixels, uMinPixels);

  // Lit by the disk: brighter closer in (light falls off with distance squared).
  float lit = clamp(pow(uHoleSize * 9.0 / radius, 2.0), 0.03, 1.5);
  // Gentle twinkle, plus a rare bright glint when a speck catches the light.
  float twinkle = 0.85 + 0.15 * sin(uTime * (0.4 + seed * 1.2) + seed * 60.0);
  float glint = 1.5 * pow(max(sin(uTime * 0.25 + seed * 211.0), 0.0), 80.0);
  vec3 color = uLightColor * lit * (twinkle + glint) * 1.3;
  vColor = vec4(color * min(1.0, pixels / uMinPixels + 0.25), 1.0);
}
`;
export default shaderSource;
