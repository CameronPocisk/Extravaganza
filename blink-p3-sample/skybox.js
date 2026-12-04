// skybox.js — a star-field skybox drawn with its own shader program.
//
// How it works:
//   1. Six square images (one per cube face) are uploaded into ONE cube map texture.
//   2. Each frame we draw a full-screen quad at the far plane (shaders/skybox.vert).
//   3. For every pixel, the fragment shader (shaders/skybox.frag) turns the pixel
//      back into a direction in the world and samples the cube map in that direction.
//   Because we drop the camera's translation, the sky turns when the camera orbits
//   but never gets closer: it looks infinitely far away.

import { loadText, loadImage, createProgram, getUniforms } from './helpers.js';

const { mat4 } = glMatrix;

// Faces in the order WebGL expects them (+X, -X, +Y, -Y, +Z, -Z).
const STAR_FACES = ['px', 'nx', 'py', 'ny', 'pz', 'nz'].map(
  (face) => `models/skybox/stars_${face}.png`
);

export class Skybox {
  /** Load the shaders and the six face images, then build everything on the GPU. */
  static async create(gl, faceUrls = STAR_FACES) {
    const [vertexSource, fragmentSource, ...images] = await Promise.all([
      loadText('shaders/skybox.vert'),
      loadText('shaders/skybox.frag'),
      ...faceUrls.map(loadImage),
    ]);
    return new Skybox(gl, vertexSource, fragmentSource, images);
  }

  constructor(gl, vertexSource, fragmentSource, images) {
    this.gl = gl;
    this.tint = [1, 1, 1];

    this.program = createProgram(gl, vertexSource, fragmentSource);
    this.uniforms = getUniforms(gl, this.program, [
      'uSkybox', 'uViewDirectionProjectionInverse', 'uSkyTint', 'uTime',
      'uSunDirection', 'uSunColor',
    ]);

    // Full-screen quad: two triangles covering clip space from -1 to 1.
    this.vao = gl.createVertexArray();
    gl.bindVertexArray(this.vao);
    const quad = new Float32Array([-1, -1, 1, -1, -1, 1, -1, 1, 1, -1, 1, 1]);
    this.buffer = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, this.buffer);
    gl.bufferData(gl.ARRAY_BUFFER, quad, gl.STATIC_DRAW);
    gl.enableVertexAttribArray(0); // layout(location = 0) in skybox.vert
    gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
    gl.bindVertexArray(null);

    // Cube map texture: one image per face.
    this.texture = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_CUBE_MAP, this.texture);
    images.forEach((image, i) => {
      gl.texImage2D(gl.TEXTURE_CUBE_MAP_POSITIVE_X + i, 0, gl.RGBA, gl.RGBA,
                    gl.UNSIGNED_BYTE, image);
    });
    gl.generateMipmap(gl.TEXTURE_CUBE_MAP);
    gl.texParameteri(gl.TEXTURE_CUBE_MAP, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
    gl.texParameteri(gl.TEXTURE_CUBE_MAP, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_CUBE_MAP, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_CUBE_MAP, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  }

  /**
   * Draw the sky. Call this AFTER the ship: thanks to LEQUAL depth testing the sky
   * only fills pixels the ship didn't cover, so we don't shade hidden sky pixels.
   */
  draw(view, projection, timeSeconds, sunDirection, sunColor) {
    const gl = this.gl;

    // Keep only the camera's rotation: zero out the translation column.
    const viewDirection = mat4.clone(view);
    viewDirection[12] = 0;
    viewDirection[13] = 0;
    viewDirection[14] = 0;
    const viewDirectionProjection = mat4.multiply(mat4.create(), projection, viewDirection);
    const inverse = mat4.invert(mat4.create(), viewDirectionProjection);

    gl.useProgram(this.program);
    gl.uniformMatrix4fv(this.uniforms.uViewDirectionProjectionInverse, false, inverse);
    gl.uniform3fv(this.uniforms.uSkyTint, this.tint);
    gl.uniform1f(this.uniforms.uTime, timeSeconds);
    gl.uniform3fv(this.uniforms.uSunDirection, sunDirection);
    gl.uniform3fv(this.uniforms.uSunColor, sunColor);

    gl.activeTexture(gl.TEXTURE1); // unit 1, so it never fights the ship's texture on unit 0
    gl.bindTexture(gl.TEXTURE_CUBE_MAP, this.texture);
    gl.uniform1i(this.uniforms.uSkybox, 1);

    gl.depthFunc(gl.LEQUAL); // the quad sits exactly at depth 1.0 (the cleared value)
    gl.bindVertexArray(this.vao);
    gl.drawArrays(gl.TRIANGLES, 0, 6);
    gl.bindVertexArray(null);
    gl.depthFunc(gl.LESS);   // back to the default for everything else
  }
}
