# Bridge

Wireless file sharing, media controls and device handoff between Android and CachyOS with Hyprland.

**Live tour:** [bridge.lowkeybuilds.dev](https://bridge.lowkeybuilds.dev) · [Vercel deployment](https://bridge-khaki-beta.vercel.app)

Bridge connects a CachyOS laptop running Hyprland with an Android phone over Wi-Fi. Pair once, then share files, pass a link between devices or control music without plugging anything in. The first release is designed to work at home with the internet disconnected, with no account, USB setup, root access or debugging mode required for the core features.

## Explore

- [Aurora tour](https://bridge.lowkeybuilds.dev) — a six-chapter interactive walkthrough of Bridge Drop, pairing, resumable file transfer, browser handoff, Morphenium playback and remote input. The devices and connection are simulated in the browser.
- [Project plan](project.md) — architecture, pairing and trust model, transport, and roadmap.
- [Tour notes](story/README.md) — how the Aurora scenes are rendered and controlled.

## Run the tour locally

```bash
python3 -m http.server 8000 --directory story
```

Then open http://localhost:8000/. The tour uses browser modules and local assets and needs no build step.

## Status

Proposed architecture and roadmap. The Android and Linux applications are not built yet; this repository holds the project plan and the interactive tour.

## License

MIT
