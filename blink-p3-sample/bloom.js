// bloom.js — a glow (bloom) post-process: bright things get a soft haze around them,
// like a camera lens catching strong light.
//
// How it works each frame:
//   begin(): the scene is drawn into an offscreen framebuffer instead of the screen
//            (multisampled, so edges stay smooth).
//   end():   1. copy (resolve) it into a texture,
//            2. keep only the bright pixels, at half size,
//            3. blur them (two sizes: a tight glow and a wide haze),
//            4. draw the scene to the screen with the blur added on top.
//
// A level turns it on by setting `renderTarget: bloom` in its settings (see scene.js).

import { createProgram, getUniforms } from './helpers.js';
import {
  bloomVertexSource, brightFragmentSource, blurFragmentSource, compositeFragmentSource,
} from './shaders/bloom.glsl.js';

export class Bloom {
  constructor(gl, { threshold = 0.55, strength = 0.9 } = {}) {
    this.gl = gl;
    this.threshold = threshold;
    this.strength = strength;
    this.width = 0;
    this.height = 0;

    this.brightProgram = createProgram(gl, bloomVertexSource, brightFragmentSource);
    this.blurProgram = createProgram(gl, bloomVertexSource, blurFragmentSource);
    this.compositeProgram = createProgram(gl, bloomVertexSource, compositeFragmentSource);
    this.brightUniforms = getUniforms(gl, this.brightProgram, ['uImage', 'uThreshold']);
    this.blurUniforms = getUniforms(gl, this.blurProgram, ['uImage', 'uDirection']);
    this.compositeUniforms = getUniforms(gl, this.compositeProgram,
      ['uScene', 'uGlowNear', 'uGlowWide', 'uStrength']);
    this.emptyVao = gl.createVertexArray(); // the full-screen triangle needs no buffers
    this.samples = Math.min(4, gl.getParameter(gl.MAX_SAMPLES));
  }

  /** Called by scene.js before drawing the frame: draw into our offscreen buffer. */
  begin(width, height) {
    if (width !== this.width || height !== this.height) this._resize(width, height);
    this.gl.bindFramebuffer(this.gl.FRAMEBUFFER, this.msaaFramebuffer);
  }

  /** Called by scene.js after everything is drawn: add the glow and show it on screen. */
  end() {
    const gl = this.gl;
    const { width, height } = this;

    // 1. Resolve the multisampled image into a normal texture.
    gl.bindFramebuffer(gl.READ_FRAMEBUFFER, this.msaaFramebuffer);
    gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, this.scene.framebuffer);
    gl.blitFramebuffer(0, 0, width, height, 0, 0, width, height, gl.COLOR_BUFFER_BIT, gl.NEAREST);

    gl.disable(gl.DEPTH_TEST);
    gl.bindVertexArray(this.emptyVao);

    // 2. Bright parts only, at half size.
    this._pass(this.brightProgram, this.half[0], this.scene.texture, (u) => {
      gl.uniform1f(this.brightUniforms.uThreshold, this.threshold);
    }, this.brightUniforms);

    // 3. Tight glow: blur at half size. Wide haze: shrink to quarter size and blur twice.
    this._blur(this.half[0], this.half[1]);
    this._copy(this.half[0], this.quarter[0]);
    this._blur(this.quarter[0], this.quarter[1]);
    this._blur(this.quarter[0], this.quarter[1]);

    // 4. Scene + glow, onto the screen.
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.viewport(0, 0, width, height);
    gl.useProgram(this.compositeProgram);
    this._bindTexture(0, this.scene.texture, this.compositeUniforms.uScene);
    this._bindTexture(1, this.half[0].texture, this.compositeUniforms.uGlowNear);
    this._bindTexture(2, this.quarter[0].texture, this.compositeUniforms.uGlowWide);
    gl.uniform1f(this.compositeUniforms.uStrength, this.strength);
    gl.drawArrays(gl.TRIANGLES, 0, 3);

