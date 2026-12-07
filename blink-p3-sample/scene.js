// scene.js — the shared starship scene, used by every level page.
//
// A level's own script (level1.js, level2.js, ...) calls startScene() and gives
// it a function that returns that level's settings (lights, material, textures).
// The scene asks for them every frame, so a level with controls can change them live.
//
// Read this file top to bottom: main() runs the startup steps in order,
// loadModel() shows how we wait for files, and render() draws one frame.
//
// Each frame has three steps:
//   1. Shadow pass: draw the ship + satellite from the sun into the shadow map.
//   2. Main pass:   draw them from the camera with Blinn-Phong lighting and shadows.
//   3. Sky:         fill the remaining background with stars (and the sun's glow).

import { parseOBJ } from './obj-loader.js';
import {
  loadText, loadImage, showError, getWebGL2Context, resizeCanvasToDisplaySize,
  createProgram, getUniforms, createAttributeBuffer, createIndexBuffer, createTexture,
  OrbitCamera,
} from './helpers.js';
import { Skybox } from './skybox.js';
import { ShadowMap } from './shadows.js';
import { SpecialSun } from './spcialSun.js';
import { SongAudio } from './song-audio.js';
import basicVertexSource from './shaders/basic.vert.js';
import basicFragmentSource from './shaders/basic.frag.js';

const { mat3, mat4, vec3 } = glMatrix;

// -----------------------------------------------------------------------------
// Settings
// -----------------------------------------------------------------------------

// Each entry in the model dropdown (levelN.html) must have a matching key here.
// The teapot's original bricks are swapped for our own gold texture (Level 1).
const MODELS = {
  ship:   { obj: 'models/cube.obj',   texture: 'models/hull_panels.png' }, // placeholder ship
  spot:   { obj: 'models/spot.obj',   texture: 'models/spot_texture.png' },
  teapot: { obj: 'models/teapot.obj', texture: 'models/gold_plating.png' },
  // "Interstellar Ranger One" by Max Vizell, CC BY 4.0. Converted to one texture atlas.
  ranger: { obj: 'models/ranger/ranger.obj', texture: 'models/ranger/ranger_atlas.jpg' },
};

// Textures a level can put on the model by name (settings.texture / texture2).
// 'model' = the model's own texture, 'none' = no second texture.
export const TEXTURES = {
  hull:   'models/hull_panels.png',
  gold:   'models/gold_plating.png',
  bricks: 'models/bricks.png',
  spot:   'models/spot_texture.png',
};

// The Nyan Cats orbiting the ship and casting shadows.
const SATELLITE_COUNT = 7;
const SATELLITE_SIZE = 0.13;
const SATELLITE_ORBIT_RADIUS = 2.1;
// Pick each cat's orbital plane and motion once so it stays stable and smooth.
const SATELLITE_ORBITS = Array.from({ length: SATELLITE_COUNT }, createRandomOrbit);

function createRandomOrbit() {
  const angle = Math.random() * 2 * Math.PI;
  const vertical = Math.random() * 2 - 1;
  const horizontal = Math.sqrt(1 - vertical * vertical);
  const normal = [horizontal * Math.cos(angle), vertical, horizontal * Math.sin(angle)];
  const reference = Math.abs(vertical) > 0.95 ? [1, 0, 0] : [0, 1, 0];
  const axis = vec3.normalize(vec3.create(), vec3.cross(vec3.create(), normal, reference));
  const across = vec3.normalize(vec3.create(), vec3.cross(vec3.create(), normal, axis));
  return {
    axis: Array.from(axis),
    across: Array.from(across),
    phase: Math.random() * 2 * Math.PI,
    direction: Math.random() < 0.5 ? -1 : 1,
    lapSeconds: 8 + Math.random() * 10,
    radius: SATELLITE_ORBIT_RADIUS * (0.82 + Math.random() * 0.36),
  };
}

// Must match the layout(location = N) numbers in shaders/basic.vert.js.
const ATTRIB = { position: 0, normal: 1, texCoord: 2 };

