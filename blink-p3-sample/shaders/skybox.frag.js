const shaderSource = String.raw`#version 300 es
// skybox.frag — colors each background pixel from the star cube map.
precision highp float;

in vec4 vClipPosition;

uniform samplerCube uSkybox;
// Inverse of (projection * view-without-translation): clip space -> world direction.
uniform mat4 uViewDirectionProjectionInverse;
uniform vec3 uSkyTint;   // multiply the sky by a color (1,1,1 = unchanged). Hook for later acts.
uniform float uTime;     // seconds; hook for twinkle / hyperjump effects later
uniform vec3 uSunDirection; // direction from the camera toward the sun (unit length)
uniform vec3 uSunColor;

out vec4 fragColor;

void main() {
  vec4 t = uViewDirectionProjectionInverse * vClipPosition;
  vec3 direction = normalize(t.xyz / t.w);
  vec3 sky = texture(uSkybox, direction).rgb;
  // The sun: a bright disc plus two soft halos, brightest where the view
  // direction points straight at it. The ship hides it (depth test) when in front.
  float facing = max(dot(direction, uSunDirection), 0.0);
  vec3 sun = uSunColor * (smoothstep(0.9996, 0.9998, facing) * 3.0
                         + pow(facing, 900.0) * 0.6
                         + pow(facing, 24.0) * 0.08);
  fragColor = vec4(sky * uSkyTint + sun, 1.0);
}
`;
export default shaderSource;
