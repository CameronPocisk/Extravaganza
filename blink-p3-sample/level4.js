// Level 4 scene: a ship and its Nyan Cat escorts orbit a black hole.

import { startScene, DEFAULTS } from './scene.js';
import { BlackHole } from './blackhole.js';
import { ShipLights } from './shiplights.js';
import { DustField } from './dust.js';
import { Bloom } from './bloom.js';

const { mat4, vec3 } = glMatrix;
const STARTUP_DEFAULTS_KEY = 'extravaganza-level4-startup-defaults-v3';
const applyRequestedStartupDefaults = (() => {
  try { return sessionStorage.getItem(STARTUP_DEFAULTS_KEY) !== 'applied'; }
  catch { return true; }
})();

export const show = {
  energy: 0,          // 0..1, for the music to drive
};

const HOLE_SIZE = 3.2;  // event horizon radius, world units (the disk reaches ~7.5x that)
const ORBIT = {
  radius: 32,         // world units from the hole's center (the disk ends at about 24)
  tilt: 0.2,          // radians: the orbit is tipped a little relative to the disk
  seconds: 15,        // time for one lap
  shipScale: 1.4,     // the loaded model is about 2 units long
  bank: 0.25,         // radians: lean into the turn
};
const VIEWS = {
  hole: { azimuth: 0.5, elevation: 0.1, distance: 64, minZoom: 12, maxZoom: 120 },
  ship: { azimuthOffset: -1.15, elevation: 0.12, distance: 8, minZoom: 3, maxZoom: 40 },
};

const PALETTE = [
  [1.0, 0.75, 0.45],  // warm gold
  [1.0, 0.95, 0.9],   // white-hot
  [1.0, 0.45, 0.6],   // magenta
  [0.55, 0.75, 1.0],  // icy blue
];
const PALETTE_SECONDS = 48;

let blackHole = null;
let shipLights = null;
let dust = null;
let diskLight = [1, 1, 1];   // the disk's current color x brightness, shared by the dust
let camera = null;
let viewMode = 'ship';
const chase = { azimuthOffset: 0, lastAzimuth: 0 };

const settings = {
  ...DEFAULTS,
  shadowsOn: false,          // the light sits inside the hole; nothing to cast onto
  wobbleOn: true,
  cycleSunColors: true,
  audioReactiveSun: true,
  sunRotationSpeed: 100,
  pulseX: true, pulseY: true, pulseZ: true,
  ambient: 3,
  starIntensity: 0.9,
  specular: 0.5,

  onStart({ gl, camera: sceneCamera }) {
    camera = sceneCamera;
    blackHole = new BlackHole(gl, { horizonRadius: HOLE_SIZE });
    shipLights = new ShipLights(gl);
    dust = new DustField(gl, { holeSize: HOLE_SIZE });
    settings.renderTarget = new Bloom(gl, { threshold: 0.7 });   // glow around bright things (see bloom.js)
    // Reset view / R goes back to the start of whichever view is active.
    camera.reset = () => setView(viewMode);
    setView('ship');
    setUpViewButtons();
  },

  // Update lighting and the chase camera before drawing.
  onFrame(seconds) {
    updateLights(seconds);
    if (viewMode === 'ship') followShip(seconds);
  },

  shipPath: getShipMatrix,
  satellitePath: getCatMatrix,     // each Nyan Cat follows its own orbit around the ship

  lightPosition: () => (blackHole ? blackHole.lightPosition : [0, 0, 0]),

  onAudioLoudness(loudness) { show.energy = loudness; },

  drawExtras(frame) {
    blackHole.draw({ ...frame, diskRotation: frame.sunRotationRadians });
    dust.draw(frame, diskLight);
    if (document.getElementById('model-select').value === 'ranger') {
      shipLights.draw(frame, getShipMatrix(frame.seconds), ORBIT.shipScale, show.energy);
    }
  },
};

// Shader and audio settings.
const SETTINGS_KEY = 'extravaganza-level4-shader';
const AUDIO_SETTINGS_KEY = 'extravaganza-level4-audio';
const SHADER_TOGGLES = [
  ['invert-colors', 'invertColors'],
  ['invert-odd-normals', 'invertOddNormals'],
  ['wobble-on', 'wobbleOn'],
  ['sun-cycle-on', 'cycleSunColors'],
  ['texture-shift-on', 'textureShiftOn'],
  ['pulse-x', 'pulseX'],
  ['pulse-y', 'pulseY'],
  ['pulse-z', 'pulseZ'],
];
bindShaderToggles();
bindAudioControls();
if (applyRequestedStartupDefaults) {
  saveShaderToggles();
  saveAudioSettings();
  try { sessionStorage.setItem(STARTUP_DEFAULTS_KEY, 'applied'); } catch { /* ignore */ }
}

startScene(() => settings);