const BACKGROUND_COLOR = [0.15, 0.15, 0.17, 1.0];
const FALLBACK_COLOR = [1.0, 0.0, 1.0]; // magenta = "no texture coordinates"
const FIELD_OF_VIEW = (45 * Math.PI) / 180;

// The sun: a POINT light circling the ship (its color, strength, angle and height
// are in DEFAULTS below, so the Level 2 controls can change them).
const SUN = {
  distance: 9,
  ambient: [0.05, 0.06, 0.09],   // faint blue fill so shadowed sides aren't pure black
  shadowFieldOfView: (40 * Math.PI) / 180, // how wide the sun's shadow "camera" sees
};
// Starlight: a DIRECTIONAL light (no position, just a direction): a cool blue
// fill from the side opposite the sun, like light from a distant nebula.
// Its color, strength and direction are in DEFAULTS too.

// A float has about 7 significant digits. If time grew forever, animations in
// the shader would get choppy after a few hours, so we wrap it around instead.
const TIME_WRAP_SECONDS = 1000;

// -----------------------------------------------------------------------------
// State shared between the functions below
// -----------------------------------------------------------------------------
let gl;              // the WebGL2 context
let program;         // the compiled shader program
let uniforms;        // uniform locations, by name
let camera;          // OrbitCamera from helpers.js
let skybox;          // Skybox from skybox.js (star field)
let shadowMap;       // ShadowMap from shadows.js (scene depth seen from the sun)
let satellite;       // shared Nyan Cat mesh for the orbiting copies
let songAudio = null;
let songAudioFailed = false;
let audioReactiveWasEnabled = false;
let smoothedSongLoudness = 0;
let currentModel = null; // what render() draws: { vao, indexCount, texture, hasUVs, buffers }
let previousFrameTimeMs = null;
let sunRotationDegrees = 0;
let latestLoadId = 0;    // see loadModel()

const FIRST_LEVEL = 1;   // tabs run Level 1-4 (for the number-key shortcuts)
const LAST_LEVEL = 4;

// The scene's settings. Level 1 uses these as they are; Level 2 starts from them
// and lets the user change them. Colors are '#rrggbb' strings (from <input type="color">).
export const DEFAULTS = Object.freeze({
  sunOn: true, sunColor: '#fff2d9', sunIntensity: 1, sunAngle: 40, sunHeight: 3.5,
  starOn: true, starColor: '#38528f', starIntensity: 1, starAngle: 227,
  ambient: 1, shadowsOn: true,
  shininess: 48, specular: 0.45,
  texture: 'model', texture2: 'none', blend: 0.5,
  invertColors: false,
  pulseX: true, pulseY: true, pulseZ: true, cycleSunColors: true, sunRotationSpeed: 0,
  wobbleOn: false, textureShiftOn: false, invertOddNormals: false, audioReactiveSun: false,
});

// Optional extras a level's settings can add (Level 4 uses them; others leave them out):
//   onStart({ gl, camera })      called once, after loading, before the first frame
//   onFrame(seconds)             called at the start of every frame (e.g. move the camera)
//   shipPath(seconds) -> mat4    where the ship is (default: still, at the center)
//   lightPosition(seconds)       overrides where the sun / main light is
//   showSatellite: false         hide the orbiting satellite
//   satellitePath(seconds, index, count) -> mat4
//                                where each satellite (Nyan Cat) is, instead of circling the center
//   onAudioLoudness(level)        receive the smoothed song loudness (0..1)
//   drawExtras({ gl, view, projection, cameraPosition, seconds, skyboxTexture })
//                                draw more things after the sky (e.g. the black hole)
//   renderTarget                 an object with begin(width, height) and end(): the frame
//                                is drawn between them (e.g. Level 4's bloom post-process)

// Set by startScene(): returns the current level's settings, every frame.
let getSettings = () => DEFAULTS;

// -----------------------------------------------------------------------------
// Startup
// -----------------------------------------------------------------------------

