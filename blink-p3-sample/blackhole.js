// blackhole.js — draws a black hole with an accretion disk (Level 4 scenery).
//
// It is one full-screen pass drawn AFTER the ship and the sky. Each pixel traces a
// light ray past the hole (see shaders/blackhole.frag.js) and writes its own depth,
// so the ship correctly passes in front of and behind the hole.

import { createProgram, getUniforms } from './helpers.js';
import blackholeVertexSource from './shaders/blackhole.vert.js';
import blackholeFragmentSource from './shaders/blackhole.frag.js';

const { mat4 } = glMatrix;

export class BlackHole {
  constructor(gl, {
    center = [0, 0, 0],
    horizonRadius = 0.55,   // world units; the ship's model is about 2 units long before scaling
    diskInner = 2.6,        // disk edges, in multiples of the horizon radius
    diskOuter = 7.5,
  } = {}) {
    this.gl = gl;
    this.center = center;
    this.horizonRadius = horizonRadius;
    this.diskInner = diskInner;
    this.diskOuter = diskOuter;
    this.brightness = 1;          // changed every frame by level4.js (flicker, music)
    this.tint = [1, 1, 1];        // changed every frame by level4.js (color drift)

    this.program = createProgram(gl, blackholeVertexSource, blackholeFragmentSource);
    this.uniforms = getUniforms(gl, this.program, [
      'uInverseViewProjection', 'uViewProjection', 'uCameraPosition', 'uCenter',
      'uHorizonRadius', 'uDiskInner', 'uDiskOuter', 'uDiskBrightness', 'uDiskTint',
      'uTime', 'uDiskRotation', 'uSkybox',
    ]);

    // Full-screen quad: two triangles covering clip space.
    this.vao = gl.createVertexArray();
    gl.bindVertexArray(this.vao);
    this.buffer = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, this.buffer);
    gl.bufferData(gl.ARRAY_BUFFER,
      new Float32Array([-1, -1, 1, -1, -1, 1, -1, 1, 1, -1, 1, 1]), gl.STATIC_DRAW);
    gl.enableVertexAttribArray(0);
    gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
    gl.bindVertexArray(null);
  }

  /** Where the disk's light comes from, for lighting the ship. */
  get lightPosition() { return this.center; }

  /** Draw the hole over the sky. `skyboxTexture` is the star cube map (for lensing). */
  draw({ view, projection, cameraPosition, seconds, diskRotation = 0, skyboxTexture }) {
    const gl = this.gl;
    const viewProjection = mat4.multiply(mat4.create(), projection, view);
    const inverse = mat4.invert(mat4.create(), viewProjection);

    gl.useProgram(this.program);
    gl.uniformMatrix4fv(this.uniforms.uInverseViewProjection, false, inverse);
    gl.uniformMatrix4fv(this.uniforms.uViewProjection, false, viewProjection);
    gl.uniform3fv(this.uniforms.uCameraPosition, cameraPosition);
    gl.uniform3fv(this.uniforms.uCenter, this.center);
    gl.uniform1f(this.uniforms.uHorizonRadius, this.horizonRadius);
    gl.uniform1f(this.uniforms.uDiskInner, this.diskInner);
    gl.uniform1f(this.uniforms.uDiskOuter, this.diskOuter);
    gl.uniform1f(this.uniforms.uDiskBrightness, this.brightness);
    gl.uniform3fv(this.uniforms.uDiskTint, this.tint);
    gl.uniform1f(this.uniforms.uTime, seconds);
    gl.uniform1f(this.uniforms.uDiskRotation, diskRotation);

    gl.activeTexture(gl.TEXTURE1); // same unit the skybox uses
    gl.bindTexture(gl.TEXTURE_CUBE_MAP, skyboxTexture);
    gl.uniform1i(this.uniforms.uSkybox, 1);

    gl.depthFunc(gl.LEQUAL);       // background pixels write depth 1.0
    gl.bindVertexArray(this.vao);
    gl.drawArrays(gl.TRIANGLES, 0, 6);
    gl.bindVertexArray(null);
    gl.depthFunc(gl.LESS);
  }
}
