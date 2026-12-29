# Bridge

Wireless file sharing, media controls and device handoff between Android and CachyOS with Hyprland.

**Website:** [bridge.lowkeybuilds.dev](https://bridge.lowkeybuilds.dev) · [Vercel deployment](https://bridge-khaki-beta.vercel.app)

Scan one code, approve with your fingerprint, and the two work as one. Copy on the laptop and paste on the phone. Open the phone, or any app on it, in a window on the laptop. Files, links and screenshots arrive ready to use. It all runs over local Wi-Fi, without an account, the internet or root access.

**Try the clients** · [Installation and pairing](docs/clients.md) · [Implementation and roadmap](docs/architecture.md)

The phone can also control a Linux media player, act as a trackpad, or share audio and camera. Developers get `bridge install`, `open`, `logs`, `shell` and `run` from the terminal. Showing the phone screen uses `adb` and `scrcpy`, and needs one extra scan the first time. The website remains an interactive simulation.

## Sambat for Noctalia v5

Click the Sambat bar widget to see the month, both dates, Kathmandu sunrise tithi and your events. The plugin uses the [Sambat website](https://github.com/Aayush0966/sambat)'s 24 seasonal landscape illustrations, month data and 2083 BS festival guide. It works offline.

![Illustrative panel layouts for BS, AD and the event editor](docs/sambat-panel.jpg)

*Preview rendered from the plugin controls with sample data. The shell supplies the final fonts, input styling and spacing.*

The Linux installer includes the plugin. To install just the plugin on Noctalia with plugin API 52 or newer, run `bash linux/noctalia/install.sh 5`, enable Bridge in Plugins and add Sambat to your bar. The bar and panel have separate script settings. Choose AD or BS for the bar in widget settings.

- Switch **BS / AD** without changing the selected day. Click the month name to browse the illustrated year. The display button cycles through system, dark and light.
- Choose a date and **Add event**. Type a title and press Enter to save an all-day event. For a timed event, use a preset or enter a 24-hour time. Use Ctrl+Enter to save from notes.
- Click a saved event to edit it. Use the date arrows to move it, or click Delete and confirm. Events stay in `events.json` in Noctalia’s plugin data directory. They are independent of browser storage.
- The month table covers 2000–2090 BS. Years after 2083 are projections. The festival guide covers 2083 BS only.

For plugin development, run `noctalia plugins lint linux/noctalia/v5` and `bash tests/sambat.sh` with the Luau CLI on your path. The tests use in-memory data and leave your calendar alone.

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
