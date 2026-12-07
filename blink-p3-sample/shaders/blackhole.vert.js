const shaderSource = String.raw`#version 300 es
// blackhole.vert — one full-screen quad. Every pixel then traces its own light
// ray past the black hole in blackhole.frag.

layout(location = 0) in vec2 aPosition; // corners of the screen, -1..1

out vec2 vClipXY;

void main() {
  vClipXY = aPosition;
  gl_Position = vec4(aPosition, 0.0, 1.0);
}
`;
export default shaderSource;
