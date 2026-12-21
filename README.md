# Bridge

Wireless file sharing, media controls and device handoff between Android and CachyOS with Hyprland.

**Website:** [bridge.lowkeybuilds.dev](https://bridge.lowkeybuilds.dev) · [Vercel deployment](https://bridge-khaki-beta.vercel.app)

Pair once, then share files, pass a link between devices or control music over local Wi-Fi. The first release is designed for use without an internet connection, account, USB setup, root access or debugging mode for the core features.

The website demonstrates six planned features with interactive, simulated workflows. The native Android and Linux apps are still in development planning.

## Project structure

```
website/          Static landing page
  index.html
  assets/         Local fonts, images and audio previews
  styles/         Base, device and feature styles
  js/             Entry point, navigation, simulations and rendering
docs/
  architecture.md Product architecture and roadmap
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
