const shaderSource = String.raw`#version 300 es
// shadow.vert — PASS 1 of shadow mapping.
// Draws the scene from the SUN's point of view. We only care about depth
// (how far each surface is from the sun), so position is the only input.

layout(location = 0) in vec3 aPosition;

uniform mat4 uModel;               // object space -> world space
uniform mat4 uLightViewProjection; // world space -> the sun's clip space
uniform float uTime;
uniform bool uPulseX;
uniform bool uPulseY;
uniform bool uPulseZ;

void main() {
  float amount = 0.20 * sin(uTime * 2.5);
  vec3 pulseScale = vec3(
    uPulseX ? 1.0 + amount : 1.0,
    uPulseY ? 1.0 + amount : 1.0,
    uPulseZ ? 1.0 + amount : 1.0);
  gl_Position = uLightViewProjection * uModel * vec4(aPosition * pulseScale, 1.0);
}
`;
export default shaderSource;
