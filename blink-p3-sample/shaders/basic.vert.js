const shaderSource = String.raw`#version 300 es
// basic.vert — STUDENT FILE. Transforms each vertex and passes data to the fragment shader.

// Attribute locations are fixed here so main.js can use the same numbers
// (see ATTRIB in main.js) without looking them up.
layout(location = 0) in vec3 aPosition;
layout(location = 1) in vec3 aNormal;
layout(location = 2) in vec2 aTexCoord;

uniform mat4 uModel;         // object space -> world space
uniform mat4 uView;          // world space  -> camera (view) space
uniform mat4 uProjection;    // view space   -> clip space
uniform mat3 uNormalMatrix;  // transforms normals into world space (inverse transpose of uModel)
uniform float uTime;          // seconds, used for the subtle vertex pulse
uniform bool uPulseX;
uniform bool uPulseY;
uniform bool uPulseZ;
uniform bool uTextureShiftOn;
uniform bool uInvertOddNormals;

out vec2 vTexCoord;
out vec3 vWorldNormal;   // not used yet; ready for lighting
out vec3 vWorldPosition; // not used yet; ready for lighting

void main() {
  float amount = 0.20 * sin(uTime * 2.5);
  vec3 pulseScale = vec3(
    uPulseX ? 1.0 + amount : 1.0,
    uPulseY ? 1.0 + amount : 1.0,
    uPulseZ ? 1.0 + amount : 1.0);
  vec4 worldPosition = uModel * vec4(aPosition * pulseScale, 1.0);

  float textureOffset = uTextureShiftOn ? 0.25 * sin(uTime * 2.5) : 0.0;
  vTexCoord = aTexCoord + vec2(textureOffset, 0.0);
  vec3 objectNormal = aNormal / pulseScale;
  if (uInvertOddNormals && (gl_VertexID % 2 == 1)) objectNormal = objectNormal * -.1;
  vWorldNormal = uNormalMatrix * objectNormal;
  vWorldPosition = worldPosition.xyz;

  gl_Position = uProjection * uView * worldPosition;
}
`;
export default shaderSource;
