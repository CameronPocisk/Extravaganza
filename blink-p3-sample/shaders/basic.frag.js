const shaderSource = String.raw`#version 300 es
// basic.frag — STUDENT FILE. Decides the color of each pixel.
// Now: Blinn-Phong lighting from a point light (the sun), with shadow mapping.
precision highp float;
precision highp sampler2DShadow;

in vec2 vTexCoord;
in vec3 vWorldNormal;   // interpolated normals are no longer unit length: normalize() before use
in vec3 vWorldPosition;

uniform sampler2D uTexture;
uniform sampler2D uTexture2;  // second texture to blend in (Level 2)
uniform float uTextureBlend;  // 0 = only uTexture, 1 = only uTexture2
uniform bool uHasTexture;     // false if the model has no texture coordinates
uniform bool uInvertColors;   // Level 3: invert the final shader color
uniform vec3 uFallbackColor;  // used when uHasTexture is false
uniform float uTime;          // seconds, wraps around every 1000 s (see main.js)

// --- Light 1: the sun, a POINT light (has a position; light spreads out from it) ---
uniform bool uSunOn;
uniform bool uCycleSunColor; // true for Level 3's animated SpecialSun
uniform float uSunIntensity;
uniform vec3 uLightPosition;  // world space
uniform vec3 uLightColor;
uniform vec3 uAmbientColor;   // faint light from everywhere, so shadows aren't pure black
uniform vec3 uCameraPosition; // needed for specular highlights

// --- Light 2: starlight, a DIRECTIONAL light (only a direction; same everywhere) ---
uniform vec3 uDirLightDirection; // unit vector pointing TOWARD the light
uniform vec3 uDirLightColor;     // (0,0,0) when switched off

// --- Material ---
uniform float uShininess;     // bigger = smaller, sharper highlight
uniform float uSpecularStrength;

// --- Shadows ---
uniform sampler2DShadow uShadowMap;  // depth of the scene as seen from the sun
uniform mat4 uLightViewProjection;   // world space -> the sun's clip space
uniform bool uShadowsOn;
uniform bool uLightingOn;     // false on Level 0: plain texture color, like the starter

out vec4 fragColor;

// How much of this pixel the sun can see: 1 = fully lit, 0 = fully in shadow.
float sunVisibility(vec3 normal, vec3 toLight) {
  if (!uShadowsOn) return 1.0;

  // Where does this pixel land in the sun's view?
  vec4 lightClip = uLightViewProjection * vec4(vWorldPosition, 1.0);
  vec3 lightCoords = lightClip.xyz / lightClip.w * 0.5 + 0.5; // -1..1 -> 0..1
  if (lightCoords.z > 1.0 || any(lessThan(lightCoords.xy, vec2(0.0))) ||
      any(greaterThan(lightCoords.xy, vec2(1.0)))) {
    return 1.0; // outside what the sun's shadow map covers
  }

  // Small extra bias, bigger on surfaces the sun hits at a grazing angle.
  float bias = max(0.0015 * (1.0 - dot(normal, toLight)), 0.0003);
  float pixelDepth = lightCoords.z - bias;

  // Percentage-closer filtering: average a 3x3 block of shadow-map tests for soft edges.
  vec2 texel = 1.0 / vec2(textureSize(uShadowMap, 0));
  float lit = 0.0;
  for (int x = -1; x <= 1; x++) {
    for (int y = -1; y <= 1; y++) {
      // texture() on a sampler2DShadow compares pixelDepth with the stored depth
      lit += texture(uShadowMap, vec3(lightCoords.xy + vec2(x, y) * texel, pixelDepth));
    }
  }
  return lit / 9.0;
}

// Blinn-Phong for one light: diffuse (Lambert) + specular (half vector).
vec3 blinnPhong(vec3 normal, vec3 toLight, vec3 toCamera, vec3 baseColor) {
  float diffuse = max(dot(normal, toLight), 0.0);
  if (diffuse == 0.0) return vec3(0.0);           // light is behind the surface
  vec3 halfway = normalize(toLight + toCamera);   // Blinn's half vector
  float specular = pow(max(dot(normal, halfway), 0.0), uShininess) * uSpecularStrength;
  return baseColor * diffuse + vec3(specular);
}

vec3 hsvToRgb(float hue) {
  return clamp(abs(mod(hue * 6.0 + vec3(0.0, 4.0, 2.0), 6.0) - 3.0) - 1.0,
               0.0, 1.0);
}

void main() {
  //base color for the pixel comes from the texture, if a texture is present
  //  else a fallback color
  vec3 baseColor = uHasTexture
      ? mix(texture(uTexture, vTexCoord).rgb, texture(uTexture2, vTexCoord).rgb, uTextureBlend)
      : uFallbackColor;

  if (!uLightingOn) {
    if (uInvertColors) baseColor = vec3(1.0) - baseColor;
    fragColor = vec4(baseColor, 1.0);
    return;
  }

  vec3 normal = normalize(vWorldNormal);
  vec3 toCamera = normalize(uCameraPosition - vWorldPosition);

  // Ambient: a little light from everywhere.
  vec3 color = baseColor * uAmbientColor;

  // Sun (point light): direction depends on where this pixel is. Casts shadows.
  if (uSunOn) {
    vec3 toSun = normalize(uLightPosition - vWorldPosition);
    vec3 sunColor = uLightColor;
    if (uCycleSunColor) {
      float pulse = 1.0 + 0.04 * sin(uTime * 2.0);
      sunColor = hsvToRgb(fract(uTime * 0.1)) * uSunIntensity * pulse;
    }
    color += sunVisibility(normal, toSun) * sunColor * blinnPhong(normal, toSun, toCamera, baseColor);
  }

  // Starlight (directional light): the same direction for every pixel.
  color += uDirLightColor * blinnPhong(normal, uDirLightDirection, toCamera, baseColor);

  if (uInvertColors) color = vec3(1.0) - clamp(color, 0.0, 1.0);
  fragColor = vec4(color, 1.0);
}
`;
export default shaderSource;
