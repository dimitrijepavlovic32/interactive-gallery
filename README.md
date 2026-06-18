# Interactive Gallery

Walk-through 3D gallery built with Nuxt, Vue 3, and Three.js. Each wall piece is a custom GLSL shader — some react to mouse movement or clicks, some run on their own time, and Room 3 is built around a shared portrait video source.

You get a loading screen first, then a splash overlay with controls, then first-person walk mode through three rooms.

## Requirements

- Node.js **20.19+** or **22.12+** (Nuxt 4 — older Node versions will fail the build)
- npm (ships with Node)
- Desktop or laptop browser with WebGL 2
- Webcam only if you want the Room 3 camera toggle — needs `localhost` or HTTPS

```bash
node -v
```

This repo includes `.nvmrc`. If you use nvm:

```bash
nvm install
nvm use
```

## Run locally

From the project root:

```bash
npm install
npm run dev
```

`postinstall` runs `nuxt prepare` and sets up the `.nuxt` folder. You do not need to run that yourself.

Open the URL from the terminal — usually `http://localhost:3000`.

What you should see:

1. Loading bar while shaders, textures, and images preload.
2. Splash screen with controls and an optional webcam checkbox.
3. Click **Play**, then click the canvas to lock the pointer.
4. Walk with WASD, look with the mouse, jump with Space.

Stop the server with `Ctrl+C`.

If `npm install` or `npm run build` fails, check Node is 20.19+. Delete `node_modules` and `package-lock.json`, switch Node version, install again. If WebGL is black, try another browser or check extensions blocking the canvas. If the port is taken, Nuxt will pick another one — read the terminal output.

## Production build

```bash
npm run build
npm run preview
```

Static export if you need it:

```bash
npm run generate
```

## Desktop only (phones and tablets)

The gallery needs pointer lock, WASD, and a mouse. On phones, tablets, and very narrow viewports you get a **Desktop only** screen instead of the loader.

That check runs on load and updates when the window is resized, so a narrowed desktop window shows the same message until you widen it again. The WebGL scene is not mounted in that mode.

## Controls

After pointer lock:

- **Mouse** — look
- **WASD** — move
- **Space** — jump
- **Esc** — release pointer

Nameplates under each painting:

- **Black plaque** — shader follows mouse while you look at the piece
- **Red dot** — also reacts to click (Room 3 pieces toggle their effect; Sumi Ink draws while you hold LMB)

Mandelbrot, Soap Film, and a few others just animate — no plaque interaction.

## Webcam (Room 3)

Room 3 has six shaders that sample the same portrait clip (`assets/videos/portrait.mp4`): Hologram, Double Exposure, Stained Glass, Poster Print, Thermal Vision, ASCII Art.

On the splash screen you can check **Use webcam for video feed**. You get a preview in the overlay. The stream is not wired into Three.js until you click **Play** — that keeps the frosted background from fighting the preview during startup. After Play, those six pieces read from your camera instead of the file.

Leave the toggle off to keep the bundled portrait video.

## What's in each room

Six paintings per room — back wall fills first (up to three), then front wall. One sculpture per room.

**Room 1** — CRT Monitor, Sumi Ink, Cells · Silent Hill, Smoke, Organic Rust · sculpture: Signal Sphere

**Room 2** — Soap Film, Mandelbrot, Lichen · Rainy Window, Pond, Chromatic Trail · sculpture: Twist Cube

**Room 3** — Hologram, Double Exposure, Stained Glass · Poster Print, Thermal Vision, ASCII Art · sculpture: Alien Core

## Where things live

```
app/app.vue                      shell — loader, splash, canvas, mobile gate
assets/shaders/                  GLSL sources (imported with ?raw)
assets/images/                   photos for CRT, pond, rain window, etc.
assets/videos/portrait.mp4       default source for Room 3
assets/textures/                 floor + wall PBR sets
components/three/core/           engine, paintings, room, input
components/three/core/painting-config.js     piece list + flags
components/three/core/sculpture-config.js    pedestal pieces
components/three/core/video-source.js        portrait file ↔ webcam swap
components/ui/PlayOverlay.vue    splash + webcam preview
components/ui/MobileUnsupported.vue   phone/tablet block screen
components/ui/mobile-detect.js   viewport + device checks
components/ui/SiteLoader.vue     loading progress UI
components/three/ThreeStage.vue  Vue wrapper around the engine
```

Worth knowing if you dig in:

- Vue owns the shell; the render loop lives in plain JS (`engine.js`).
- `painting-config.js` is the catalogue — order in the array is room order, six per room.
- Room 3 pieces share one hidden `<video>` and one `VideoTexture`. `video-source.js` swaps between the mp4 and a webcam `MediaStream` without rebuilding materials.
- Adaptive resolution drops pixel ratio when FPS tanks, but only while you are actually playing — not on the splash screen.

## Adding a piece

1. Drop a fragment shader in `assets/shaders/` (vertex shader usually reuses `painting.vert.glsl`).
2. Add an entry to `PAINTING_DEFINITIONS` in `painting-config.js` — pick `type`, set interaction flags (`usesHit`, `plaqueInteractive`, etc.).
3. For another Room 3-style effect: `type: 'videoDither'`, point `texture.url` at `PORTRAIT_VIDEO_URL`.

Sculptures go in `sculpture-config.js`.

## Credits

Third-party textures, media, and libraries — see [CREDITS.md](./CREDITS.md).

## Stack

Nuxt 4, Vue 3, Three.js r182, GLSL on painted quads. Vite bundles it; `three` and `vue` are split into manual chunks in `nuxt.config.ts`.
