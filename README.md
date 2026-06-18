# Interactive Gallery

Walk-through 3D shader gallery made with Nuxt, Vue 3, Three.js and GLSL.

It has three rooms, shader paintings, nameplates, a few procedural sculptures, first-person controls and optional webcam input for the video pieces.

## Requirements

- Node.js 20.19+ or 22.12+
- npm
- desktop browser with WebGL 2
- webcam is optional

With nvm:

```bash
nvm use
```

## Running

```bash
npm install
npm run dev
```

Open the local URL from the terminal, usually `http://localhost:3000`.

Build:

```bash
npm run build
npm run preview
```

Static export:

```bash
npm run generate
```

## Controls

- Mouse: look around
- WASD: move
- Space: jump
- Esc: unlock pointer

The gallery is desktop-only because it uses pointer lock and keyboard movement.

## Interaction

- Black plaque: mouse interaction
- Red dot: click interaction
- Room 3 pieces: click toggles the video effect
- Sumi Ink: hold left mouse button to draw

Some pieces, like Mandelbrot and Soap Film, just animate on their own.

## Webcam

Room 3 uses `assets/videos/portrait.mp4` by default. On the start screen, the webcam checkbox can replace it with the camera feed.

## Rooms

Each room has six paintings and one sculpture.

**Room 1**  
CRT Monitor, Sumi Ink, Cells, Silent Hill, Smoke, Organic Rust  
Sculpture: Signal Sphere

**Room 2**  
Soap Film, Mandelbrot, Lichen, Rainy Window, Pond, Chromatic Trail  
Sculpture: Twist Cube

**Room 3**  
Hologram, Double Exposure, Stained Glass, Poster Print, Thermal Vision, ASCII Art  
Sculpture: Alien Core

## Notes

- Room order comes from `PAINTING_DEFINITIONS`.
- There are six paintings per room.
- Room 3 video pieces share the same portrait video source.
- Phones and tablets show a desktop-only screen.

## Credits

Third-party textures, media, and libraries — see [CREDITS.md](./CREDITS.md).
