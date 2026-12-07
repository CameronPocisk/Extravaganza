// level4.js — Level 4: the light show. The Ranger orbiting a black hole.
//
// The black hole's glowing disk is the main light. Its brightness flickers and its
// color drifts through a palette over time, and the ship is lit by that same light.
//
// MUSIC HOOK: set `show.energy` (0 = quiet, 1 = loud) every frame from the audio
// analyser, and the disk and the light on the ship will pulse with it.
//
// The shader toggles from Level 3 (invert colors, wobble, pulse, ...) work here too:
// see the panel in level4.html and bindShaderToggles() below.

import { startScene, DEFAULTS } from './scene.js';
import { BlackHole } from './blackhole.js';
import { ShipLights } from './shiplights.js';
import { DustField } from './dust.js';
import { Bloom } from './bloom.js';

const { mat4, vec3 } = glMatrix;

export const show = {
  energy: 0,          // 0..1, for the music to drive
};

// --- Scene layout ------------------------------------------------------------------
// A huge black hole with the ship far out, so the ship looks tiny next to it.
const HOLE_SIZE = 3.2;  // event horizon radius, world units (the disk reaches ~7.5x that)
const ORBIT = {
  radius: 32,         // world units from the hole's center (the disk ends at about 24)
  tilt: 0.2,          // radians: the orbit is tipped a little relative to the disk
  seconds: 80,        // time for one lap
  shipScale: 1.4,     // the loaded model is about 2 units long
  bank: 0.25,         // radians: lean into the turn
};
// Two camera views (buttons in level4.html, or the C key):
//   hole: a wide shot of the whole scene; zoom min keeps the camera outside the hole.
//   ship: a chase camera that follows the ship. You can still drag to look around it;
//         azimuthOffset is the starting angle from straight behind (shows the hole beside it).
const VIEWS = {
  hole: { azimuth: 0.5, elevation: 0.1, distance: 64, minZoom: 12, maxZoom: 120 },
  ship: { azimuthOffset: -1.15, elevation: 0.12, distance: 8, minZoom: 3, maxZoom: 40 },
};

// Disk colors to drift through (one full cycle every PALETTE_SECONDS).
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
let viewMode = 'hole';
const chase = { azimuthOffset: 0, lastAzimuth: 0 };

const settings = {
  ...DEFAULTS,
  shadowsOn: false,          // the light sits inside the hole; nothing to cast onto
  audioReactiveSun: false,
  pulseX: false, pulseY: false, pulseZ: false,   // no Level 3 pulsing here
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
    setView('hole');
    setUpViewButtons();
  },

  // Every frame, before anything is drawn: update the lights, and in ship view
  // keep the camera riding along with the ship.
  onFrame(seconds) {
    updateLights(seconds);
    if (viewMode === 'ship') followShip(seconds);
  },

  shipPath: getShipMatrix,
  satellitePath: getCatMatrix,     // the Nyan Cats fly in a ring around the ship

  // The main light is the center of the hole.
  lightPosition: () => (blackHole ? blackHole.lightPosition : [0, 0, 0]),

  // The song's analyzed loudness also drives the black hole's light show.
  onAudioLoudness(loudness) { show.energy = loudness; },

  drawExtras(frame) {
    blackHole.draw({ ...frame, diskRotation: frame.sunRotationRadians });
    dust.draw(frame, diskLight);
    // The lights are placed for the Ranger's shape, so only show them on it.
    if (document.getElementById('model-select').value === 'ranger') {
      shipLights.draw(frame, getShipMatrix(frame.seconds), ORBIT.shipScale, show.energy);
    }
  },
};

