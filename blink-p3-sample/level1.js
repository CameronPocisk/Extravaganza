// level1.js — Level 1: Light + Texture + Material.
//
// The scene with fixed settings: the sun (a point light with shadows), starlight
// (a directional light), ambient light, Blinn-Phong material, and the teapot's
// bricks swapped for our gold texture. All of that lives in scene.js; Level 1
// just draws it with the DEFAULTS.

import { startScene, DEFAULTS } from './scene.js';

startScene(() => DEFAULTS);
