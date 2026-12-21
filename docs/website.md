# Bridge website

[Live website](https://bridge.lowkeybuilds.dev) · [Architecture and roadmap](architecture.md)

The landing page presents six interactive previews of planned Android and CachyOS workflows. All device actions are simulated in the browser. The previews never request camera permission, access the clipboard, install an APK or control the operating system. Music previews use the bundled original clips and are only played after a user action.

## Run locally

From the repository root, run `python3 -m http.server 8000 --directory website`, then open [localhost:8000](http://localhost:8000/). No build step is needed.

Scroll or swipe to explore the features. The Features menu and footer offer direct navigation. Existing feature hashes and older Aurora bookmarks continue to work. Bridge follows the operating system's reduced-motion preference automatically.

| Feature | Interaction |
| --- | --- |
| [Bridge Drop](https://bridge.lowkeybuilds.dev/#drop) | Send summit.jpg to Linux, pause the transfer and resume. |
| [Pairing](https://bridge.lowkeybuilds.dev/#pair) | Simulate a scan, compare two codes and confirm each device. |
| [File transfer](https://bridge.lowkeybuilds.dev/#resume) | Reconnect at 50% and watch the restored terrain as the file arrives. |
| [Browser handoff](https://bridge.lowkeybuilds.dev/#read) | Send the trail journal link to Android. The wide tab becomes a portrait page. |
| [Morphenium](https://bridge.lowkeybuilds.dev/#music) | Play local audio previews, seek, choose a track or adjust the volume. |
| [Remote input](https://bridge.lowkeybuilds.dev/#edit) | Enable the trackpad and drag or use the warmth slider to adjust the photograph. |

## Rendering and navigation

Everything served to visitors lives in `website/`.

- `js/main.js` owns native scroll, feature selection, media controls and the demand-driven render loop.
- `js/camera.js` follows native scroll using a short bounded ease. Direct feature navigation jumps immediately to the requested stop.
- `js/scene.js` manages visible scenes and canvas lifetimes. Hidden canvases release their backing stores.
- `js/render-budget.js` defines the pixel budget, lightweight device profile and conditions for scheduling another frame.
- `js/hero.js`, `js/light.js`, `js/portal.js`, `js/terrain.js` and `js/aurora.js` draw the effects for individual features.
- `js/demo.js` defines feature preview states. `js/player.js` handles media playback, seeking and audio analysis.
- `styles/` separates the base interface, CSS 3D device models and feature styling.

## Performance

The renderer schedules work only while scroll is settling, a pointer is moving, a demo is active or a resize/asset event invalidates a scene. It stops on idle, while the navigation dialog is open and when the document is hidden. At most two canvases have large backing buffers during transitions. Each desktop canvas is capped at 1.2 million pixels, and the lightweight profile caps it at 620,000 pixels. The lightweight profile is selected on mobile or lower-resource devices and when repeated paint work exceeds the desktop frame budget.

The local audio previews are loaded on demand. The music covers load when the music preview is selected. The terrain height fields and their per-point data are cached across visits.

Fonts, images and original audio previews remain bundled. Font license notices are in `website/assets/`.

## Tests

Run `node --test tests/*.test.mjs` from the repository root. Tests cover feature state machines, legacy bookmarks, scroll navigation, scene geometry, canvas workloads, pixel budgets and static asset references.
