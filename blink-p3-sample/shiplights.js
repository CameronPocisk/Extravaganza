// shiplights.js — blinking navigation lights and engine glow on the Ranger.
//
// Each light is a point in the SHIP's own (model) space. Every frame we move it into
// the world with the ship's model matrix, so the lights ride along with the ship,
// then draw it as a glowing point sprite (shaders/glowpoint.*).

import { createProgram, getUniforms } from './helpers.js';
import glowVertexSource from './shaders/glowpoint.vert.js';
import glowFragmentSource from './shaders/glowpoint.frag.js';

const { mat4, vec3 } = glMatrix;

// Positions are in the loaded model's space: centered, longest side 2, nose toward +z.
// Like real aircraft: red on the left (port) wingtip, green on the right (starboard).
const LIGHTS = [
  { name: 'port',      position: [0.56, -0.11, -0.29],  color: [1.0, 0.12, 0.1],  size: 0.12 },
  { name: 'starboard', position: [-0.56, -0.09, -0.29], color: [0.1, 1.0, 0.3],   size: 0.12 },
  { name: 'beacon',    position: [0.0, 0.17, -0.45],    color: [1.0, 0.2, 0.1],   size: 0.14 },
  { name: 'strobe',    position: [0.0, -0.05, -0.98],   color: [1.0, 1.0, 1.0],   size: 0.16 },
  { name: 'engine',    position: [0.0, -0.07, -1.02],   color: [0.55, 0.75, 1.0], size: 0.45 },
  { name: 'cockpit',   position: [0.0, 0.1, -0.1],      color: [1.0, 0.8, 0.55],  size: 0.16 },
];

/** How bright each light is at time t (seconds): the blink patterns. */
function intensity(name, t, energy) {
  switch (name) {
    case 'port':
    case 'starboard': return 1.6;                              // steady
    case 'beacon':    return 0.4 + 1.6 * Math.pow(Math.max(Math.sin(t * Math.PI * 1.2), 0), 3); // slow pulse
    case 'strobe': {                                           // double flash every 1.6 s
      const f = t % 1.6;
      return (f < 0.05 || (f > 0.16 && f < 0.21)) ? 4.0 : 0.0;
    }
    case 'engine':    return 1.6 * (0.95 + 0.05 * Math.sin(t * 3.1) * Math.sin(t * 1.7)) * (1 + energy);
    case 'cockpit':   return 0.55;
    default:          return 1;
  }
}

export class ShipLights {
  constructor(gl) {
    this.gl = gl;
    this.program = createProgram(gl, glowVertexSource, glowFragmentSource);
    this.uniforms = getUniforms(gl, this.program, ['uViewProjection', 'uPixelsPerUnit', 'uMinPixels']);

    // One interleaved buffer: position (3), color + intensity (4), size (1) per light.
    this.data = new Float32Array(LIGHTS.length * 8);
    this.vao = gl.createVertexArray();
    gl.bindVertexArray(this.vao);
    this.buffer = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, this.buffer);
    gl.bufferData(gl.ARRAY_BUFFER, this.data.byteLength, gl.DYNAMIC_DRAW);
    const stride = 8 * 4;
    gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 3, gl.FLOAT, false, stride, 0);
    gl.enableVertexAttribArray(1); gl.vertexAttribPointer(1, 4, gl.FLOAT, false, stride, 12);
    gl.enableVertexAttribArray(2); gl.vertexAttribPointer(2, 1, gl.FLOAT, false, stride, 28);
    gl.bindVertexArray(null);
  }

  /**
   * Draw the lights for a ship placed with `shipMatrix`.
   * `shipScale`: how much the ship is scaled (glow sizes are given for an unscaled model).
   */
  draw({ view, projection, seconds }, shipMatrix, shipScale = 1, energy = 0) {
    const gl = this.gl;
    const world = vec3.create();
    LIGHTS.forEach((light, i) => {
      vec3.transformMat4(world, light.position, shipMatrix);
      this.data.set(world, i * 8);
      this.data.set(light.color, i * 8 + 3);
      this.data[i * 8 + 6] = intensity(light.name, seconds, energy);
      this.data[i * 8 + 7] = light.size * shipScale;
    });
    gl.bindBuffer(gl.ARRAY_BUFFER, this.buffer);
    gl.bufferSubData(gl.ARRAY_BUFFER, 0, this.data);

    drawGlowPoints(gl, this, view, projection, LIGHTS.length, 3.0);
  }
}

/** Shared by the ship lights and the dust: additive point sprites, depth-tested, no depth writes. */
export function drawGlowPoints(gl, layer, view, projection, count, minPixels) {
  const viewProjection = mat4.multiply(mat4.create(), projection, view);
  gl.useProgram(layer.program);
  gl.uniformMatrix4fv(layer.uniforms.uViewProjection, false, viewProjection);
  gl.uniform1f(layer.uniforms.uPixelsPerUnit, gl.drawingBufferHeight * projection[5] / 2);
  gl.uniform1f(layer.uniforms.uMinPixels, minPixels * (window.devicePixelRatio || 1));

  gl.enable(gl.BLEND);
  gl.blendFunc(gl.ONE, gl.ONE);   // additive: light adds up
  gl.depthMask(false);            // hidden behind solid things, but doesn't hide anything
  gl.bindVertexArray(layer.vao);
  gl.drawArrays(gl.POINTS, 0, count);
  gl.bindVertexArray(null);
  gl.depthMask(true);
  gl.disable(gl.BLEND);
}
