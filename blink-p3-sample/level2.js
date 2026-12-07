// Level 2 controls for lighting, material, and textures.

import { startScene, DEFAULTS } from './scene.js';

const SETTINGS_KEY = 'extravaganza-level2';
const settings = { ...DEFAULTS, ...loadSavedSettings() };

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

document.getElementById('reset-lights').addEventListener('click', () => {
  Object.assign(settings, DEFAULTS);
  saveSettings();
  location.reload();
});

startScene(() => settings);

function bindRange(id, key) {
  const input = document.getElementById(id);
  input.value = settings[key];
  input.addEventListener('input', () => { settings[key] = Number(input.value); saveSettings(); });
}

function bindCheckbox(id, key) {
  const input = document.getElementById(id);
  input.checked = settings[key];
  input.addEventListener('change', () => { settings[key] = input.checked; saveSettings(); });
}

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
