#version 300 es
// shadow.vert — PASS 1 of shadow mapping.
// Draws the scene from the SUN's point of view. We only care about depth
// (how far each surface is from the sun), so position is the only input.

layout(location = 0) in vec3 aPosition;

uniform mat4 uModel;               // object space -> world space
uniform mat4 uLightViewProjection; // world space -> the sun's clip space

void main() {
  gl_Position = uLightViewProjection * uModel * vec4(aPosition, 1.0);
}
