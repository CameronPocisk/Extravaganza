// A configurable point light with a small emissive sphere to show its position.
import { createProgram, getUniforms } from './helpers.js';
import specialSunVertexSource from './shaders/specialSun.vert.js';
import specialSunFragmentSource from './shaders/specialSun.frag.js';

const { mat4, vec3 } = glMatrix;

export class SpecialSun {
  constructor({ angle = 40, height = 3.5, distance = 9, color = '#fff2d9', intensity = 1, radius = 0.28 } = {}) {
    this.angle = angle;
    this.height = height;
    this.distance = distance;
    this.color = color;
    this.intensity = intensity;
    this.radius = radius;
    this.gl = null;
    this.program = null;
    this.uniforms = null;
    this.vao = null;
    this.indexCount = 0;
  }

  get angle() { return this._angle; }
  set angle(value) { this._angle = finiteNumber(value, 'angle'); }

  get height() { return this._height; }
  set height(value) { this._height = finiteNumber(value, 'height'); }

  get distance() { return this._distance; }
  set distance(value) {
    value = finiteNumber(value, 'distance');
    if (value <= 0) throw new RangeError('distance must be greater than zero.');
    this._distance = value;
  }

  get color() { return this._color; }
  set color(value) {
    if (typeof value !== 'string' || !/^#[\da-f]{6}$/i.test(value)) {
      throw new TypeError('color must be a six-digit hex string, such as #fff2d9.');
    }
    this._color = value;
  }

  get intensity() { return this._intensity; }
  set intensity(value) {
    value = finiteNumber(value, 'intensity');
    if (value < 0) throw new RangeError('intensity cannot be negative.');
    this._intensity = value;
  }

  get radius() { return this._radius; }
  set radius(value) {
    value = finiteNumber(value, 'radius');
    if (value <= 0) throw new RangeError('radius must be greater than zero.');
    this._radius = value;
  }

  /** Current light position, derived from its angle, height, and distance. */
  get position() { return this.getPosition(); }

  getPosition(out = vec3.create()) {
    return this.getPositionAtAngle(this.angle, out);
  }

  getPositionAtAngle(angle, out = vec3.create()) {
    const radians = finiteNumber(angle, 'angle') * Math.PI / 180;
    return vec3.set(out,
      this.distance * Math.sin(radians),
      this.height,
      this.distance * Math.cos(radians));
  }

  /** Load the small emissive sphere's shader and create its sphere mesh. */
  async initialize(gl) {
    if (this.gl === gl && this.program) return this;
    this.gl = gl;
    this.program = createProgram(gl, specialSunVertexSource, specialSunFragmentSource);
    this.uniforms = getUniforms(gl, this.program, [
      'uModel', 'uView', 'uProjection', 'uColor', 'uIntensity', 'uInvertColors',
      'uCycleSunColor', 'uPulseX', 'uPulseY', 'uPulseZ', 'uPulseBrightnessOn', 'uTime',
    ]);
    this._createSphereMesh();
    return this;
  }

  /** Draw the emissive sphere using the same position and color as the light. */
  draw(view, projection, timeSeconds, invertColors = false,
       pulseX = true, pulseY = true, pulseZ = true, cycleSunColors = true,
       position = this.getPosition()) {
    if (!this.gl || !this.program) throw new Error('Call initialize(gl) before drawing SpecialSun.');

    const gl = this.gl;
    const model = mat4.fromTranslation(mat4.create(), position);
    mat4.scale(model, model, [this.radius, this.radius, this.radius]);
    gl.useProgram(this.program);
    gl.uniformMatrix4fv(this.uniforms.uModel, false, model);
    gl.uniformMatrix4fv(this.uniforms.uView, false, view);
    gl.uniformMatrix4fv(this.uniforms.uProjection, false, projection);
    gl.uniform3fv(this.uniforms.uColor, hexToRgb(this.color));
    gl.uniform1f(this.uniforms.uIntensity, this.intensity);
    gl.uniform1i(this.uniforms.uInvertColors, invertColors ? 1 : 0);
    gl.uniform1i(this.uniforms.uCycleSunColor, cycleSunColors ? 1 : 0);
    gl.uniform1i(this.uniforms.uPulseX, pulseX ? 1 : 0);
    gl.uniform1i(this.uniforms.uPulseY, pulseY ? 1 : 0);
    gl.uniform1i(this.uniforms.uPulseZ, pulseZ ? 1 : 0);
    gl.uniform1i(this.uniforms.uPulseBrightnessOn, pulseX || pulseY || pulseZ ? 1 : 0);
    gl.uniform1f(this.uniforms.uTime, timeSeconds);
    gl.bindVertexArray(this.vao);
    gl.drawElements(gl.TRIANGLES, this.indexCount, gl.UNSIGNED_SHORT, 0);
    gl.bindVertexArray(null);
  }

  _createSphereMesh() {
    const gl = this.gl;
    const segments = 24;
    const rings = 16;
    const positions = [];
    const indices = [];

    for (let ring = 0; ring <= rings; ring++) {
      const latitude = Math.PI * ring / rings;
      const y = Math.cos(latitude);
      const ringRadius = Math.sin(latitude);
      for (let segment = 0; segment <= segments; segment++) {
        const longitude = 2 * Math.PI * segment / segments;
        positions.push(
          ringRadius * Math.cos(longitude),
          y,
          ringRadius * Math.sin(longitude),
        );
      }
    }

    for (let ring = 0; ring < rings; ring++) {
      for (let segment = 0; segment < segments; segment++) {
        const first = ring * (segments + 1) + segment;
        const second = first + segments + 1;
        indices.push(first, second, first + 1, second, second + 1, first + 1);
      }
    }

    this.vao = gl.createVertexArray();
    gl.bindVertexArray(this.vao);
    const vertexBuffer = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, vertexBuffer);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(positions), gl.STATIC_DRAW);
    gl.enableVertexAttribArray(0);
    gl.vertexAttribPointer(0, 3, gl.FLOAT, false, 0, 0);

    const indexBuffer = gl.createBuffer();
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, indexBuffer);
    gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, new Uint16Array(indices), gl.STATIC_DRAW);
    this.indexCount = indices.length;
    gl.bindVertexArray(null);
  }
}

function finiteNumber(value, name) {
  const number = Number(value);
  if (!Number.isFinite(number)) throw new TypeError(`${name} must be a finite number.`);
  return number;
}

function hexToRgb(hex) {
  return [1, 3, 5].map((index) => parseInt(hex.slice(index, index + 2), 16) / 255);
}

