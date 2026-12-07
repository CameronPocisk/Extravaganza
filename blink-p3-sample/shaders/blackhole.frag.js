const shaderSource = String.raw`#version 300 es
// Ray-marched black hole with gravitational lensing and an accretion disk.
precision highp float;

in vec2 vClipXY;

uniform mat4 uInverseViewProjection; // clip space -> world space
uniform mat4 uViewProjection;        // world space -> clip space (to write depth)
uniform vec3 uCameraPosition;
uniform vec3 uCenter;                // where the black hole is (world space)
uniform float uHorizonRadius;        // world units per hole unit
uniform float uDiskInner;            // disk edges, in hole units
uniform float uDiskOuter;
uniform float uDiskBrightness;       // flicker / music hook
uniform vec3 uDiskTint;              // color drift hook
uniform float uTime;
uniform float uDiskRotation;          // extra rotation driven by the Level 4 speed control
uniform samplerCube uSkybox;

out vec4 fragColor;

float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float noise(vec2 p) {
  vec2 i = floor(p), f = fract(p);
  vec2 u = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash(i), hash(i + vec2(1, 0)), u.x),
             mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), u.x), u.y);
}
float fbm(vec2 p) {
  float sum = 0.0, amp = 0.5;
  for (int i = 0; i < 4; i++) { sum += amp * noise(p); p *= 2.03; amp *= 0.5; }
  return sum;
}

// Disk emission and opacity at q.
vec4 diskSample(vec3 q, vec3 rayDir) {
  float r = length(q.xz);
  float t = clamp((r - uDiskInner) / (uDiskOuter - uDiskInner), 0.0, 1.0);

  // Gas orbits faster near the hole (Kepler: angular speed ~ r^-1.5).
  float angle = atan(q.z, q.x) - uDiskRotation - uTime * 1.6 / pow(r, 1.5);
  vec2 swirl = vec2(cos(angle), sin(angle)) * 2.5;
  float gas = fbm(swirl + vec2(r * 2.2, 0.0)) * 0.8 + fbm(swirl * 3.0 + r * 5.0) * 0.4;

  // Hot white-gold inside, deep orange-red outside.
  vec3 hot = vec3(1.0, 0.92, 0.75) * 3.2;
  vec3 warm = vec3(1.0, 0.38, 0.08) * 1.3;
  vec3 color = mix(hot, warm, pow(t, 0.6)) * (1.0 - t * 0.85) * (0.45 + gas);

  // Doppler beaming: the side spinning toward us is brighter.
  vec3 gasVelocity = normalize(vec3(-q.z, 0.0, q.x));
  float doppler = clamp(1.0 + 0.55 * dot(gasVelocity, -rayDir), 0.35, 1.8);
  color *= doppler * doppler * uDiskTint * uDiskBrightness;

  float alpha = smoothstep(0.0, 0.08, t) * (1.0 - smoothstep(0.7, 1.0, t)) * (0.55 + 0.45 * gas);
  return vec4(color, clamp(alpha, 0.0, 1.0));
}

// Turn direction v by "angle" radians toward the hole (at the origin), seen from point p.
vec3 bendTowardHole(vec3 v, vec3 p, float angle) {
  vec3 offset = p - dot(p, v) * v;          // from the hole to the ray's closest point
  float d = length(offset);
  if (d < 1e-5) return v;
  return normalize(v - (offset / d) * tan(angle));
}

void main() {
  // The world-space ray through this pixel.
  vec4 farPoint = uInverseViewProjection * vec4(vClipXY, 1.0, 1.0);
  vec3 rayDir = normalize(farPoint.xyz / farPoint.w - uCameraPosition);

  vec3 p = (uCameraPosition - uCenter) / uHorizonRadius; // position, hole units
  vec3 v = rayDir;                                       // direction (unit length)

  vec3 color = vec3(0.0);
  float alpha = 0.0;          // how opaque everything in front is so far
  vec3 hitPoint = vec3(0.0);  // first solid thing the ray hit (for depth)
  bool hasHit = false;

  // Impact parameter: how close the straight ray would pass. Far-off rays barely bend,
  // so skip the expensive march for them.
  vec3 angularMomentum = cross(p, v);
  float h2 = dot(angularMomentum, angularMomentum);
  float impact = sqrt(h2);
  const float INFLUENCE = 40.0;
  bool escaped = true;

  if (impact >= INFLUENCE) {
  // Approximate bending for rays far from the hole.
    v = bendTowardHole(v, p, 2.0 / impact);
  } else {
    // Jump straight to the edge of the region where bending matters.
    float b = dot(p, v);
    float c = dot(p, p) - INFLUENCE * INFLUENCE;
    if (c > 0.0) p += v * (-b - sqrt(max(b * b - c, 0.0)));

    float closest = 1e9;
    for (int i = 0; i < 220; i++) {
      float r2 = dot(p, p);
      float r = sqrt(r2);
      closest = min(closest, r);

      if (r < 1.0) {                       // fell through the event horizon
        if (!hasHit) { hitPoint = p; hasHit = true; }
        alpha = 1.0;
        escaped = false;
        break;
      }
      if (r > INFLUENCE && dot(p, v) > 0.0) break; // on its way out

      // Schwarzschild ray bending: a = -1.5 * h^2 * p / r^5.
      float dt = clamp(0.06 * r, 0.015, 0.6);
      vec3 previous = p;
      v += -1.5 * h2 * p / (r2 * r2 * r) * dt;
      p += v * dt;

      if (previous.y * p.y < 0.0) {
        vec3 q = mix(previous, p, previous.y / (previous.y - p.y));
        float rq = length(q.xz);
        if (rq > uDiskInner && rq < uDiskOuter) {
          vec4 gas = diskSample(q, normalize(v));
          color += (1.0 - alpha) * gas.rgb * gas.a;
          if (!hasHit && gas.a > 0.5) { hitPoint = q; hasHit = true; }
          alpha += (1.0 - alpha) * gas.a;
          if (alpha > 0.98) break;
        }
      }
    }
    // Add the remaining weak-field bend at the edge of the march region.
    if (escaped) {
      float rest = (2.0 / impact) * (1.0 - sqrt(max(1.0 - h2 / (INFLUENCE * INFLUENCE), 0.0)));
      v = bendTowardHole(normalize(v), p, rest * 0.5);
    }
    // Thin bright ring where light skims the photon sphere (r = 1.5).
    if (closest > 1.0) color += (1.0 - alpha) * vec3(1.0, 0.75, 0.5) * uDiskBrightness
                                * 0.6 * exp(-12.0 * abs(closest - 1.55));
  }

  color += (1.0 - alpha) * texture(uSkybox, normalize(v)).rgb;

  color = vec3(1.0) - exp(-color * 1.1);
  fragColor = vec4(color, 1.0);

  // Write depth at the first opaque hit so the ship can pass behind the hole.
  if (hasHit) {
    vec4 clip = uViewProjection * vec4(uCenter + hitPoint * uHorizonRadius, 1.0);
    gl_FragDepth = clamp(clip.z / clip.w * 0.5 + 0.5, 0.0, 1.0);
  } else {
    gl_FragDepth = 1.0;
  }
}
`;
export default shaderSource;
