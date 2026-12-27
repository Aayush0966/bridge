# Bridge interactive design study

This standalone browser preview illustrates the first sharing and media experiences in [the project plan](../project.md). All device data, playback and transfers are simulated in memory. No pairing, permissions, network discovery or actual file access occurs.

## Preview locally

From the repository root run `python3 -m http.server 8000 --directory story` and open [the preview](http://localhost:8000/). All scripts, fonts and artwork are local. Serving over HTTP lets the browser load the JavaScript modules.

| Shortcut | Design | Visual treatment |
| --- | --- | --- |
| 1 | [Aurora](http://localhost:8000/#aurora/1) | Floating devices and a luminous transfer path |
| 2 | [Pocket Crossing](http://localhost:8000/#pocket/1) | Miniature islands and files travelling across a bridge |
| 3 | [Himalayan Glow](http://localhost:8000/#glow/1) | Mountain sunset, water and a golden arc |

Scroll, swipe vertically or use the arrow keys to move between chapters. The current URL includes the design and chapter. Choose a different design during a transfer to compare the same moment. The Chapters menu includes a reduced-motion switch and the page honors the system preference.

## Review the story

1. Play Bridge Drop, pause, then resume. Watch the file reach the laptop.
2. Send a simulated APK back. At 50% the connection drops. Reconnect to finish from the saved position.
3. Play, pause and skip tracks on the silent Morphenium remote. The two screens use a shared playhead.

## Implementation and checks

The HTML and CSS form the device models. The scene projects their 3D transforms onto a canvas for the trails, while the screen contents and controls remain in the DOM. The island and lake environments use pre-rendered artwork. No runtime packages or build step are required.

Run `node --test tests/story.test.mjs` from the repository root with Node 22.7 or newer. The tests cover transfer state, interruption, playback and path geometry. Check desktop and portrait layouts when changing the device coordinates or art.

DM Sans and Cormorant Garamond are bundled as Latin subsets. Their SIL Open Font License notices are in the assets directory.