    gl.bindVertexArray(null);
    gl.enable(gl.DEPTH_TEST);
  }

  // --- helpers ------------------------------------------------------------------------

  /** Blur `a` in place, using `b` as scratch: sideways into b, then up-down back into a. */
  _blur(a, b) {
    this._pass(this.blurProgram, b, a.texture, () => {
      this.gl.uniform2f(this.blurUniforms.uDirection, 1 / a.width, 0);
    }, this.blurUniforms);
    this._pass(this.blurProgram, a, b.texture, () => {
      this.gl.uniform2f(this.blurUniforms.uDirection, 0, 1 / b.height);
    }, this.blurUniforms);
  }

  /** Copy (and shrink) one texture into another target. */
  _copy(from, to) {
    this._pass(this.blurProgram, to, from.texture, () => {
      this.gl.uniform2f(this.blurUniforms.uDirection, 0, 0);
    }, this.blurUniforms);
  }

  /** Run `program` over the whole of `target`, reading `inputTexture`. */
  _pass(program, target, inputTexture, setUniforms, uniforms) {
    const gl = this.gl;
    gl.bindFramebuffer(gl.FRAMEBUFFER, target.framebuffer);
    gl.viewport(0, 0, target.width, target.height);
    gl.useProgram(program);
    this._bindTexture(0, inputTexture, uniforms.uImage);
    setUniforms();
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  }

  _bindTexture(unit, texture, location) {
    const gl = this.gl;
    gl.activeTexture(gl.TEXTURE0 + unit);
    gl.bindTexture(gl.TEXTURE_2D, texture);
    gl.uniform1i(location, unit);
  }

  /** (Re)create all the offscreen buffers for a new canvas size. */
  _resize(width, height) {
    const gl = this.gl;
    this.width = width;
    this.height = height;
    this._deleteTargets();

    // Multisampled color + depth: what the scene is actually drawn into.
    this.msaaFramebuffer = gl.createFramebuffer();
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.msaaFramebuffer);
    this.msaaColor = gl.createRenderbuffer();
    gl.bindRenderbuffer(gl.RENDERBUFFER, this.msaaColor);
    gl.renderbufferStorageMultisample(gl.RENDERBUFFER, this.samples, gl.RGBA8, width, height);
    gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.RENDERBUFFER, this.msaaColor);
    this.msaaDepth = gl.createRenderbuffer();
    gl.bindRenderbuffer(gl.RENDERBUFFER, this.msaaDepth);
    gl.renderbufferStorageMultisample(gl.RENDERBUFFER, this.samples, gl.DEPTH_COMPONENT24, width, height);
    gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.RENDERBUFFER, this.msaaDepth);

    this.scene = this._createTarget(width, height);
    const hw = Math.max(1, width >> 1), hh = Math.max(1, height >> 1);
    const qw = Math.max(1, width >> 2), qh = Math.max(1, height >> 2);
    this.half = [this._createTarget(hw, hh), this._createTarget(hw, hh)];
    this.quarter = [this._createTarget(qw, qh), this._createTarget(qw, qh)];
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
  }

  _createTarget(width, height) {
    const gl = this.gl;
    const texture = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, texture);
    gl.texStorage2D(gl.TEXTURE_2D, 1, gl.RGBA8, width, height);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    const framebuffer = gl.createFramebuffer();
    gl.bindFramebuffer(gl.FRAMEBUFFER, framebuffer);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, texture, 0);
    return { texture, framebuffer, width, height };
  }

  _deleteTargets() {
    const gl = this.gl;
    if (!this.scene) return;
    gl.deleteFramebuffer(this.msaaFramebuffer);
    gl.deleteRenderbuffer(this.msaaColor);
    gl.deleteRenderbuffer(this.msaaDepth);
    for (const t of [this.scene, ...this.half, ...this.quarter]) {
      gl.deleteTexture(t.texture);
      gl.deleteFramebuffer(t.framebuffer);
    }
  }
}