/**
 * Start the scene. `settingsSource` is a function returning the settings to draw
 * with (an object shaped like DEFAULTS); it is called once per frame.
 */
export function startScene(settingsSource = () => DEFAULTS) {
  getSettings = settingsSource;
  // main() is async, so any error inside it becomes a rejected Promise.
  // .catch(showError) puts that error on the page instead of failing silently.
  return main().catch(showError);
}

async function main() {
  const canvas = document.getElementById('canvas');
  gl = getWebGL2Context(canvas);
  gl.enable(gl.DEPTH_TEST);
  const configuredSun = getSettings().specialSun;
  if (configuredSun instanceof SpecialSun) await configuredSun.initialize(gl);
  // Back-face culling stays OFF: the teapot has open edges (around the lid and
  // spout), and culling would make the inside of those openings disappear.

  // Step 1: load both shader files *at the same time*, then wait for both.
  // Promise.all resolves when every promise in the list has resolved.
  program = createProgram(gl, basicVertexSource, basicFragmentSource);
  uniforms = getUniforms(gl, program, [
    'uModel', 'uView', 'uProjection', 'uNormalMatrix',
    'uTexture', 'uHasTexture', 'uFallbackColor', 'uTime',
    'uInvertColors', 'uCycleSunColor', 'uSunIntensity', 'uPulseX', 'uPulseY', 'uPulseZ',
    'uTextureShiftOn',
    'uInvertOddNormals',
    'uLightPosition', 'uLightColor', 'uAmbientColor', 'uCameraPosition',
    'uShininess', 'uSpecularStrength',
    'uShadowMap', 'uLightViewProjection', 'uShadowsOn', 'uLightingOn',
    'uSunOn', 'uDirLightDirection', 'uDirLightColor',
    'uTexture2', 'uTextureBlend',
  ]);

  camera = new OrbitCamera(canvas);
  canvas.addEventListener('click', startSongFromSceneClick);

  // Step 1b: the star skybox, shadow map, and converted Nyan Cat model.
  [skybox, shadowMap, satellite] = await Promise.all([
    Skybox.create(gl),
    ShadowMap.create(gl),
    loadNyanCat(),
  ]);

  // Step 2: load the first model. `await` pauses main() here until the OBJ
  // file AND its texture image have both arrived, so render() never runs
  // with a missing texture (the classic "black model" bug).
  const modelSelect = document.getElementById('model-select');
  await loadModel(modelSelect.value);
  restoreCameraView(); // keep the view if the page reloads (e.g. Live Server on save)

  // Step 3: hook up the page controls.
  modelSelect.addEventListener('change', () => {
    loadModel(modelSelect.value).catch(showError);
  });
  document.getElementById('reset-view').addEventListener('click', () => camera.reset());

  // Number keys 1-4 jump to that level's page (through index.html's tabs if
  // this page is shown inside it).
  window.addEventListener('keydown', (e) => {
    if (e.target instanceof HTMLInputElement || e.target instanceof HTMLSelectElement) return;
    const n = Number(e.key);
    if (e.key.length !== 1 || !(n >= FIRST_LEVEL && n <= LAST_LEVEL)) return;
    if (window.parent !== window) window.parent.postMessage({ level: n }, '*');
    else location.href = `level${n}.html`;
  });

  // Let the level set up its own extras (e.g. Level 4's black hole).
  getSettings().onStart?.({ gl, camera });

  // Step 4: everything is ready, so start drawing.
  requestAnimationFrame(render);
}

