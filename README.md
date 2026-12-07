# Extravaganza

This project is a spaceship light show where a ship goes from a plain textured model all the way to orbiting a black hole with Nyan Cats flying around it- all lit up and set to the Nyan Cat song!


## Project 3 (Graphics-BLINK)

Team Members: Aditya Pawar, Cameron Pocisk

- **Live app:** https://extravaganza-p7prska8k-pociskcd-6700.vercel.app
- **Demo video:** <!-- TODO: YouTube link -->
- **Source code:** https://github.com/CameronPocisk/Extravaganza 

Everything is drawn with WebGL2 and our own GLSL shaders- no three.js or any other graphics libraries.

If you want to run it on your own computer, opening `index.html` directly won't work (the browser blocks loading the models, textures and JS modules from a file). You need a local server like Live Server. In order to do so, please install the Live Server extension, then right-click the `blink-p3-sample/index.html` file in VS Code and click 'Open with Live Server' and then you can access it!


## 1. Design


When we read the project guidelines and saw that it was inspired by BLINK, we wanted one object to be the canvas for all the light- just like the buildings in BLINK. We went with a spaceship because space is dark, so every light change shows up really clearly, and it gave us a story to tell over the levels: a plain ship, then a ship lit by a sun, then a ship you can control the lighting on, then a weird ship, and finally a full light show around a black hole.

The black hole idea came from Interstellar. We ended up using the actual Ranger from the movie as our ship (credit below) and made the black hole ourselves in a shader so it bends the light around it like the one in the movie.

| Gargantua in Interstellar | Our version |
|---|---|
| ![Gargantua from Interstellar](docs/images/gargantua-interstellar.jpeg) | ![Our version of Gargantua](docs/images/06-level4-hole-view.jpg) |

