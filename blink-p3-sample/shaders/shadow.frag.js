const shaderSource = String.raw`#version 300 es
// shadow.frag — PASS 1 of shadow mapping.
// No color output at all: the GPU writes each fragment's depth into the
// shadow map (a depth texture) automatically. That depth texture IS the result.
precision highp float;

void main() {}
`;
export default shaderSource;