function startSongFromSceneClick() {
  if (!getSettings().audioReactiveSun || songAudio?.isPlaying) return;
  if (songAudioFailed) {
    songAudio = null;
    songAudioFailed = false;
  }
  if (!songAudio) songAudio = new SongAudio('nyancat.mp3');
  const audio = songAudio;

  // Invoke play immediately in the click handler so browsers allow playback.
  try {
    Promise.resolve(audio.play()).catch((error) => {
      if (songAudio !== audio) return;
      songAudioFailed = true;
      audio.pause();
      setSongStatus(`Could not play Nyan Cat: ${error.message}. Manual sun speed is still available.`);
    });
  } catch (error) {
    songAudioFailed = true;
    setSongStatus(`Could not play Nyan Cat: ${error.message}. Manual sun speed is still available.`);
    return;
  }

  setSongStatus('Loading the song loudness…');
  audio.loadEnvelope().then(() => {
    if (songAudio === audio && !songAudioFailed && getSettings().audioReactiveSun) {
      setSongStatus('Nyan Cat is playing; sun speed follows the song loudness.');
    }
  }).catch((error) => {
    if (songAudio !== audio) return;
    songAudioFailed = true;
    audio.pause();
    setSongStatus(`Could not analyze Nyan Cat: ${error.message}. Manual sun speed is still available.`);
  });
}

function setSongStatus(message) {
  const status = document.getElementById('song-status');
  if (!status) return;
  status.textContent = message;
  status.hidden = !message;
}

// -----------------------------------------------------------------------------
// Loading a model
// -----------------------------------------------------------------------------

async function loadModel(name) {
  const files = MODELS[name];
  if (!files) throw new Error(`No model named "${name}" in MODELS (scene.js).`);

  // If the user picks another model before this one finishes loading, the
  // newer request should win. Each call takes a ticket number; when the files
  // arrive we check that our ticket is still the latest.
  const loadId = ++latestLoadId;
  setStatus(`Loading ${name}…`);

  const { model: newModel, mesh } = await loadMesh(files, true);
  if (loadId !== latestLoadId) { deleteModel(newModel); return; } // a newer call took over

  // Swap in the new model only now that it is complete. Until this line,
  // render() keeps drawing the previous one.
  if (currentModel) deleteModel(currentModel);
  currentModel = newModel;
  camera.reset();

  const triangles = mesh.indices.length / 3;
  const vertices = mesh.positions.length / 3;
  setStatus(`${name}: ${triangles.toLocaleString()} triangles, ${vertices.toLocaleString()} vertices`);
}

/** Download an OBJ + texture pair and upload it to the GPU. */
async function loadMesh(files, withMesh = false) {
  // Start both downloads at once and wait for both to finish.
  const [objText, image] = await Promise.all([
    loadText(files.obj),
    loadImage(files.texture),
  ]);
  const mesh = parseOBJ(objText);
  const model = uploadModel(mesh, image);
  return withMesh ? { model, mesh } : model;
}

/** Copy mesh data and the texture image into GPU memory. */
function uploadModel(mesh, image) {
  // A vertex array object (VAO) records which buffers feed which attributes,
  // so drawing later only needs gl.bindVertexArray(vao).
  const vao = gl.createVertexArray();
  gl.bindVertexArray(vao);
  const buffers = [
    createAttributeBuffer(gl, ATTRIB.position, mesh.positions, 3),
    createAttributeBuffer(gl, ATTRIB.normal, mesh.normals, 3),
    createAttributeBuffer(gl, ATTRIB.texCoord, mesh.uvs, 2),
    createIndexBuffer(gl, mesh.indices),
  ];
  gl.bindVertexArray(null);

  return {
    vao,
    buffers,
    indexCount: mesh.indices.length,
    groups: mesh.groups,
    texture: image ? createTexture(gl, image) : null,
    hasUVs: mesh.hasUVs,
  };
}

async function loadNyanCat() {
  const base = 'models/nyan-cat/converted/';
  const [objText, mtlText] = await Promise.all([
    loadText(`${base}NyanCat.obj`), loadText(`${base}NyanCat.mtl`),
  ]);
  const texturePaths = new Map();
  let material = null;
  for (const line of mtlText.split(/\r?\n/)) {
    const parts = line.trim().split(/\s+/);
    if (parts[0] === 'newmtl') material = parts.slice(1).join(' ');
    else if (parts[0] === 'map_Kd' && material) texturePaths.set(material, `${base}${parts.slice(1).join(' ')}`);
  }
  const mesh = parseOBJ(objText);
  const model = uploadModel(mesh, null);
  model.materialTextures = new Map();
  try {
    await Promise.all([...new Set(mesh.groups.map((group) => group.material))]
      .filter(Boolean).map(async (name) => {
        const url = texturePaths.get(name);
        if (!url) return;
        model.materialTextures.set(name, createTexture(gl, await loadImage(url)));
      }));
  } catch (error) {
    deleteModel(model);
    throw error;
  }
  return model;
}