// Cameron's shader effects from Level 3, remembered across reloads.
const SETTINGS_KEY = 'extravaganza-level4-shader';
const AUDIO_SETTINGS_KEY = 'extravaganza-level4-audio';
const SHADER_TOGGLES = [
  ['invert-colors', 'invertColors'],
  ['invert-odd-normals', 'invertOddNormals'],
  ['wobble-on', 'wobbleOn'],
  ['texture-shift-on', 'textureShiftOn'],
  ['pulse-x', 'pulseX'],
  ['pulse-y', 'pulseY'],
  ['pulse-z', 'pulseZ'],
];
bindShaderToggles();
bindAudioControls();

startScene(() => settings);

function bindShaderToggles() {
  let saved = {};
  try { saved = JSON.parse(sessionStorage.getItem(SETTINGS_KEY)) || {}; } catch { /* ignore */ }
  for (const [id, key] of SHADER_TOGGLES) {
    if (typeof saved[key] === 'boolean') settings[key] = saved[key];
    const checkbox = document.getElementById(id);
    if (!checkbox) continue;
    checkbox.checked = settings[key];
    checkbox.addEventListener('change', () => {
      settings[key] = checkbox.checked;
      try {
        sessionStorage.setItem(SETTINGS_KEY, JSON.stringify(
          Object.fromEntries(SHADER_TOGGLES.map(([, k]) => [k, settings[k]]))));
      } catch { /* ignore */ }
    });
  }
}