function bindShaderToggles() {
  let saved = {};
  try { saved = JSON.parse(sessionStorage.getItem(SETTINGS_KEY)) || {}; } catch { /* ignore */ }
  for (const [id, key] of SHADER_TOGGLES) {
    const forceStartupValue = applyRequestedStartupDefaults &&
      (key === 'invertColors' || key === 'wobbleOn' || key === 'cycleSunColors' ||
       key === 'pulseX' || key === 'pulseY' || key === 'pulseZ');
    if (!forceStartupValue && typeof saved[key] === 'boolean') settings[key] = saved[key];
    const checkbox = document.getElementById(id);
    if (!checkbox) continue;
    checkbox.checked = settings[key];
    checkbox.addEventListener('change', () => {
      settings[key] = checkbox.checked;
      saveShaderToggles();
    });
  }
}

function saveShaderToggles() {
  try {
    sessionStorage.setItem(SETTINGS_KEY, JSON.stringify(
      Object.fromEntries(SHADER_TOGGLES.map(([, key]) => [key, settings[key]]))));
  } catch { /* ignore */ }
}

function bindAudioControls() {
  const audioSettings = loadAudioSettings();
  if (!applyRequestedStartupDefaults && typeof audioSettings.audioReactiveSun === 'boolean') {
    settings.audioReactiveSun = audioSettings.audioReactiveSun;
  }
  if (!applyRequestedStartupDefaults && Number.isFinite(audioSettings.sunRotationSpeed)) {
    settings.sunRotationSpeed = audioSettings.sunRotationSpeed;
  }

  const syncCheckbox = document.getElementById('audio-reactive-sun');
  const speedSlider = document.getElementById('sun-rotation-speed');
  syncCheckbox.checked = settings.audioReactiveSun;
  speedSlider.value = settings.sunRotationSpeed;
  setSongStatus(syncCheckbox.checked
    ? 'Click the scene to play Nyan Cat. Sun speed sets the maximum.'
    : '');

  syncCheckbox.addEventListener('change', () => {
    settings.audioReactiveSun = syncCheckbox.checked;
    setSongStatus(syncCheckbox.checked
      ? 'Click the scene to play Nyan Cat. Sun speed sets the maximum.'
      : '');
    saveAudioSettings();
  });
  speedSlider.addEventListener('input', () => {
    settings.sunRotationSpeed = Number(speedSlider.value);
    saveAudioSettings();
  });
}

function setSongStatus(message) {
  const status = document.getElementById('song-status');
  status.textContent = message;
  status.hidden = !message;
}

function loadAudioSettings() {
  try { return JSON.parse(sessionStorage.getItem(AUDIO_SETTINGS_KEY)) || {}; } catch { return {}; }
}

function saveAudioSettings() {
  try {
    sessionStorage.setItem(AUDIO_SETTINGS_KEY, JSON.stringify({
      audioReactiveSun: settings.audioReactiveSun,
      sunRotationSpeed: settings.sunRotationSpeed,
    }));
  } catch { /* ignore */ }
}

/** Ship transform along its tilted orbit. */
function getShipMatrix(seconds) {
  const angle = (seconds / ORBIT.seconds) * 2 * Math.PI;
  const m = mat4.create();
  mat4.rotateX(m, m, ORBIT.tilt);
  mat4.translate(m, m, [ORBIT.radius * Math.cos(angle), 0, ORBIT.radius * Math.sin(angle)]);
  mat4.rotateY(m, m, -angle);
  mat4.rotateZ(m, m, -ORBIT.bank);                                 // lean into the turn
  return mat4.scale(m, m, [ORBIT.shipScale, ORBIT.shipScale, ORBIT.shipScale]);
}

const CAT_SIZE = 0.45; // the loaded cat is about 2 units long
const CAT_ORBITS = Array.from({ length: 7 }, createCatOrbit);

function createCatOrbit() {
  // Pick a uniform random plane direction, then a perpendicular pair of axes in it.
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
    lapSeconds: 4 + Math.random() * 12,
    radius: 2 + Math.random() * 2.2,
  };
}

/** Each cat gets an independent 3D orbit that follows along with the ship. */
function getCatMatrix(seconds, index, count) {
  const ship = getShipMatrix(seconds);
  const center = vec3.transformMat4(vec3.create(), [0, 0, 0], ship);
  while (CAT_ORBITS.length < count) CAT_ORBITS.push(createCatOrbit());
  const orbit = CAT_ORBITS[index] ?? (CAT_ORBITS[index] = createCatOrbit());
  const angle = orbit.phase + orbit.direction * (seconds / orbit.lapSeconds) * 2 * Math.PI;
  const radialLocal = vec3.create();
  vec3.scaleAndAdd(radialLocal, radialLocal, orbit.axis, Math.cos(angle));
  vec3.scaleAndAdd(radialLocal, radialLocal, orbit.across, Math.sin(angle));
  const tangentLocal = vec3.create();
  vec3.scaleAndAdd(tangentLocal, tangentLocal, orbit.axis, -Math.sin(angle) * orbit.direction);
  vec3.scaleAndAdd(tangentLocal, tangentLocal, orbit.across, Math.cos(angle) * orbit.direction);

  // Transform directions through the ship's orientation, removing its scale so the
  // chosen orbit radius stays in world units as the ship follows its large path.
  const radial = transformShipDirection(radialLocal, ship, center);
  const tangent = transformShipDirection(tangentLocal, ship, center);
  const normal = vec3.normalize(vec3.create(), vec3.cross(vec3.create(), tangent, radial));
  const position = vec3.scaleAndAdd(vec3.create(), center, radial, orbit.radius);

  // The cat's head points along its flight direction, with its feet toward the ship.
  const s = CAT_SIZE;
  return mat4.fromValues(
    tangent[0] * s, tangent[1] * s, tangent[2] * s, 0,
    radial[0] * s, radial[1] * s, radial[2] * s, 0,
    normal[0] * s, normal[1] * s, normal[2] * s, 0,
    position[0], position[1], position[2], 1);
}