/** Free the GPU memory of a model we no longer draw. */
function deleteModel(model) {
  gl.deleteVertexArray(model.vao);
  model.buffers.forEach((buffer) => gl.deleteBuffer(buffer));
  gl.deleteTexture(model.texture);
  if (model.materialTextures) for (const texture of model.materialTextures.values()) gl.deleteTexture(texture);
}

// -----------------------------------------------------------------------------
// Keep the camera view across page reloads (per browser tab, via sessionStorage)
// -----------------------------------------------------------------------------
const VIEW_KEY = `extravaganza-camera:${location.pathname}`; // one saved view per level page

function saveCameraView() {
  try {
    const { azimuth, elevation, distance, target } = camera;
    sessionStorage.setItem(VIEW_KEY, JSON.stringify(
      { azimuth, elevation, distance, target: Array.from(target) }));
  } catch { /* storage unavailable: nothing to keep */ }
}

function restoreCameraView() {
  try {
    const saved = JSON.parse(sessionStorage.getItem(VIEW_KEY));
    if (saved) {
      camera.azimuth = saved.azimuth;
      camera.elevation = saved.elevation;
      camera.distance = saved.distance;
      vec3.copy(camera.target, saved.target);
    }
  } catch { /* storage unavailable or bad data: keep the default view */ }
  // Save whenever the user finishes moving the camera.
  const canvas = gl.canvas;
  canvas.addEventListener('pointerup', saveCameraView);
  canvas.addEventListener('wheel', saveCameraView);
  window.addEventListener('keyup', saveCameraView);
  document.getElementById('reset-view').addEventListener('click', () => setTimeout(saveCameraView));
}

function setStatus(text) {
  document.getElementById('status').textContent = text;
}

/** '#rrggbb' -> [r, g, b] in 0..1, times an intensity. */
function colorToRgb(hex, intensity = 1) {
  const n = parseInt(hex.slice(1), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255].map((c) => (c / 255) * intensity);
}

// Textures picked by name (settings.texture / texture2), loaded the first time they are used.
const textureCache = {};
function getPickedTexture(name) {
  if (!TEXTURES[name]) return null;
  if (!(name in textureCache)) {
    textureCache[name] = null; // loading
    loadImage(TEXTURES[name])
      .then((image) => { textureCache[name] = createTexture(gl, image); })
      .catch(showError);
  }
  return textureCache[name]; // null until it has arrived
}

function normalizeArray(v) {
  const length = Math.hypot(...v);
  return v.map((x) => x / length);
}

// -----------------------------------------------------------------------------
// Scene layout: where the sun and the satellite are at a given time
// -----------------------------------------------------------------------------

function getSunPosition(angleDegrees, height) {
  const angle = (angleDegrees * Math.PI) / 180;
  return vec3.fromValues(
    SUN.distance * Math.sin(angle), height, SUN.distance * Math.cos(angle));
}

/** Starlight direction (toward the light) from its angle around the ship, a little below. */
function getStarlightDirection(angleDegrees) {
  const angle = (angleDegrees * Math.PI) / 180;
  return normalizeArray([Math.sin(angle), -0.27, Math.cos(angle)]);
}

