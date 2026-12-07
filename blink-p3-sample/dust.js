// Dust particles around the black hole, rendered as glowing points.

import { createProgram, getUniforms } from './helpers.js';
import dustVertexSource from './shaders/dust.vert.js';
import glowFragmentSource from './shaders/glowpoint.frag.js';
import { drawGlowPoints } from './shiplights.js';

export class DustField {
  constructor(gl, { center = [0, 0, 0], holeSize = 1, count = 6000, inner = 3.2, outer = 17 } = {}) {
    this.gl = gl;
    this.center = center;
    this.holeSize = holeSize;
    this.count = count;
    this.program = createProgram(gl, dustVertexSource, glowFragmentSource);
    this.uniforms = getUniforms(gl, this.program, [
      'uViewProjection', 'uPixelsPerUnit', 'uMinPixels',
      'uTime', 'uCenter', 'uHoleSize', 'uLightColor',
    ]);

    // Store each particle's radius, phase, height, and seed.
    const orbits = new Float32Array(count * 4);
    for (let i = 0; i < count; i++) {
      const radius = holeSize * (inner + (outer - inner) * Math.pow(Math.random(), 0.8));
      const height = gaussian() * (0.15 + 0.06 * radius);
      orbits.set([radius, Math.random() * Math.PI * 2, height, Math.random()], i * 4);
    }

    this.vao = gl.createVertexArray();
    gl.bindVertexArray(this.vao);
    this.buffer = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, this.buffer);
    gl.bufferData(gl.ARRAY_BUFFER, orbits, gl.STATIC_DRAW);
    gl.enableVertexAttribArray(0);
    gl.vertexAttribPointer(0, 4, gl.FLOAT, false, 0, 0);
    gl.bindVertexArray(null);
  }

  draw({ view, projection, seconds }, lightColor) {
    const gl = this.gl;
    gl.useProgram(this.program);
    gl.uniform1f(this.uniforms.uTime, seconds);
    gl.uniform3fv(this.uniforms.uCenter, this.center);
    gl.uniform1f(this.uniforms.uHoleSize, this.holeSize);
    gl.uniform3fv(this.uniforms.uLightColor, lightColor);
    drawGlowPoints(gl, this, view, projection, this.count, 1.2);
  }
}

function gaussian() {
  return Math.sqrt(-2 * Math.log(1 - Math.random())) * Math.cos(2 * Math.PI * Math.random());
}
