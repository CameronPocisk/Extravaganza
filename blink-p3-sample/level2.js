// level2.js — Level 2: UI for lighting, material and texture.
//
// Same scene as Level 1, but every setting comes from the controls in level2.html.
// `settings` starts as a copy of DEFAULTS; each control writes its value into it,
// and the scene reads it every frame.

import { startScene, DEFAULTS } from './scene.js';

// Remember the settings across reloads (per browser tab).
const SETTINGS_KEY = 'extravaganza-level2';
const settings = { ...DEFAULTS, ...loadSavedSettings() };

// Each control's id in level2.html -> the setting it changes.
bindCheckbox('sun-on', 'sunOn');
bindValue('sun-color', 'sunColor');
bindRange('sun-intensity', 'sunIntensity');
bindRange('sun-angle', 'sunAngle');
bindRange('sun-height', 'sunHeight');
bindCheckbox('shadows-on', 'shadowsOn');

bindCheckbox('star-on', 'starOn');
bindValue('star-color', 'starColor');
bindRange('star-intensity', 'starIntensity');
bindRange('star-angle', 'starAngle');

bindRange('ambient', 'ambient');
bindRange('shininess', 'shininess');
bindRange('specular', 'specular');

bindValue('texture', 'texture');
bindValue('texture2', 'texture2');
bindRange('blend', 'blend');

// Reset: back to the Level 1 look.
document.getElementById('reset-lights').addEventListener('click', () => {
  Object.assign(settings, DEFAULTS);
  saveSettings();
  location.reload();
});

startScene(() => settings);

// -----------------------------------------------------------------------------
// Connecting controls to settings
// -----------------------------------------------------------------------------

/** A slider: settings[key] becomes its number value. */
function bindRange(id, key) {
  const input = document.getElementById(id);
  input.value = settings[key];
  input.addEventListener('input', () => { settings[key] = Number(input.value); saveSettings(); });
}

/** A checkbox: settings[key] becomes true or false. */
function bindCheckbox(id, key) {
  const input = document.getElementById(id);
  input.checked = settings[key];
  input.addEventListener('change', () => { settings[key] = input.checked; saveSettings(); });
}

/** A color picker or dropdown: settings[key] becomes its string value. */
function bindValue(id, key) {
  const input = document.getElementById(id);
  input.value = settings[key];
  input.addEventListener('input', () => { settings[key] = input.value; saveSettings(); });
}

function saveSettings() {
  try { sessionStorage.setItem(SETTINGS_KEY, JSON.stringify(settings)); } catch { /* ignore */ }
}

function loadSavedSettings() {
  try { return JSON.parse(sessionStorage.getItem(SETTINGS_KEY)) || {}; } catch { return {}; }
}