/** Each cat follows its own randomly oriented circular plane around the ship. */
function getSatelliteMatrix(seconds, orbit) {
  const t = orbit.phase + orbit.direction * (seconds / orbit.lapSeconds) * 2 * Math.PI;
  const position = vec3.create();
  vec3.scaleAndAdd(position, position, orbit.axis, Math.cos(t) * orbit.radius);
  vec3.scaleAndAdd(position, position, orbit.across, Math.sin(t) * orbit.radius);

  const matrix = mat4.fromTranslation(mat4.create(), position);
  mat4.rotate(matrix, matrix, seconds * 0.8, [0.3, 1, 0.2]); // tumble slowly
  return mat4.scale(matrix, matrix, [SATELLITE_SIZE, SATELLITE_SIZE, SATELLITE_SIZE]);
}

/** The sun's "camera": looks from the sun at the ship. Used for the shadow map. */
function getLightViewProjection(sunPosition) {
  const lightView = mat4.lookAt(mat4.create(), sunPosition, [0, 0, 0], [0, 1, 0]);
  const distance = vec3.length(sunPosition);
  const lightProjection = mat4.perspective(
    mat4.create(), SUN.shadowFieldOfView, 1, distance - 3.5, distance + 3.5);
  return mat4.multiply(mat4.create(), lightProjection, lightView);
}

// -----------------------------------------------------------------------------
// Drawing
// -----------------------------------------------------------------------------

