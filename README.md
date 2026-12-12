# Northline Migration

This is a live Three.js reconstruction of the seven-second [Bird Migration preview on MotionSites](https://motionsites.ai/design/bird-migration). The reference is [sky-creatures-descent.mp4](https://pub-86dc5b5484314368ac5436a674b0d919.r2.dev/aaaf/sky-creatures-descent.mp4). The page generates its imagery with WebGL, GLSL and HTML. It does not stream the recording.

## Run locally

Use Node.js 22 or newer. In the project directory, run

```sh
npm ci
npm start
```

Open [the seven-second loop](http://127.0.0.1:4173/?film) or [the scroll experience](http://127.0.0.1:4173/). WebGL 2 with floating-point render targets is required. Use the HTTP server for ES modules. After installation the site reads all assets locally.

* On the loop, press Space to pause or resume. Scrolling, touch or chapter navigation switches to interactive control. Refresh to replay.
* The scroll experience includes the intro, menu, optional wind, cursor distortion, draggable moon and four chapters.
* To inspect a specific frame, use a URL such as [frame 234](http://127.0.0.1:4173/?frame=234). Frames run from 0 through 419. The interactive fluid trail depends on the preceding frames.

## Export and test

```sh
npx playwright install chromium
npm test
npm run render
```

The renderer serves the page on an ephemeral loopback port, steps through the timeline in Chromium, and pipes all 420 frames to FFmpeg. It writes a silent H.264 video at 1440 × 810 and 60 fps to `exports/northline-migration.mp4`. The reference also has no audio track. The wind is available in the browser only.

## Edit the project

- `src/main.mjs` creates the renderer, viewport, scenes and playback loop.
- `src/film.mjs` contains the camera timing, captions, wipes and switch to scrolling. `src/pointer.mjs` contains pointer positions sampled from the visible recording.
- `src/paths.mjs` contains the supplied paths and placements. `src/stage.mjs` maps the timeline to camera position, focal length and gaze.
- `src/scenes/` contains the vortex, moon, dawn and journey. `src/drawing.mjs` draws the flocks and particles.
- `src/pipeline.mjs`, `src/shaders.mjs` and `src/fluid.mjs` composite the transitions and final image.
- `src/titles.mjs`, `src/controls.mjs` and `src/dom.mjs` manage typography, input and wind audio.
- `assets/sources.json` records the original URLs of the four textures and four models supplied with the brief.

The timing was measured from the preview. Procedural flocks, snowfall, lighting, camera drift and fluid trails can differ from the recording. Seeded placement keeps repeated renders consistent.
