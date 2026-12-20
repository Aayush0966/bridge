# Bridge • Aurora

An interactive, six-chapter tour of the Android and CachyOS workflows in [the Bridge plan](../project.md). A photo travels to Linux in the opening scene. In the last scene, the same phone becomes a trackpad for editing that photo.

The devices and connection are simulated. The QR graphic contains a preview message. Pairing, sending a file and opening a link all happen inside this tab. The demo never requests a camera, reads the clipboard, installs an APK or controls the operating system. Music playback and the photo adjustment run locally in the browser.

## Run the tour

From the repository root run `python3 -m http.server 8000 --directory story` and open [Bridge](http://localhost:8000/). The tour uses browser modules and local assets. It needs no build step.

Scroll or swipe vertically through six scenes. Stop to hold a shot, or reverse direction to retrace it. The phone and laptop appear together only in the opening. You can also use the arrow keys, Page Up, Page Down, Home and End. The Chapters menu offers direct navigation and a reduced motion setting. The tour respects the system motion preference on load.

| Chapter | Interaction |
| --- | --- |
| [Bridge Drop](http://localhost:8000/#drop) | Send summit.jpg to Linux, pause the photo in flight and resume. |
| [Pairing](http://localhost:8000/#pair) | Simulate a scan inside the rotating ring, compare the two codes and confirm each device. |
| [File transfer](http://localhost:8000/#resume) | Reconnect at 50% and watch the mountain fill in as the file arrives. Replay to see the interruption. |
| [Browser handoff](http://localhost:8000/#read) | Send the journal link to Android and watch the spread fold into its cover. |
| [Morphenium](http://localhost:8000/#music) | Play three original clips on the turntable, seek on the waveform or change the volume. Audio starts when you press Play or select a track and pauses when you leave. |
| [Remote input](http://localhost:8000/#edit) | Enable the trackpad and drag across the photograph. The warmth slider also works with the arrow keys. Choose View photo to see the result or press Escape to stop. |

## Rendering and controls

A fixed stage follows native scroll. The damped scroll position in `js/camera.js` drives scene entrances, exits and caption timing. The next background fills the viewport before the previous one disappears. Long menu jumps skip intervening captions. Reduced motion switches directly between scenes.

- `js/hero.js` projects the anchors of the two CSS 3D devices. `js/light.js` draws the light trails along the same path as the screenshot.
- `js/portal.js` projects strands and particles around the pairing ring.
- `js/terrain.js` builds a seeded height field. The transfer position sets the bright edge of the restored terrain.
- `js/scene.js` positions each set, rotates the journal around its spine and draws the record player waveform using Web Audio when available. The summit photograph opens from the record label.
- `js/demo.js` defines the chapter states. `js/story.js` handles scroll, focus and controls. `js/player.js` handles audio and seeking. A paused demo retains its place when you revisit its chapter.

The landscape and sleeve images and three short music clips were generated for the tour. DM Sans and Cormorant Garamond are bundled with their SIL Open Font License notices in `assets/`.

## Checks

Run `node --test tests/story.test.mjs` with Node 22.7 or later. For visual changes, check portrait and landscape layouts, the interrupted transfer, both confirmations, the journal cover, audio when leaving the music chapter and dragging across the final photograph.
