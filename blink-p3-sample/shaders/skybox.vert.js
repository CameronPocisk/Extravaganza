const shaderSource = String.raw`#version 300 es
// skybox.vert — draws one full-screen quad (two triangles) at the far plane.
// The fragment shader turns each pixel back into a view direction and looks the
// color up in the star cube map, so the sky stays "infinitely far away".

layout(location = 0) in vec2 aPosition; // corners of the screen, -1..1

out vec4 vClipPosition;

void main() {
  // z = 1.0 puts the quad exactly on the far plane. With gl.depthFunc(gl.LEQUAL)
  // it is only drawn where nothing else (the ship) is already in front.
  vClipPosition = vec4(aPosition, 1.0, 1.0);
  gl_Position = vClipPosition;
}
`;
export default shaderSource;
