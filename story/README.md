# Bridge • Aurora

An interactive, six-chapter tour of the Android and CachyOS workflows in [the Bridge plan](../project.md). A photo travels to Linux in the opening scene. In the last scene, the same phone becomes a trackpad for editing that photo.

The devices and connection are simulated. The QR graphic contains a preview message. Pairing, sending a file and opening a link all happen inside this tab. The demo never requests a camera, reads the clipboard, installs an APK or controls the operating system. Music playback and the photo adjustment run locally in the browser.

## Run the tour

From the repository root run `python3 -m http.server 8000 --directory story` and open [Bridge](http://localhost:8000/). The tour uses browser modules and local assets. It needs no build step.

Scroll or swipe vertically to follow the devices along a continuous camera path. Pause between chapters to hold a shot, or reverse direction to retrace it. You can also use the arrow keys, Page Up, Page Down, Home and End. The Chapters menu offers direct navigation and a reduced motion setting. The tour respects the system motion preference on load.

| Chapter | Interaction |
| --- | --- |
| [Bridge Drop](http://localhost:8000/#drop) | Send summit.jpg to Linux, pause the photo in flight and resume. |
| [Pairing](http://localhost:8000/#pair) | Simulate a scan, compare both codes and confirm each device. |
| [File transfer](http://localhost:8000/#resume) | Send an update and reconnect after Wi-Fi drops at 50%. |
| [Browser handoff](http://localhost:8000/#read) | Move the trail journal from the laptop to the phone. |
| [Morphenium](http://localhost:8000/#music) | Play three original short tracks, skip between them and adjust the volume. Audio begins on Play and pauses when you leave. |
| [Remote input](http://localhost:8000/#edit) | Enable the trackpad and drag horizontally on the phone. Arrow keys adjust warmth by five points. Choose View photo to see the result or press Escape to stop. |

## How the scene works

The phone and laptop are CSS 3D models. The poses in `js/geometry.js` define the six chapter views. The five paths in `js/camera.js` use separate phone and laptop curves for portrait and landscape. The same scroll position drives the hinge, reflections, captions and light effects. Reduced motion skips these paths. The renderer in `js/scene.js` projects points from both screens using the same transforms as the devices. The canvas layers in `js/light.js` draw the light trails, scan orbits and record visualizer. Web Audio supplies the spectrum when available.

`js/demo.js` owns chapter content and interaction state. `js/story.js` handles scroll, focus and controls. `js/devices.js` draws each screen and applies the photo tone. `js/player.js` manages local audio playback.

The landscape and sleeve images and three short music clips were generated for the tour. DM Sans and Cormorant Garamond are bundled with their SIL Open Font License notices in `assets/`.

## Checks

Run `node --test tests/story.test.mjs` with Node 22.7 or later. For visual changes, check portrait and landscape layouts, the paused transfer, both confirmations, audio when leaving the page and dragging on the transformed phone screen.
