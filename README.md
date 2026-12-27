# Bridge

Wireless file sharing, media controls and device handoff between Android and CachyOS with Hyprland.

**Website:** [bridge.lowkeybuilds.dev](https://bridge.lowkeybuilds.dev) · [Vercel deployment](https://bridge-khaki-beta.vercel.app)

Pair once, then share files, pass a link between devices or control music over local Wi-Fi. The first release is designed for use without an internet connection, account, USB setup, root access or debugging mode for the core features.

**Try the clients** · [Installation and pairing](docs/clients.md) · [Implementation and roadmap](docs/architecture.md)

The Android APK and the Hyprland desktop service exchange files and folders, text and links. The phone can also control a Linux media player, act as a trackpad, or share audio, camera and screen previews. Each receiving device controls access. The website remains an interactive simulation.

## Build

Use JDK 21 on Linux and Node 22+ for tests. For Android, point `ANDROID_HOME` to a local SDK with Platform 35 and Build Tools 35.0.0.

```sh
bash scripts/test.sh
bash scripts/android.sh
bash scripts/package.sh
```

The clients are early builds. See the [device test checklist](docs/clients.md#test-checklist) before using them in a call or relying on an unattended connection.

## Project structure

```
core/             Shared TLS session and resumable transfer engine
android/          Android service, share target, permissions and capture
linux/            Hyprland user service, GTK launcher, CLI and optional Quickshell capsule
ui/               Offline 3D interface shared by the two clients
scripts/          Build, test and package commands
website/          Static landing page
  index.html
  assets/         Local fonts, images and audio previews
  styles/         Base, device and feature styles
  js/             Entry point, navigation, simulations and rendering
docs/
  architecture.md Architecture and roadmap
  clients.md      Setup, usage and troubleshooting
  website.md      Landing page rendering and interaction guide
tests/            Offline tests for navigation, simulations and rendering
vercel.json       Static website deployment configuration
```

## Development

Serve the landing page locally from the repository root.

```sh
python3 -m http.server 8000 --directory website
```

Open [localhost:8000](http://localhost:8000/). The website has no build step or package dependencies. Vercel publishes the contents of `website/` at the root domain.

Run the offline tests using Node.js 22 or later.

```sh
node --test tests/*.test.mjs
```

## Documentation

- [Architecture and roadmap](docs/architecture.md) — pairing, trust, transport and planned platform integration.
- [Website development](docs/website.md) — feature previews, rendering, performance budgets and navigation.

## License

MIT
