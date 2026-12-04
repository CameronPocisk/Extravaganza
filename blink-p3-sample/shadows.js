// shadows.js — a shadow map: the scene's depth as seen from the sun.
//
// Shadow mapping takes two passes every frame:
//   PASS 1 (this file): render the scene from the sun into a depth texture.
//          Each texel stores "the distance to the closest thing the sun sees".
//   PASS 2 (basic.frag): for each pixel on screen, find where it lands in the
//          sun's view. If it is FARTHER from the sun than the stored depth,
//          something is between it and the sun, so it is in shadow.

import { loadText, createProgram, getUniforms } from './helpers.js';

export class ShadowMap {
  static async create(gl, size = 2048) {
    const [vertexSource, fragmentSource] = await Promise.all([
      loadText('shaders/shadow.vert'),
      loadText('shaders/shadow.frag'),
    ]);
    return new ShadowMap(gl, size, vertexSource, fragmentSource);
  }

  constructor(gl, size, vertexSource, fragmentSource) {
    this.gl = gl;
    this.size = size;
    this.program = createProgram(gl, vertexSource, fragmentSource);
    this.uniforms = getUniforms(gl, this.program, ['uModel', 'uLightViewProjection']);

    // A depth texture to render into.
    this.texture = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, this.texture);
    gl.texStorage2D(gl.TEXTURE_2D, 1, gl.DEPTH_COMPONENT24, size, size);
    // COMPARE mode: sampling it with a sampler2DShadow returns "lit fraction"
    // (0..1) instead of a raw depth, and LINEAR gives free soft-ish edges.
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_COMPARE_MODE, gl.COMPARE_REF_TO_TEXTURE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_COMPARE_FUNC, gl.LEQUAL);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);

    // A framebuffer whose only attachment is that depth texture (no color).
    this.framebuffer = gl.createFramebuffer();
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.framebuffer);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.TEXTURE_2D, this.texture, 0);
    gl.drawBuffers([gl.NONE]);
    gl.readBuffer(gl.NONE);
    const status = gl.checkFramebufferStatus(gl.FRAMEBUFFER);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    if (status !== gl.FRAMEBUFFER_COMPLETE) {
      throw new Error(`Shadow map framebuffer is incomplete (status 0x${status.toString(16)}).`);
    }
  }

  /** Start PASS 1: draw into the shadow map from the sun's point of view. */
  begin(lightViewProjection) {
    const gl = this.gl;
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.framebuffer);
    gl.viewport(0, 0, this.size, this.size);
    gl.clear(gl.DEPTH_BUFFER_BIT);
    // Push depths slightly away from the sun so surfaces don't shadow
    // themselves in a striped pattern ("shadow acne").
    gl.enable(gl.POLYGON_OFFSET_FILL);
    gl.polygonOffset(2.0, 4.0);
    gl.useProgram(this.program);
    gl.uniformMatrix4fv(this.uniforms.uLightViewProjection, false, lightViewProjection);
  }

  /** Draw one object into the shadow map. Its VAO must have positions at location 0. */
  drawObject(vao, indexCount, modelMatrix) {
    const gl = this.gl;
    gl.uniformMatrix4fv(this.uniforms.uModel, false, modelMatrix);
    gl.bindVertexArray(vao);
    gl.drawElements(gl.TRIANGLES, indexCount, gl.UNSIGNED_INT, 0);
    gl.bindVertexArray(null);
  }

  /** End PASS 1: go back to drawing on the screen. */
  end() {
    const gl = this.gl;
    gl.disable(gl.POLYGON_OFFSET_FILL);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
  }
}
