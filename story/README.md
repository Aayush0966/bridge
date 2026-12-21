# Bridge • Aurora

**Live tour:** [bridge.lowkeybuilds.dev](https://bridge.lowkeybuilds.dev) · [Vercel deployment](https://bridge-khaki-beta.vercel.app) · [Source repository](https://github.com/Aayush0966/bridge)

An interactive, six-chapter tour of the Android and CachyOS workflows in [the Bridge plan](../project.md). A photo travels to Linux in the opening scene. In the last scene, the same phone becomes a trackpad for editing that photo.

The devices and connection are simulated. The QR graphic contains a preview message. Pairing, sending a file and opening a link all happen inside this tab. The demo never requests a camera, reads the clipboard, installs an APK or controls the operating system. Music playback and the photo adjustment run locally in the browser.

## Run the tour

From the repository root run `python3 -m http.server 8000 --directory story` and open [Bridge](http://localhost:8000/). The tour uses browser modules and local assets. It needs no build step.

Scroll or swipe vertically through six scenes. Stop to hold a shot, or reverse direction to retrace it. The phone and laptop appear together only in the opening. You can also use the arrow keys, Page Up, Page Down, Home and End. The Chapters menu offers direct navigation and a reduced motion setting. The tour respects the system motion preference on load.

| Chapter | Interaction |
| --- | --- |
| [Bridge Drop](https://bridge.lowkeybuilds.dev/#drop) | Send summit.jpg to Linux, pause the photo in flight and resume. |
| [Pairing](https://bridge.lowkeybuilds.dev/#pair) | Simulate a scan inside the rotating ring, compare the two codes and confirm each device. |
| [File transfer](https://bridge.lowkeybuilds.dev/#resume) | Reconnect at 50% and watch the mountain fill in as the file arrives. Replay to see the interruption. |
| [Browser handoff](https://bridge.lowkeybuilds.dev/#read) | Send the trail journal link to Android. The wide browser tab becomes a portrait page. |
| [Morphenium](https://bridge.lowkeybuilds.dev/#music) | Play three original clips, seek along the timeline or adjust the volume. The light trails respond to the audio spectrum. Audio starts when you press Play or select a track and pauses when you leave. |
| [Remote input](https://bridge.lowkeybuilds.dev/#edit) | Enable the trackpad and drag across the photograph inside the Bridge arch. The reflection changes with the photograph. The warmth slider also works with the arrow keys. Choose View photo to see the result or press Escape to stop. |

## Rendering and controls

A fixed stage follows native scroll. The damped scroll position in `js/camera.js` drives scene entrances, exits and caption timing. The next background fills the viewport before the previous one disappears. Long menu jumps skip intervening captions. Reduced motion switches directly between scenes.

- `js/hero.js` projects the anchors of the two CSS 3D devices. `js/light.js` draws the light trails along the same path as the screenshot.
- `js/portal.js` projects strands and particles around the pairing ring.
- `js/terrain.js` builds a seeded height field. The transfer position sets the bright edge of the restored terrain.
- `js/scene.js` coordinates the visible scenes. `js/aurora.js` projects the browser tab in 3D, draws a sound wave using Web Audio when available, and frames the opening summit inside the Bridge arch. A small offscreen buffer supplies the moving reflection.
- `js/demo.js` defines the chapter states. `js/story.js` handles scroll, focus and controls. `js/player.js` handles audio and seeking. A paused demo retains its place when you revisit its chapter.

The landscape and sleeve images and three short music clips were generated for the tour. DM Sans and Cormorant Garamond are bundled with their SIL Open Font License notices in `assets/`.

