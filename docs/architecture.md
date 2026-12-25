# Bridge

Bridge connects a CachyOS laptop running Hyprland with an Android phone over Wi-Fi. Pair once, then share files, pass a link between devices or control music without plugging anything in.

**Status** — First client implementation. See [setup and usage](clients.md). The Aurora website is a separate simulated tour.

## What runs today

The Android app and Linux user service share a Java protocol engine. Platform services own permissions, file selection, notifications and capture. A bundled offline UI uses Android WebView and GTK with WebKitGTK. Both load the same local assets and 3D device geometry. Quickshell is an optional desktop status surface.

```mermaid
flowchart TB
    Android["Android share sheet and device controls"] --> Hub["Foreground service and Android Keystore"]
    Hub <--> Phone["Shared Java peer"]
    Phone <-->|"Pinned TLS 1.3 on TCP 42831"| Laptop["Linux Java peer"]
    Laptop <-->|"User-only Unix socket"| UI["GTK window and CLI"]
    Laptop <--> Tools["MPRIS, PipeWire and Wayland"]
    UI --> Bar["Quickshell or Waybar"]
```

- The laptop generates a private PKCS12 keystore under its user state directory. The password file sits beside it with the same user-only permissions. Protect that directory and back it up only to trusted storage.
- QR pairing pins the exact TLS certificate, carries a random single-use ticket and displays the same six digits on both devices. The phone approves, behind its screen lock, with separate opt-ins for automatic file acceptance, clipboard sync, input and wireless debugging restoration. The Android Keystore signing key proves phone identity against a new challenge on each connection.
- A bounded writer multiplexes JSON control headers and binary bodies over one TCP connection. Large transfers use a window of six 128 KiB chunks. A stalled TCP path can delay interactive traffic. Audio is mono 24 kHz PCM and video uses bounded JPEG frames for initial interoperability.
- Private disk snapshots, transfer metadata and final digest checks provide resumption. The receiver can opt into automatic saving from its paired device. Nothing opens automatically.
- MPRIS supplies player controls. Notification forwarding is package-name only. Screen and camera capture are one way, with Android consent. Remote input starts with the phone's screen lock and ends five minutes after the last touch. Remote connectivity is opt-in via an existing private Tailscale interface.
- The laptop shows the phone and its apps with `scrcpy` over wireless `adb`. With Restore wireless debugging enabled, pairing `adb` once lets it grant the Android app permission to turn wireless debugging back on, so later launches need no steps. Apps open on their own virtual display and window.
- Copied text follows `wl-paste --watch` to the phone. Android only allows clipboard reads from a focused window, so the phone sends through a tile, the selection menu or the share sheet.
- The CLI supports app handoffs. Full app-specific state migration, cross-device playback continuation, telephone calls and a general SDK are still future work.

## Original design and future directions

The following proposal records the initial design. Rust, Iroh, UniFFI, Compose, SQLite, Opus and WebRTC remain possible later changes. The shared JVM engine currently avoids an Android NDK dependency and lets the same protocol code run in the desktop test suite.

