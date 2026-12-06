const shaderSource = String.raw`#version 300 es
layout(location = 0) in vec3 aPosition;

uniform mat4 uModel;
uniform mat4 uView;
uniform mat4 uProjection;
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
  gl_Position = uProjection * uView * uModel * vec4(aPosition * pulseScale, 1.0);
}
`;
export default shaderSource;
