// Level 4: same shader controls and scene features as Level 3.
import { startScene, DEFAULTS } from './scene.js';
import { SpecialSun } from './spcialSun.js';

const SETTINGS_KEY = 'extravaganza-level4';
const settings = { ...DEFAULTS, ...loadSavedSettings() };
settings.specialSun = new SpecialSun();
const invertCheckbox = document.getElementById('invert-colors');
const invertOddNormalsCheckbox = document.getElementById('invert-odd-normals');
const wobbleCheckbox = document.getElementById('wobble-on');
const textureShiftCheckbox = document.getElementById('texture-shift-on');
const pulseXCheckbox = document.getElementById('pulse-x');
const pulseYCheckbox = document.getElementById('pulse-y');
const pulseZCheckbox = document.getElementById('pulse-z');
const sunCycleCheckbox = document.getElementById('sun-cycle-on');
const audioReactiveSunCheckbox = document.getElementById('audio-reactive-sun');
const sunRotationSlider = document.getElementById('sun-rotation-speed');

invertCheckbox.checked = settings.invertColors;
invertOddNormalsCheckbox.checked = settings.invertOddNormals;
wobbleCheckbox.checked = settings.wobbleOn;
textureShiftCheckbox.checked = settings.textureShiftOn;
pulseXCheckbox.checked = settings.pulseX;
pulseYCheckbox.checked = settings.pulseY;
pulseZCheckbox.checked = settings.pulseZ;
sunCycleCheckbox.checked = settings.cycleSunColors;
audioReactiveSunCheckbox.checked = Boolean(settings.audioReactiveSun);
sunRotationSlider.value = settings.sunRotationSpeed;
setSongStatus(audioReactiveSunCheckbox.checked
  ? 'Click the scene to play Nyan Cat. Sun speed sets the maximum.'
  : '');

for (const [checkbox, setting] of [
  [invertCheckbox, 'invertColors'],
  [invertOddNormalsCheckbox, 'invertOddNormals'],
  [wobbleCheckbox, 'wobbleOn'],
  [textureShiftCheckbox, 'textureShiftOn'],
  [pulseXCheckbox, 'pulseX'],
  [pulseYCheckbox, 'pulseY'],
  [pulseZCheckbox, 'pulseZ'],
  [sunCycleCheckbox, 'cycleSunColors'],
]) {
  checkbox.addEventListener('change', () => {
    settings[setting] = checkbox.checked;
    saveSettings();
  });
}

audioReactiveSunCheckbox.addEventListener('change', () => {
  settings.audioReactiveSun = audioReactiveSunCheckbox.checked;
  setSongStatus(audioReactiveSunCheckbox.checked
    ? 'Click the scene to play Nyan Cat. Sun speed sets the maximum.'
    : '');
  saveSettings();
});

sunRotationSlider.addEventListener('input', () => {
  settings.sunRotationSpeed = Number(sunRotationSlider.value);
  saveSettings();
});

startScene(() => settings);

function setSongStatus(message) {
  const status = document.getElementById('song-status');
  status.textContent = message;
  status.hidden = !message;
}

function saveSettings() {
  try {
    sessionStorage.setItem(SETTINGS_KEY, JSON.stringify({
      invertColors: settings.invertColors,
      invertOddNormals: settings.invertOddNormals,
      wobbleOn: settings.wobbleOn,
      textureShiftOn: settings.textureShiftOn,
      pulseX: settings.pulseX,
      pulseY: settings.pulseY,
      pulseZ: settings.pulseZ,
      cycleSunColors: settings.cycleSunColors,
      audioReactiveSun: Boolean(settings.audioReactiveSun),
      sunRotationSpeed: settings.sunRotationSpeed,
    }));
  } catch { /* ignore */ }
}

function loadSavedSettings() {
  try { return JSON.parse(sessionStorage.getItem(SETTINGS_KEY)) || {}; } catch { return {}; }
}