function transformShipDirection(direction, shipMatrix, center) {
  const point = vec3.transformMat4(vec3.create(), direction, shipMatrix);
  return vec3.normalize(point, vec3.subtract(point, point, center));
}

function setView(mode) {
  viewMode = mode;
  const view = VIEWS[mode];
  camera.minDistance = view.minZoom;
  camera.maxDistance = view.maxZoom;
  camera.distance = view.distance;
  camera.elevation = view.elevation;
  if (mode === 'hole') {
    camera.azimuth = view.azimuth;
    camera.target = new Float32Array([0, 0, 0]);
  } else {
    chase.azimuthOffset = view.azimuthOffset;
    chase.lastAzimuth = null;
  }
  document.querySelectorAll('[data-view]').forEach((button) => {
    button.setAttribute('aria-pressed', String(button.dataset.view === mode));
  });
}

function setUpViewButtons() {
  document.querySelectorAll('[data-view]').forEach((button) => {
    button.addEventListener('click', () => setView(button.dataset.view));
  });
  window.addEventListener('keydown', (e) => {
    if (e.target instanceof HTMLInputElement || e.target instanceof HTMLSelectElement) return;
    if (e.key === 'c' || e.key === 'C') setView(viewMode === 'hole' ? 'ship' : 'hole');
  });
}

/** Keep the chase camera behind the ship while preserving user drag. */
function followShip(seconds) {
  const shipMatrix = getShipMatrix(seconds);
  const position = vec3.transformMat4(vec3.create(), [0, 0, 0], shipMatrix);
  const forward = vec3.transformMat4(vec3.create(), [0, 0, 1], shipMatrix);
  vec3.normalize(forward, vec3.subtract(forward, forward, position));

  if (chase.lastAzimuth !== null) chase.azimuthOffset += camera.azimuth - chase.lastAzimuth;
  const behind = Math.atan2(-forward[0], -forward[2]);
  camera.azimuth = behind + chase.azimuthOffset;
  chase.lastAzimuth = camera.azimuth;
  camera.target = position;
}

function updateLights(seconds) {
  const tint = settings.cycleSunColors
    ? paletteColor(seconds / PALETTE_SECONDS)
    : PALETTE[0];

  // Combine a slow pulse with occasional brief dips.
  const breathing = 0.96 + 0.04 * Math.sin(seconds * 1.3) * Math.sin(seconds * 0.7);
  const slot = Math.floor(seconds / 7);
  let dip = 1;
  if (random(slot) > 0.45) {
    const start = slot * 7 + random(slot + 99) * 5;
    const t = seconds - start;
    if (t > 0 && t < 0.8) dip = 1 - 0.4 * Math.sin(Math.PI * t / 0.8);
  }
  const brightness = breathing * dip * (1 + 0.9 * show.energy);

  if (blackHole) {
    blackHole.brightness = brightness;
    blackHole.tint = tint;
  }
  diskLight = tint.map((c) => c * brightness);
  settings.sunColor = toHex(tint);
  settings.sunIntensity = 1.05 * brightness;
  settings.starColor = toHex(tint.map((c) => 1.15 - 0.6 * c));
  const cameraDegrees = camera ? (camera.azimuth * 180) / Math.PI : 30;
  settings.starAngle = cameraDegrees + 15 * Math.sin(seconds * 0.2);
}

/** Interpolate around the color palette. */
function paletteColor(cycles) {
  const x = (cycles % 1) * PALETTE.length;
  const a = PALETTE[Math.floor(x)];
  const b = PALETTE[(Math.floor(x) + 1) % PALETTE.length];
  const f = x - Math.floor(x);
  const smooth = f * f * (3 - 2 * f);
  return a.map((c, i) => c + (b[i] - c) * smooth);
}

/** Stable pseudo-random value for an integer seed. */
function random(n) {
  const x = Math.sin(n * 12.9898) * 43758.5453;
  return x - Math.floor(x);
}

function toHex(rgb) {
  return '#' + rgb.map((c) => Math.round(Math.min(Math.max(c, 0), 1) * 255)
    .toString(16).padStart(2, '0')).join('');
}