**Website:** [bridge.lowkeybuilds.dev](https://bridge.lowkeybuilds.dev) · [Vercel deployment](https://bridge-khaki-beta.vercel.app) · [Source repository](https://github.com/Aayush0966/bridge)

## First release

The first release should work at home with the internet disconnected. It should also work away from home when the laptop joins the phone's hotspot and the devices can reach each other. No account, USB setup, root access or debugging mode is required for the core features.

A good first demonstration is to take a screenshot on Android, choose **Share → Bridge → Laptop**, and paste the image into an open desktop app. Then send an APK back from the laptop, interrupt Wi-Fi halfway through, reconnect and resume the transfer. Android retains control of installation.

## Architecture

Both devices run the same Rust library. Native adapters own permissions, background execution, clipboard access and media integration. The interfaces can change independently of the network protocol.

```mermaid
flowchart TB
    subgraph Phone["Android"]
        UI["Kotlin and Jetpack Compose"] --> Service["Android service and share target"]
        Service <--> CoreA["Bridge Core via UniFFI"]
    end
    CoreA <-->|"Encrypted QUIC over Wi-Fi"| CoreL
    subgraph Laptop["CachyOS and Hyprland"]
        CoreL["Bridge Core in a Rust user service"] <--> Shell["Quickshell and QML"]
        CoreL <--> Desktop["Wayland, D-Bus and PipeWire"]
        Desktop <--> Apps["Morphenium and other apps"]
    end
```

| Layer | Choice | Responsibility |
| --- | --- | --- |
| Shared engine | Rust and Tokio | Pairing, device identities, sessions, permissions, retry logic and transfers |
| Transport | Iroh over QUIC with TLS 1.3 | Authenticate peers and carry independent control and file streams |
| Discovery | DNS-SD over mDNS, Android NSD | Find the laptop on the local network after its address changes |
| Android | Kotlin, Jetpack Compose and Mozilla UniFFI | Native screens, share targets, permission prompts and bindings to the Rust core |
| Linux | Rust service managed by systemd in the user session | Start at login and connect to desktop services without running as root |
| Desktop UI | Quickshell and QML | Hyprland status item, transfer progress and device controls |
| Local persistence | SQLite | Store trusted public identities, permissions and resumable transfer state |
| Media | MPRIS, PipeWire, Opus and later WebRTC | Playback controls, a virtual microphone and eventually camera or screen streaming |

## Connecting without cables

1. **Same Wi-Fi.** The laptop advertises a local service. Android discovers it and initiates a connection. Both peers can then send data. For the first pairing, the QR code can also carry the current local address if multicast discovery is blocked.
2. **Phone hotspot.** Join the laptop to the hotspot and reuse the same protocol. If the network isolates clients, explain that the devices cannot reach each other and offer a different network.
3. **Different networks, later.** A separate opt-in mode can try direct connections across networks and fall back to an encrypted Iroh relay. Show the active route and allow remote access to be disabled per device. A relay can see connection metadata even when it cannot read the payload.

For the local release, configure Iroh with a minimal preset, disable relays and public address lookup, and restrict connections to the selected local network. Verify that pairing and transfer generate no external traffic. Bluetooth Low Energy can be evaluated later for nearby discovery. It is optional.

### Pairing and trust

- Generate and persist a separate identity on each device. Protect the Android secret with a Keystore-backed encryption key. Use the desktop secret service on Linux.
- Display a short-lived, single-use QR invitation on the laptop. Include the laptop's public identity, local connection details and a random invitation token. Keep private keys on their originating devices.
- The phone connects to the identity in the invitation. Show a matching verification code bound to the pairing session and both identities. Require confirmation on both screens before saving trust.
- Grant capabilities separately. File sharing does not grant clipboard, notification, microphone or remote input access.
- On reconnect, check the authenticated identity against the approved device list. Discovery names and IP addresses never establish trust.
- Revoking a device closes its sessions, cancels pending work and blocks reconnection until a new pairing is approved.

### Sessions and transfers

Negotiate protocol versions and supported features when a session opens. Use a reliable control stream for requests, approvals, acknowledgements and cancellation. Give each file transfer its own stream so large files do not block controls.

For a file transfer, send an offer with a transfer ID, filename, size and digest. Check available space and get approval before accepting. Write to a temporary file inside the selected destination, reject unsafe paths, checkpoint verified progress and check the final digest before publishing the file. On reconnect, resume only if the source is unchanged. Never open or execute a received file automatically.

Retry disconnected sessions with increasing delays. Keep pending file offers visible. Expire stale clipboard items and discard old input events, playback commands and microphone frames instead of replaying them later.

## Everyday features

| Feature | Intended experience | Implementation boundary |
| --- | --- | --- |
| Bridge Drop | Share a screenshot, folder or build in either direction and resume interrupted transfers | Android share target and document picker, plus a Hyprland drop area and configurable shortcut |
| Clipboard | Paste a shared phone screenshot on the laptop or copy laptop text on the phone | Use explicit sharing or a focused Android activity. Exclude sensitive items and keep clipboard history off by default |
| Device status | See battery level, connection route and current transfers. Ring a connected device | Show the last update time when a device is offline |
| Notifications | Choose which phone apps can display notifications on the laptop | Require notification access, start with an empty allowlist and hide sensitive content on the lock screen |
| Morphenium | Use the phone to pause, skip, seek or adjust laptop playback | Use the existing Linux MPRIS interface. Add an app integration for queue edits and playback handoff |
| Browser handoff | Send a page to the other device and continue reading | Start with shared URLs. Add a browser extension for richer state with explicit permission |
| Wireless microphone | Choose Bridge Microphone in a desktop call while listening through headphones | User starts capture on Android. Send Opus audio over the encrypted session to a PipeWire virtual source |
| Remote input | Use the phone as a trackpad or keyboard | Require a compatible Wayland input backend, session approval and an immediate stop control. Stop on lock |
| Camera and mirroring | Use the phone camera in desktop apps or view the phone screen | Prototype WebRTC with explicit camera or screen capture permission and a visible stop control |

Full phone-call continuity is exploratory. Android permissions, device support and audio routing need validation before including it in a release.

## Interface and power management

**Hyprland.** Keep a small phone icon in the top bar. Expand it into a compact panel for the connected device, battery, media controls and recent transfers. During a transfer, show a progress capsule with pause and cancel actions.

**Android.** Open to the paired laptop, connection status, current media and transfer queue. Put common actions in the system share menu and Quick Settings. Show which permissions are active and let the user turn off individual features.

Android limits background clipboard reads and can defer networking during Doze. A Quick Settings tile should open a focused sharing action. Use a user-started connected-device foreground service for eligible active sessions, with the required permissions and visible controls. Request local network access when required by the target Android version. Start microphone and camera sessions from a visible user action. Reconnect after sleep and avoid continuous discovery or polling.

## Application integrations

The Bridge SDK should expose a small set of versioned, permission-checked actions. Applications register the actions they support. A paired device can request only approved actions. Never expose a general-purpose remote shell.

| Application | First integration |
| --- | --- |
| [Morphenium](https://github.com/Aayush0966/Morphenium/blob/main/linux/README.md) | Control the existing Linux player over MPRIS. For handoff, confirm that the destination can play the track before pausing the source. Keep existing library sync separate |
| Wave | Continue a draft on another authorized device after explicit selection |
| Kharcha | Open an approved report on the laptop without forwarding raw banking notifications |
| Nova or Kestrel | Invoke an approved Bridge action such as sending a selected APK |
| Apogee and BuildLens | Send a selected project page or build to the paired device |

## Proposed repository layout

| Path | Purpose |
| --- | --- |
| `core/` | Shared Rust engine, discovery, identity, protocol and transfers |
| `android/` | Compose app, services, permissions and UniFFI bindings |
| `linux/` | User service, Quickshell UI, desktop adapters and systemd units |
| `sdk/` | Versioned interfaces for Rust, Kotlin and JavaScript integrations |
| `integrations/` | App-specific adapters, starting with Morphenium |
| `tests/` | Protocol, permission, reconnection and cross-device scenarios |

## Roadmap

| Phase | Deliverable | Completion check |
| --- | --- | --- |
| 1. Foundation | Wireless discovery, pairing, trust and reconnection | Pair with internet disconnected, reconnect after an IP change and reject a revoked device |
| 2. Everyday sharing | File transfers, screenshots, clipboard actions and battery status | Complete the screenshot and interrupted APK demonstration on real devices |
| 3. Desktop integration | Selected notifications, browser handoff and Morphenium controls | Control desktop playback from Android and verify that excluded notifications stay private |
| 4. Continuity | Wireless microphone, webcam, trackpad and keyboard | Test a real call, stop capture from the phone and verify that locking the laptop disables input |
| 5. Remote access | Optional internet connectivity and screen mirroring | Test direct and relayed sessions, then verify that local-only mode prevents remote access |
| 6. App ecosystem | SDK and additional app integrations | Demonstrate a permitted action through Nova and reject the same action after revocation |

## Engineering references

- [Iroh connection model and relays](https://docs.iroh.computer/about/faq) and [endpoint settings](https://docs.rs/iroh/latest/iroh/endpoint/struct.Builder.html)
- [Mozilla UniFFI](https://mozilla.github.io/uniffi-rs/latest/) and [Quickshell](https://quickshell.org/about/)
- [Android local network permission](https://developer.android.com/privacy-and-security/local-network-permission) and [network service discovery](https://developer.android.com/reference/android/net/nsd/NsdManager)
- [Android clipboard access](https://developer.android.com/privacy-and-security/risks/secure-clipboard-handling), [foreground service types](https://developer.android.com/develop/background-work/services/fgs/service-types) and [Doze](https://developer.android.com/training/monitoring-device-state/doze-standby)
- [PipeWire virtual audio sources](https://docs.pipewire.org/page_module_loopback.html)
