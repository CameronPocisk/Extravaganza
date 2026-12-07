// Depth map used for sun shadows.

import { createProgram, getUniforms } from './helpers.js';
import shadowVertexSource from './shaders/shadow.vert.js';
import shadowFragmentSource from './shaders/shadow.frag.js';

export class ShadowMap {
  static async create(gl, size = 2048) {
    return new ShadowMap(gl, size, shadowVertexSource, shadowFragmentSource);
  }

  constructor(gl, size, vertexSource, fragmentSource) {
    this.gl = gl;
    this.size = size;
    this.program = createProgram(gl, vertexSource, fragmentSource);
    this.uniforms = getUniforms(gl, this.program, [
      'uModel', 'uLightViewProjection', 'uTime', 'uPulseX', 'uPulseY', 'uPulseZ',
    ]);

    this.texture = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, this.texture);
    gl.texStorage2D(gl.TEXTURE_2D, 1, gl.DEPTH_COMPONENT24, size, size);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_COMPARE_MODE, gl.COMPARE_REF_TO_TEXTURE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_COMPARE_FUNC, gl.LEQUAL);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);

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

  /** Begin the shadow pass. */
  begin(lightViewProjection, timeSeconds, pulseX, pulseY, pulseZ) {
    const gl = this.gl;
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.framebuffer);
    gl.viewport(0, 0, this.size, this.size);
    gl.clear(gl.DEPTH_BUFFER_BIT);
    // Reduce shadow acne.
    gl.enable(gl.POLYGON_OFFSET_FILL);
    gl.polygonOffset(2.0, 4.0);
    gl.useProgram(this.program);
    gl.uniformMatrix4fv(this.uniforms.uLightViewProjection, false, lightViewProjection);
    gl.uniform1f(this.uniforms.uTime, timeSeconds);
    gl.uniform1i(this.uniforms.uPulseX, pulseX ? 1 : 0);
    gl.uniform1i(this.uniforms.uPulseY, pulseY ? 1 : 0);
    gl.uniform1i(this.uniforms.uPulseZ, pulseZ ? 1 : 0);
  }

  /** Add an object to the shadow map. */
  drawObject(vao, indexCount, modelMatrix) {
    const gl = this.gl;
    gl.uniformMatrix4fv(this.uniforms.uModel, false, modelMatrix);
    gl.bindVertexArray(vao);
    gl.drawElements(gl.TRIANGLES, indexCount, gl.UNSIGNED_INT, 0);
    gl.bindVertexArray(null);
  }

  /** Restore the default framebuffer. */
  end() {
    const gl = this.gl;
    gl.disable(gl.POLYGON_OFFSET_FILL);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
  }
}