// The browser calls render() once per screen refresh (usually 60 times a
// second) and passes the time in milliseconds since the page loaded.
function render(timeMs) {
  const seconds = (timeMs / 1000) % TIME_WRAP_SECONDS;
  const deltaSeconds = previousFrameTimeMs === null
    ? 0
    : Math.min((timeMs - previousFrameTimeMs) / 1000, 0.05);
  previousFrameTimeMs = timeMs;
  camera.update(deltaSeconds);

  // --- Where everything is this frame ---
  // The loader already centered the model and scaled it to fit in [-1, 1],
  // so the ship's model matrix is the identity.
  // This level's settings for this frame (see startScene).
  const s = getSettings();
  s.onFrame?.(seconds);
  const shipMatrix = s.shipPath ? s.shipPath(seconds) : mat4.create();
  if (s.wobbleOn) {
    // I had to mess around with these values to match the sway with the up down
    const phase = 2 * seconds * Math.PI; // A wobble is like a puppet finger dance so up and down and side to side rotation
    const tilt = .5 * (Math.sin(1/2 * phase)) + .5;
    const upDownConst = .33
    mat4.translate(shipMatrix, shipMatrix, [0, upDownConst * Math.sin(phase), 0]);
    mat4.rotateZ(shipMatrix, shipMatrix, (tilt - 0.5) * 0.8);
  }

  const audioReactiveSun = Boolean(s.audioReactiveSun) && !songAudioFailed;
  if (!s.audioReactiveSun && audioReactiveWasEnabled) {
    songAudio?.pause();
    smoothedSongLoudness = 0;
  }
  audioReactiveWasEnabled = audioReactiveSun;

  const targetLoudness = audioReactiveSun && songAudio?.isPlaying && songAudio.envelope
    ? songAudio.loudnessAt(songAudio.currentTime)
    : 0;
  const smoothingSeconds = targetLoudness > smoothedSongLoudness ? 0.08 : 0.24;
  const smoothing = 1 - Math.exp(-deltaSeconds / smoothingSeconds);
  smoothedSongLoudness += (targetLoudness - smoothedSongLoudness) * smoothing;
  // The slider is the maximum speed; quiet sections retain a gentle 10% drift.
  const sunSpeed = audioReactiveSun
    ? s.sunRotationSpeed * (0.1 + 0.9 * smoothedSongLoudness)
    : s.sunRotationSpeed;
  sunRotationDegrees = (sunRotationDegrees + deltaSeconds * sunSpeed) % 360;
  s.onAudioLoudness?.(smoothedSongLoudness);
  const specialSun = s.specialSun instanceof SpecialSun ? s.specialSun : null;
  const sunOn = s.sunOn;
  const shadowsOn = sunOn && s.shadowsOn;
  const sunColor = specialSun
    ? colorToRgb(specialSun.color, specialSun.intensity)
    : colorToRgb(s.sunColor, s.sunIntensity);
  const starColor = s.starOn ? colorToRgb(s.starColor, s.starIntensity) : [0, 0, 0];

  const sunPosition = s.lightPosition
    ? s.lightPosition(seconds)
    : specialSun
      ? specialSun.getPositionAtAngle(specialSun.angle + sunRotationDegrees)
      : getSunPosition(s.sunAngle, s.sunHeight);
  const showSatellite = s.showSatellite !== false;
  const satelliteMatrices = showSatellite
    ? Array.from({ length: SATELLITE_COUNT }, (_, i) => (s.satellitePath
      ? s.satellitePath(seconds, i, SATELLITE_COUNT)
      : getSatelliteMatrix(seconds, SATELLITE_ORBITS[i])))
    : [];
  const lightViewProjection = getLightViewProjection(sunPosition);
  const objects = [{ model: currentModel, matrix: shipMatrix },
    ...satelliteMatrices.map((matrix) => ({ model: satellite, matrix }))];

  // --- PASS 1: shadow map (the scene's depth as the sun sees it) ---
  // Skipped when nothing would use it.
  if (shadowsOn) {
    shadowMap.begin(lightViewProjection, seconds, s.pulseX, s.pulseY, s.pulseZ);
    for (const { model, matrix } of objects) {
      shadowMap.drawObject(model.vao, model.indexCount, matrix);
    }
    shadowMap.end();
  }

  // --- PASS 2: the scene from the camera ---
  resizeCanvasToDisplaySize(gl.canvas);
  s.renderTarget?.begin(gl.canvas.width, gl.canvas.height); // e.g. draw offscreen for bloom
  gl.viewport(0, 0, gl.canvas.width, gl.canvas.height);
  gl.clearColor(...BACKGROUND_COLOR);
  gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);

  const view = camera.getViewMatrix();
  const aspect = gl.canvas.width / gl.canvas.height;
  const projection = mat4.perspective(mat4.create(), FIELD_OF_VIEW, aspect, 0.05, 400); // far enough for Level 4
  const cameraPosition = camera.getPosition();

  gl.useProgram(program);
  gl.uniformMatrix4fv(uniforms.uView, false, view);
  gl.uniformMatrix4fv(uniforms.uProjection, false, projection);
  gl.uniform1f(uniforms.uTime, seconds);
  gl.uniform3fv(uniforms.uFallbackColor, FALLBACK_COLOR);

  // Light and material
  gl.uniform3fv(uniforms.uLightPosition, sunPosition);
  gl.uniform3fv(uniforms.uLightColor, sunColor);
  gl.uniform3fv(uniforms.uAmbientColor, SUN.ambient.map((c) => c * s.ambient));
  gl.uniform3fv(uniforms.uCameraPosition, cameraPosition);
  gl.uniform1f(uniforms.uShininess, s.shininess);
  gl.uniform1f(uniforms.uSpecularStrength, s.specular);

  // Shadow map on texture unit 2 (0 = model texture, 1 = skybox)
  gl.activeTexture(gl.TEXTURE2);
  gl.bindTexture(gl.TEXTURE_2D, shadowMap.texture);
  gl.uniform1i(uniforms.uShadowMap, 2);
  gl.uniformMatrix4fv(uniforms.uLightViewProjection, false, lightViewProjection);
  gl.uniform1i(uniforms.uShadowsOn, shadowsOn ? 1 : 0);
  gl.uniform1i(uniforms.uLightingOn, 1); // 0 = plain texture color, no lighting
  gl.uniform1i(uniforms.uInvertColors, s.invertColors ? 1 : 0);
  gl.uniform1i(uniforms.uCycleSunColor, specialSun && s.cycleSunColors ? 1 : 0);
  gl.uniform1f(uniforms.uSunIntensity, specialSun ? specialSun.intensity : s.sunIntensity);
  gl.uniform1i(uniforms.uPulseX, s.pulseX ? 1 : 0);
  gl.uniform1i(uniforms.uPulseY, s.pulseY ? 1 : 0);
  gl.uniform1i(uniforms.uPulseZ, s.pulseZ ? 1 : 0);
  gl.uniform1i(uniforms.uInvertOddNormals, s.invertOddNormals ? 1 : 0);
  gl.uniform1i(uniforms.uSunOn, sunOn ? 1 : 0);
  gl.uniform3fv(uniforms.uDirLightDirection, getStarlightDirection(s.starAngle));
  gl.uniform3fv(uniforms.uDirLightColor, starColor);

  // TODO (artistic): update any values that change over time here.

  // The ship can wear a picked texture, blended with a second one.
  // The satellite always keeps its own.
  const texture1 = getPickedTexture(s.texture) ?? currentModel.texture;
  const texture2 = getPickedTexture(s.texture2);
  const blend = texture2 ? s.blend : 0;
  drawObject(currentModel, shipMatrix, texture1, texture2, blend, s.textureShiftOn);
  for (const matrix of satelliteMatrices) drawObject(satellite, matrix, null, null, 0);
  if (specialSun && sunOn) {
    specialSun.draw(view, projection, seconds, s.invertColors,
      s.pulseX, s.pulseY, s.pulseZ, s.cycleSunColors, sunPosition);
  }

  // --- Sky ---
  // Drawn last: it only fills the pixels the models left empty.
  const sunDirection = vec3.normalize(vec3.create(),
    vec3.subtract(vec3.create(), sunPosition, cameraPosition));
  const skySunColor = specialSun ? [0, 0, 0] : (sunOn ? sunColor : [0, 0, 0]);
  skybox.draw(view, projection, seconds, sunDirection, skySunColor);

  // Anything extra the level draws on top of the sky (e.g. Level 4's black hole).
  s.drawExtras?.({
    gl, view, projection, cameraPosition, seconds, skyboxTexture: skybox.texture,
    sunRotationRadians: (sunRotationDegrees * Math.PI) / 180,
  });
  s.renderTarget?.end(); // e.g. add the bloom glow and show the result on screen

  requestAnimationFrame(render);
}