*Left: Gargantua from [Interstellar](https://en.wikipedia.org/wiki/Interstellar_(film)) (2014, Warner Bros. / Paramount, visual effects by DNEG), used as our reference. Right: our version, rendered in our own shader (Level 4, Hole view).*




## 2. Features and controls

Once you open the Vercel Link or `index.html` when hosted locally, you'll be greeted with Level 1 and our ship (a cube for now) floating in space.

On the top bar you can see the title of the Project along with our names on there. We also have a short description and the controls for whichever level you're on, and then 4 tabs to get to the different levels. Each level is its own page (`level1.html` to `level4.html`) so you can also open them directly.

**Quick Jumps:** [Level 0](#level-0) | [Level 1](#level-1) | [Level 2](#level-2) | [Level 3](#level-3) | [Level 4](#level-4)

![Title bar](docs/images/00-main-page.jpg)

The **Hide info** button on the right collapses the description and controls so the scene gets more of the screen, and it remembers your choice.

| Control | What it does | Levels |
|---|---|---|
| Tabs or **1–4** | Switch levels | all |
| Left-drag | Orbit the camera | all |
| Right-drag or **Shift** + drag | Pan | all |
| Mouse wheel | Zoom | all |
| **W A S D**, **Space** / **↓** | Move the camera around, go up/down | all |
| **R** or **Reset view** | Reset the camera | all |
| Model dropdown | Ranger, Ship (cube), Spot, Teapot | all |
| Right panel | Lights, material and textures | 2 |
| Shader panel | Invert colors, invert odd normals, wobble, shift texture, pulse X/Y/Z, sun colors, sun speed | 3, 4 |
| **Hole view / Ship view** or **C** | Switch between the wide black hole shot and the chase camera | 4 |
| Click the scene | Start the Nyan Cat song (when "Sync sun to song" is on) | 4 |

### Level 0
by Adi

Level 0 was getting set up with the starter code. Instead of the plain background we made a star skybox: 6 images of stars on the inside of a big cube around the camera (a cube map). To make sure the stars don't have a seam where two sides meet, we generated the stars as random directions on a sphere and then projected each one onto whichever face it lands on.

The skybox is drawn as one big square that covers the screen. For each pixel we work out which direction the camera is looking (with the inverse of the view and projection matrices, with the camera's position taken out) and look up the star in that direction. Taking the position out is why the stars never get closer when you move:

```js
const viewDirection = mat4.clone(view);
viewDirection[12] = 0;   // take out the camera's position
viewDirection[13] = 0;
viewDirection[14] = 0;
```

We also set up the main page with the header and the tabs. Each tab loads that level's page in a frame under the header, and the address remembers which level you're on (`index.html#level3`) so a reload keeps you there. The site is hosted on Vercel- `vercel.json` makes the `blink-p3-sample` folder act like the root of the site.

### Level 1
by Adi

![Level 1](docs/images/01-level1-ship.jpg)

Level 1 adds two lights, a material and shadows.

- **The Sun** is a point light, so it has an actual position and the direction to it is different for every pixel.
- **Starlight** is a directional light: just a direction, the same for every pixel. It's a cool blue fill from the other side of the ship so the dark side isn't pitch black.
- **Ambient light** is a tiny bit of light from everywhere.

For the material we went with Blinn-Phong in the fragment shader. Diffuse is how directly the light hits the surface, and specular is the shiny highlight. Blinn uses the "half vector" (halfway between the light and the camera) instead of a reflection:

```glsl
vec3 blinnPhong(vec3 normal, vec3 toLight, vec3 toCamera, vec3 baseColor) {
  float diffuse = max(dot(normal, toLight), 0.0);
  if (diffuse == 0.0) return vec3(0.0);           // light is behind the surface
  vec3 halfway = normalize(toLight + toCamera);   // Blinn's half vector
  float specular = pow(max(dot(normal, halfway), 0.0), uShininess) * uSpecularStrength;
  return baseColor * diffuse + vec3(specular);
}
```

Then every pixel adds up the ambient plus each light:

```glsl
vec3 color = baseColor * uAmbientColor;
color += sunVisibility(normal, toSun) * sunColor * blinnPhong(normal, toSun, toCamera, baseColor);
color += uDirLightColor * blinnPhong(normal, uDirLightDirection, toCamera, baseColor);
```

**Shadows:** That `sunVisibility` part is shadow mapping. Every frame we first draw the scene from the sun's point of view, but we only keep how far away everything is (a depth texture). Then when we draw the scene normally, each pixel checks "is something closer to the sun than me?" and if it is, it's in shadow. We check 9 spots around the pixel and average them so the edges of the shadows are soft. The Nyan Cats orbiting the ship cast shadows that move across the hull!

**Texture:** We swapped the teapot's bricks for a gold hex-plating texture that we generated. It tiles perfectly, since the teapot repeats its texture across the surface.

![Teapot](docs/images/02-level1-teapot-gold.jpg)

### Level 2
by Adi

![Level 2](docs/images/03-level2-controls.jpg)

Level 2 has a panel on the right where you can change the lights, the material and the textures. It starts off looking exactly like Level 1 and the **Reset** button brings it back there.

| Control | What it does |
|---|---|
| **Sun** on/off, color, intensity, angle, height, shadows | Where the sun is and what light it gives off |
| **Starlight** on/off, color, intensity, angle | The directional light |
| Ambient, Shininess, Specular | Matte vs shiny |
| Texture, Blend with, Mix | Swap the texture and blend in a second one |

Blending two textures happens per pixel before the lighting. `uTextureBlend` is the Mix slider- 0 is only the first texture and 1 is only the second one:

```glsl
vec3 baseColor = mix(texture(uTexture, vTexCoord).rgb,
                     texture(uTexture2, vTexCoord).rgb, uTextureBlend);
```

**How the levels share code:** All the levels use the same scene (`scene.js`). Each level just hands it a function that returns its settings and the scene asks for them every frame. Level 1 always gives back the defaults and Level 2 gives back whatever the sliders are set to:

```js
// level1.js
startScene(() => DEFAULTS);

// level2.js
const settings = { ...DEFAULTS, ...loadSavedSettings() };
bindRange('sun-angle', 'sunAngle');   // the slider writes into settings.sunAngle
startScene(() => settings);
```

### Level 3
by Cameron

![Level 3](docs/images/04-level3-effects.jpg)
![Level 3 inverted](docs/images/05-level3-inverted.jpg)

Level 3 is where I added shader and animation effects that give the scene a more exaggerated, animated look. The checkboxes let you turn each effect on and off, so you can compare the result with the regular textured model.

- **Invert colors** To do this, I changed the final color in the final fragment shader to be `1.0 - color`
- **Invert odd normals** This one was pretty weird, but it was an odd idea I came up with since we had just learned about normals. It applies a lighting reversal to alternating vertex normals.
- **Wobble** To do this, I hooked up a timer variable (very helpful for making cool effects) and used a sine function and some coefficients to make the ship bob up and down and tilt. This effect updates the ship's transform in the scene code.
- **Shift texture** This offsets the texture coordinates over time, so the texture appears to slide across the model.
- **Pulse X/Y/Z** scales the model along the selected axes with a sine wave. Choosing one axis makes the deformation easier to see; enabling all three makes the object expand and contract together.
- **Cycle sun colors** Another example of using the time variable. The light coming off of the sun is changed based on this value which is very apparent in level 3.

The vertex shader handles the position, normal and texture-coordinate effects. The fragment shader handles color inversion and the animated sun color. Level 4 reuses these controls on the ship while it flies around the black hole.

### Level 4
by Adi (black hole, lights, cameras) and Cameron (music)

| Ship view | Hole view |
|---|---|
| ![](docs/images/07-level4-ship-view.jpg) | ![](docs/images/06-level4-hole-view.jpg) |

Level 4 is the party! The Ranger orbits a huge black hole, the Nyan Cats fly around the ship, and when you click the scene the Nyan Cat song starts and the whole thing reacts to it.

| Control | What it does |
|---|---|
| **Ship view / Hole view** or **C** | Chase camera behind the ship, or the wide shot of the black hole |
| Click the scene | Start the song |
| **Sync sun to song** | The disk spins faster when the song gets louder |
| **Sun speed** | The fastest the disk can spin |
| **Cycle sun colors** | The disk changes color over time (otherwise it stays gold) |
| Everything from Level 3 | Still works on the ship while it orbits |

**The black hole** (`blackhole.js`, `shaders/blackhole.frag.js`) isn't a model at all. It's one shader that runs for every pixel on the screen and follows a ray of light from the camera, step by step, and bends it towards the hole each step. Whatever happens to the ray decides the pixel's color- the full explanation is in [Section 3](#3-how-the-black-hole-works).

**The disk is the light:** There's a point light right in the middle of the hole that has the same color as the disk, so the ship and the cats get lit by it. It breathes a little and every now and then it dims down for a second like it's sputtering, and with **Cycle sun colors** on it goes gold → white → magenta → icy blue:

```js
const breathing = 0.96 + 0.04 * Math.sin(seconds * 1.3) * Math.sin(seconds * 0.7);
const brightness = breathing * dip * (1 + 0.9 * show.energy);   // show.energy = how loud the song is
```

**The orbit:** The ship goes around the hole on a tilted circle. The order of the matrices matters here- we tilt the whole orbit, move out to the spot on the circle, turn the ship so its nose points the way it's going, and then lean it into the turn:

```js
mat4.rotateX(m, m, ORBIT.tilt);                                   // tip the orbit
mat4.translate(m, m, [ORBIT.radius * Math.cos(angle), 0, ORBIT.radius * Math.sin(angle)]);
mat4.rotateY(m, m, -angle);                                       // nose along the path
mat4.rotateZ(m, m, -ORBIT.bank);                                  // lean into the turn
```

**Ship lights** (`shiplights.js`): Red on the left wingtip and green on the right like a real plane, a red beacon on top that pulses, a white strobe at the back that double-flashes, a blue engine glow and a warm glow at the cockpit. Each light is a point in the ship's own space, so we just multiply it by the ship's matrix every frame and it rides along with the ship. They're drawn as point sprites (`gl.POINTS`) that get smaller the farther away they are, but never smaller than a couple pixels so you can still see the ship blinking from far away.

**Dust** (`dust.js`): 6,000 little specks orbiting the hole. Each one only stores its orbit (radius, starting angle, height) and the vertex shader works out where it is every frame, so JavaScript never has to move 6,000 things. The ones closer to the hole go faster and are lit brighter by the disk.

**Glow** (`bloom.js`): To make the bright stuff glow, we draw the whole scene into a texture first instead of straight to the screen. Then we pull out only the bright pixels, blur them (once sideways, once up and down, which is the same as a 2D blur but a lot cheaper) and add the blur back on top of the scene.

**Cameras:** Hole view is the normal orbit camera but zoomed way out. Ship view moves the camera's target onto the ship every frame and puts the camera behind it- but if you drag, it keeps your angle, so you can look around the ship while it flies.

**Music**
by Cameron

The song creator has a website where you can download the song: [Nyan Cat song](https://aidn.jp/nyancatsong/). I put the audio file in the project folder and credited the artist below.

To get the audio to work, I looked up examples for playing a song in a web page and implemented that. Then I had AI help connect it to the UI and save the user's preferences.

Once I got the audio to play, I wanted the visuals to react to it too. Here's how that part works:

Once the song loads and the sync setting is enabled, I hooked it up to code that measures the song's loudness in short 50-millisecond windows. It then smoothly adjusts the brightness of the light based on the song. The loudness also changes the sun's rotation speed (which is not really visible because of the awesome black hole Adi created), and it changes the brightness of the disk and the light it produces. I kept an option to turn off syncing so they behave normally without the song driving them. The loudness is calculated from the decoded song, then smoothed during playback so the changes aren't abrupt. **Sun speed** sets the maximum rotation speed, and even quiet parts keep the disk moving slowly. The color cycle runs independently of the song.

**Flying Nyan Cats** 
by Cameron
I noticed that there was an orbiting cube from level 1 and I wanted to replace it with a bunch of random Nyan Cats (Don't ask haha). I looked online and found a model which I then credited, and turned into an obj. The OBJ loader can then load the cat using the same code that was there to load the previous objs.

Every cat has a random orbit around the ship. I made a way to randomize the orbit based on the one from Level 1, which kind of worked, but I had to ask AI for help to make sure it was working right and the cats were facing the right way.

I think that this really elevated the scene, especially with the music it really turned up the ridiculousness of the whole project (especially in contrast to the interstellar stuff) which is exactly what I was looking for (Sorry Adi hehe!)


## 3. How the black hole works

by Adi

The black hole is the part we're the proudest of. There's no black hole model- it's all one fragment shader.

For every pixel, we shoot a ray of light out from the camera and move it forward in small steps. Every step, gravity pulls the ray's direction towards the hole. The closer the ray is, the harder it gets pulled:

```glsl
float dt = clamp(0.06 * r, 0.015, 0.6);   // small steps near the hole, big steps far away
v += -1.5 * h2 * p / (r2 * r2 * r) * dt;  // bend the direction towards the hole
p += v * dt;                              // move the ray forward
```

`p` is where the ray is, `r` is how far it is from the hole and `v` is which way it's going. That formula is the equation for how light moves around a (non-spinning) black hole, just rewritten as an extra push on the ray every step.

Then the pixel's color depends on what happens to the ray:

1. **It falls in** (`r < 1`)- the pixel is black. That's the black circle.
2. **It goes through the disk**- every time the ray crosses the flat disk around the hole, it picks up the glowing gas. The gas is hotter (whiter) closer in and spins faster closer in, and the side spinning towards you is brighter. Because the rays get bent, some of them go over the top or under the bottom of the hole and hit the **back** of the disk- which is why you can see the disk arching over the hole even though the disk is totally flat. We didn't make that arch, it just comes out of the bending!
3. **It escapes**- the pixel shows whatever star is in the ray's **bent** direction. We never change the star texture, we just look it up in a different direction:

```glsl
color += (1.0 - alpha) * texture(uSkybox, normalize(v)).rgb;
```

That's gravitational lensing, and it's why the stars near the edge get stretched into arcs and seem to flow around the hole as you move.

**Making the ship go behind it:** Since the black hole is drawn on top of everything as one big square, it has to tell the depth buffer how far away each pixel is- otherwise the ship would always be on top. So each pixel works out where its ray hit (the disk or the hole) and writes that depth with `gl_FragDepth`. The stars get the farthest depth possible. That's what makes the ship and the cats disappear behind the hole and come back out the other side.

**Shortcuts so it doesn't lag:** Rays that pass really far from the hole skip all the steps and just get bent once by a small amount (`2 / distance`, the classic formula for how much light bends around something heavy).



## 4. Future work

by Adi

If we had more time I'd want the black hole to actually spin (a spinning black hole makes the shadow lopsided, which would look sick) and for the disk to throw shadows onto the ship and cats. The black hole also runs the whole ray march for every pixel, so on a laptop with a really high resolution screen it can get choppy- drawing it at half resolution would help a lot. I'd also want to tie more of the show to the song than just the spin and the brightness, like having different "acts" that change the colors and cameras at certain points in the song.

by Cameron

My list (ordered) of future improvements
- Improve the performance. This is always interesting to me, to try to push the performance of this crazy program to the limit.
- Add more shader effects / shaders
  Add a way to change the texture of any object any other texture (like the brick examples we saw in class)
  Do more with lighting. The only 'advanced' lighting stuff I did was the colorful sun found in Level 3. I really want to try to make some spotlights or halos or stuff like that.
  The final shader effect that I would like to do is cell shading, which looked really cool.
- Make the effects sync in better with the song. Have more control over when effects happen and which effects happen rather than just listing to the volume of the song (Which is like always full blast).

## 5. How we made the assets

### Porting the Interstellar Ranger (by Adi)

1. **Get the model:** We downloaded "Interstellar Ranger One" from Sketchfab (CC BY, credit below). It came with an OBJ and a bunch of textures.
2. **Figure out which texture goes where:** The ship is 7 parts (hull, windows, glass, engine, docking hatch...) and each one had its own 4K texture- but they were all named the same thing, so we had no idea which texture was which. We drew each part's UV layout next to each texture and matched them up by their shapes.
3. **Combine them into one texture:** Our shader only takes one texture per model, so we packed all of them into one image (a texture atlas) and moved each part's UVs to its own square in the atlas. The glass didn't have a texture so it gets a dark blue tint.
4. **Fix the normals:** The OBJ didn't have any normals, and the loader would have smoothed them out and made the ship look blobby. So we calculated normals that keep the sharp edges between panels.

That took it from about 250 MB of textures down to under 1 MB!

### The Nyan Cat (by Cameron)
I found the model online, used a converter to change it from a glb to an obj, and asked Codex to use it like the other obj models in the project. 


## 6. AI Disclosure


**Aditya:**

I used Claude as a coding assistant on this project. Everything in my parts is a CG concept from class that I understood and was able to make use of: cube maps, Blinn-Phong lighting, shadow mapping, texture mapping, & transformation matrices. I came up with what each level should look like, worked out how each concept fit in, and tested and tweaked everything in the browser. Section 3 is me explaining how the black hole works.

**Cameron:**

I used Codex to help make the basic structure for some of the shaders and hook up the shader variables with the JavaScript WebGL programs. When I was having trouble implementing some of the unusual shaders, I asked for debugging assistance. I also used it to help implement the Nyan Cat object after I found it online. I had AI add the toggle UI so I could use those variables in the main part of the code, since I wanted to focus on the shader work rather than the UI.

## 7. Credits

- "Interstellar Ranger One" (https://skfb.ly/o8vEr) by Max Vizell is licensed under Creative Commons Attribution (http://creativecommons.org/licenses/by/4.0/). We combined its textures into one atlas and recalculated its normals.
- "Nyan Cat" model (https://sketchfab.com/3d-models/nyan-cat-b75b94dafc1b45bab8cba7ccff808c1e) by BaldiBaldimore is licensed under Creative Commons Attribution (http://creativecommons.org/licenses/by/4.0/).
- Nyan Cat song by momoko (https://aidn.jp/nyancatsong/).
- Spot by Keenan Crane (public domain), from the [CMU model repository](https://www.cs.cmu.edu/~kmcrane/Projects/ModelRepository/).
- Utah teapot and the bricks texture from the University of Utah [CS 4600](https://graphics.cs.utah.edu/courses/cs4600/fall2026/?prj=4) (Cem Yuksel).
- Starter code: the course's BLINK sample.
- The star skybox, hull texture and gold texture were generated for this project.
- [gl-matrix](https://glmatrix.net/) for the vector and matrix math.