function bindAudioControls() {
  const audioSettings = loadAudioSettings();
  if (typeof audioSettings.audioReactiveSun === 'boolean') {
    settings.audioReactiveSun = audioSettings.audioReactiveSun;
  }
  if (Number.isFinite(audioSettings.sunRotationSpeed)) {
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

// --- The ship's orbit -----------------------------------------------------------------

/** Ship model matrix at time `seconds`: on a tilted circle, nose pointing along the path. */
function getShipMatrix(seconds) {
  const angle = (seconds / ORBIT.seconds) * 2 * Math.PI;
  const m = mat4.create();
  mat4.rotateX(m, m, ORBIT.tilt);                                  // tip the orbit plane
  mat4.translate(m, m, [ORBIT.radius * Math.cos(angle), 0, ORBIT.radius * Math.sin(angle)]);
  mat4.rotateY(m, m, -angle);                                      // nose (+z) along the path
  mat4.rotateZ(m, m, -ORBIT.bank);                                 // lean into the turn
  return mat4.scale(m, m, [ORBIT.shipScale, ORBIT.shipScale, ORBIT.shipScale]);
}

// --- Nyan Cat escort -------------------------------------------------------------------

const CATS = {
  ringRadius: 2.6,     // world units from the ship's center
  size: 0.45,          // the loaded cat is about 2 units long
  rollSeconds: 9,      // time for the ring to roll once around the ship
};

/**
 * Where cat number `index` (of `count`) is: evenly spaced in a ring around the ship,
 * the ring slowly rolling around the ship's length. Each cat faces the way the ship
 * flies (the cat model's head is toward +x) with its feet toward the ship, and bobs a little.
 */
function getCatMatrix(seconds, index, count) {
  const ship = getShipMatrix(seconds);
  const center = vec3.transformMat4(vec3.create(), [0, 0, 0], ship);
  const forward = vec3.transformMat4(vec3.create(), [0, 0, 1], ship);
  vec3.normalize(forward, vec3.subtract(forward, forward, center));
  const side = vec3.normalize(vec3.create(), vec3.cross(vec3.create(), forward, [0, 1, 0]));
  const up = vec3.cross(vec3.create(), side, forward);

  const angle = (index / count) * 2 * Math.PI + (seconds / CATS.rollSeconds) * 2 * Math.PI;
  const outward = vec3.create();
  vec3.scaleAndAdd(outward, outward, side, Math.cos(angle));
  vec3.scaleAndAdd(outward, outward, up, Math.sin(angle));
  const bob = 0.25 * Math.sin(seconds * 2.5 + index * 1.7);
  const position = vec3.scaleAndAdd(vec3.create(), center, outward, CATS.ringRadius + bob);
  const across = vec3.cross(vec3.create(), forward, outward);

  // Columns of the rotation: cat x -> forward (head first), cat y -> outward,
  // cat z -> across.
  const s = CATS.size;
  return mat4.fromValues(
    forward[0] * s, forward[1] * s, forward[2] * s, 0,
    outward[0] * s, outward[1] * s, outward[2] * s, 0,
    across[0] * s, across[1] * s, across[2] * s, 0,
    position[0], position[1], position[2], 1);
}

// --- Camera views -----------------------------------------------------------------------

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
    chase.lastAzimuth = null;          // followShip sets it on the next frame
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

/** Ship view: aim the camera at the ship, from behind it (plus however far the user dragged). */
function followShip(seconds) {
  const shipMatrix = getShipMatrix(seconds);
  const position = vec3.transformMat4(vec3.create(), [0, 0, 0], shipMatrix);
  const forward = vec3.transformMat4(vec3.create(), [0, 0, 1], shipMatrix);
  vec3.normalize(forward, vec3.subtract(forward, forward, position));

  // A drag since last frame changed camera.azimuth: keep that as part of the offset.
  if (chase.lastAzimuth !== null) chase.azimuthOffset += camera.azimuth - chase.lastAzimuth;
  const behind = Math.atan2(-forward[0], -forward[2]);   // azimuth of "straight behind"
  camera.azimuth = behind + chase.azimuthOffset;
  chase.lastAzimuth = camera.azimuth;
  camera.target = position;
}

// --- Flickering, color-drifting light ------------------------------------------------

function updateLights(seconds) {
  // Slow color drift through the palette.
  const tint = paletteColor(seconds / PALETTE_SECONDS);

  // Flicker: a slow, gentle breathing, plus now and then (every 7 s at most) a short,
  // smooth brownout, like the disk sputtering. No fast strobing.
  const breathing = 0.96 + 0.04 * Math.sin(seconds * 1.3) * Math.sin(seconds * 0.7);
  const slot = Math.floor(seconds / 7);
  let dip = 1;
  if (random(slot) > 0.45) {                            // about half of the 7 s slots
    const start = slot * 7 + random(slot + 99) * 5;      // somewhere inside the slot
    const t = seconds - start;
    if (t > 0 && t < 0.8) dip = 1 - 0.4 * Math.sin(Math.PI * t / 0.8);
  }
  const brightness = breathing * dip * (1 + 0.9 * show.energy);

  // The disk...
  if (blackHole) {
    blackHole.brightness = brightness;
    blackHole.tint = tint;
  }
  diskLight = tint.map((c) => c * brightness);
  // ...and the light it throws on the ship, plus a cool rim light from the opposite color.
  settings.sunColor = toHex(tint);
  settings.sunIntensity = 1.05 * brightness;
  // The fill light comes from roughly behind the camera (whichever view), so the side
  // of the ship we see isn't left in the dark.
  settings.starColor = toHex(tint.map((c) => 1.15 - 0.6 * c));
  const cameraDegrees = camera ? (camera.azimuth * 180) / Math.PI : 30;
  settings.starAngle = cameraDegrees + 15 * Math.sin(seconds * 0.2);
}

/** Smoothly blend around the palette; `cycles` = how many full loops so far. */
function paletteColor(cycles) {
  const x = (cycles % 1) * PALETTE.length;
  const a = PALETTE[Math.floor(x)];
  const b = PALETTE[(Math.floor(x) + 1) % PALETTE.length];
  const f = x - Math.floor(x);
  const smooth = f * f * (3 - 2 * f);
  return a.map((c, i) => c + (b[i] - c) * smooth);
}

/** A repeatable pseudo-random number in 0..1 for an integer. */
function random(n) {
  const x = Math.sin(n * 12.9898) * 43758.5453;
  return x - Math.floor(x);
}

function toHex(rgb) {
  return '#' + rgb.map((c) => Math.round(Math.min(Math.max(c, 0), 1) * 255)
    .toString(16).padStart(2, '0')).join('');
}