/**
 * Draw one textured object with the main (lit) program.
 * texture2 + blend: mix a second texture over the first (blend 0 = only the first).
 */
function drawObject(model, modelMatrix, texture1, texture2, blend, textureShiftOn = false) {
  // Normals need the inverse transpose of the model matrix so they stay
  // perpendicular to the surface under non-uniform scaling.
  const normalMatrix = mat3.normalFromMat4(mat3.create(), modelMatrix);
  gl.uniformMatrix4fv(uniforms.uModel, false, modelMatrix);
  gl.uniformMatrix3fv(uniforms.uNormalMatrix, false, normalMatrix);

  gl.activeTexture(gl.TEXTURE0);
  gl.bindTexture(gl.TEXTURE_2D, texture1);
  gl.uniform1i(uniforms.uTexture, 0); // the sampler reads from texture unit 0
  gl.uniform1i(uniforms.uHasTexture, model.hasUVs ? 1 : 0);
  gl.uniform1i(uniforms.uTextureShiftOn, textureShiftOn ? 1 : 0);

  // Second texture on unit 3 (0 = first texture, 1 = skybox, 2 = shadow map).
  gl.activeTexture(gl.TEXTURE3);
  gl.bindTexture(gl.TEXTURE_2D, texture2 ?? texture1);
  gl.uniform1i(uniforms.uTexture2, 3);
  gl.uniform1f(uniforms.uTextureBlend, blend);

  gl.bindVertexArray(model.vao);
  if (model.materialTextures) {
    for (const group of model.groups) {
      const texture = model.materialTextures.get(group.material);
      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D, texture ?? null);
      gl.uniform1i(uniforms.uHasTexture, texture ? 1 : 0);
      gl.drawElements(gl.TRIANGLES, group.count, gl.UNSIGNED_INT, group.start * 4);
    }
  } else {
    gl.drawElements(gl.TRIANGLES, model.indexCount, gl.UNSIGNED_INT, 0);
  }
  gl.bindVertexArray(null);
}
