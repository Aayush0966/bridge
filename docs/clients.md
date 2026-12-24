# Bridge for Android and Hyprland

The two clients share a small protocol engine and a local interface. Pair one Android phone with one Linux user session. Both devices can exchange files while offline from the internet. Keep Bridge running on the phone and leave the Linux user service enabled.

## Install on CachyOS

Use an active Hyprland session. Install the runtime and common adapters. If another JDK is already installed, check that `java -version` reports 17 or newer and that `keytool` is available.

```sh
sudo pacman -S --needed jre21-openjdk python-gobject gtk3 webkit2gtk-4.1 wl-clipboard playerctl libnotify avahi
```

Extract the Linux build and install for your current user.

```sh
tar -xzf Bridge-Hyprland.tar.gz
cd Bridge-Hyprland
bash linux/install.sh
```

Open **Bridge** from your app launcher, or run `~/.local/bin/bridge`. The installer copies the application into `~/.local/share/bridge`, creates a desktop entry and starts `bridge.service` under your systemd user manager. No root service is installed. Existing settings and transfers live separately under `$XDG_STATE_HOME/bridge`, normally `~/.local/state/bridge`.

## Noctalia Shell

The installer detects the Noctalia 5 executable or the Noctalia 4 Quickshell launcher and copies the matching local plugin. If your launcher has a different name, run `bash ~/.local/share/bridge/noctalia/install.sh 5` for the Luau version or replace 5 with 4 for Quickshell. Then enable Bridge in Noctalia’s Plugins settings and add the phone widget to the bar.

The widget uses a single status stream. It shows connectivity, phone battery, transfer progress and the input indicator without opening WebKit. Click to open Bridge, middle-click to ring your phone or right-click to stop active remote input. Pairing codes, clipboard text and file names stay out of the widget.

## Pair the phone

1. Install the signed APK on Android 11 or later and open Bridge. Allow notifications for incoming offers. The persistent notification includes a disconnect action.
2. Join the same trusted Wi-Fi network or connect the laptop to the phone's hotspot. Local access between devices must be allowed. No USB setup or debugging mode is needed.
3. On Linux choose **Pair phone**. Tap **Scan code** in the Android app, grant camera access and scan the laptop's QR code. Invitations expire after three minutes.
4. Confirm the six digits on both screens. Reject the request if the codes differ. Never share a screenshot of a live invitation.
5. Open **Settings → Permissions**. File offers need individual approval. Other permissions are off until you enable them. Text and app alerts need approval on both devices. Playback, live sharing and temporary trackpad access are controlled on the laptop. To change phones, forget the pairing on both devices. Forgetting clears pending transfers and removes trust locally. It does not delete completed downloads.

For an address change, Bridge can use Avahi on Linux with Android network service discovery. Without Avahi, use **Reconnect** on the phone and enter the laptop address displayed in its Bridge settings. Android can delay reconnection while asleep. Opening the app and tapping Reconnect retries immediately.

## Use the two devices

| Goal | Steps |
| --- | --- |
| Screenshot to desktop | Use Android's share sheet, select Bridge, then Send. Accept on Linux and press Copy image. Paste into an application that accepts images. |
| Quick access | Edit Android Quick Settings and add **Bridge Drop**. Unlock and tap the tile to choose a file or folder. |
| File or folder | Choose **Send files** or **Send folder**, or drag local files onto the Linux window and confirm. Folders are packed as ZIP files. Hidden entries are excluded and desktop symlinks are skipped. Accept each offer. The sender can pause, resume or cancel. Nothing is installed or opened automatically. |
| Find downloads | Linux saves to `~/Downloads/Bridge`. Android uses the system Downloads collection under Bridge. The desktop window asks the file manager to select a completed download. **Show received file** repeats this. If the file manager cannot select it, Bridge shows a GTK file chooser. Keep enough room for temporary and final copies. |
| Text or web page | Enable **Text & links** on both ends. Tap **Send clipboard** or **Write text**. The receiving clipboard is replaced. Links are never opened automatically. If an older client or unavailable clipboard prevents direct delivery, use the temporary copy card. That card expires after two minutes or on disconnect. System clipboard history can last longer. |
| Music | Enable **Playback** on Linux. Launch Morphenium or another MPRIS player. Use **Controls** on the phone to seek, change volume or control playback where supported. |
| Alerts | Enable App alerts at both ends. On the phone, grant notification access and use **Choose apps** to select which apps can send alerts. Only package names are forwarded. |
| Trackpad | Install `wlrctl` and optionally `wtype`. Enable **Settings → Permissions → Trackpad & keyboard** on Linux, then open **Controls → Trackpad & keyboard** on Android. Tap, drag to move, scroll with two fingers or send a line of text. **Enable input on connect** optionally starts one five-minute grant per connection while the window is open. Bridge checks the active session and its lock state. The setting cannot install missing utilities or override compositor policy. Close the window or run `bridge disarm` to stop immediately. |
| Wireless microphone | Enable **Live sharing** on Linux. On Android tap **Controls → Phone mic** and grant recording permission. Select BridgeMicrophone in the calling app. Requires `pw-loopback` and `pw-cat`. |
| Camera | With **Live sharing** enabled, tap **Controls → Rear camera** or **Front camera** on the phone. The preview follows the phone’s orientation. To expose it as a webcam, set `BRIDGE_CAMERA` to an existing, writable v4l2loopback device and install FFmpeg. Bridge does not load kernel modules. |
| Screen mirror | Tap **Controls → Screen**, choose the content in Android's consent dialog and keep the Linux window open. Secure Android surfaces may appear black. Tap Stop at either end. |
| Phone logs | Use **Settings → Diagnostics → Request phone logs** on Linux and approve on Android, or choose **Send Bridge logs** on Android. Accept the text file on Linux. It includes the Android API level and up to 48 in-memory Bridge events with timestamps. No system logs, clipboard values, notifications or file names are collected. |
| Ring | Tap Ring phone or Ring laptop. Android uses its ringtone. Linux uses libcanberra and a desktop notification. Device sound settings still apply. |

### Hyprland controls

Add `~/.local/bin` to your PATH if necessary. The CLI talks to the same local service as the window.

```sh
bridge status
bridge send "$HOME/Downloads/app.apk"
wl-paste --no-newline --type text | bridge share
bridge watch
bridge disarm
```

The CLI supports automation from trusted local applications. `watch` emits JSON lines for status changes without exposing clipboard text, files or pairing codes. Use `bridge waybar` as a Waybar custom module with JSON output. For an optional clickable capsule, install Quickshell and run the following from your session.

```sh
qs -p "$HOME/.local/share/bridge/quickshell/shell.qml"
```

For reliable input cut-off, call `~/.local/bin/bridge disarm` **before** starting your locker, for example in the hypridle before-sleep and lock commands. Bridge checks the logind lock hint while input is enabled. Some Wayland lockers do not update it immediately. Keep remote input off when you do not need it.

## Network and troubleshooting

The default listener uses a private IPv4 address on a Wi-Fi or Ethernet interface, preferring Wi-Fi. It listens on TCP 42831. Do not expose this port publicly. QR pairing works without multicast. Optional Avahi discovery uses mDNS on UDP 5353. Guest networks and some hotspots isolate clients.

To select a different interface or inbox, set entries in `~/.config/bridge.env` and restart the service. Paths should be absolute. For optional remote connectivity, connect both devices to your own Tailscale network and set `BRIDGE_INTERFACE=tailscale0` instead of a LAN interface. This switches the listener to the private overlay and disables LAN announcements. Enter the laptop's Tailscale IPv4 address under Reconnect. The VPN handles cross-network routing. No relay account is required for local Wi-Fi.

```ini
BRIDGE_INTERFACE=wlan0
BRIDGE_NAME=CachyOS
# BRIDGE_INBOX=/home/me/Downloads/Bridge
# BRIDGE_CAMERA=/dev/video10
```

```sh
systemctl --user import-environment WAYLAND_DISPLAY XDG_SESSION_ID XDG_CURRENT_DESKTOP HYPRLAND_INSTANCE_SIGNATURE
systemctl --user restart bridge.service
systemctl --user status bridge.service
journalctl --user -u bridge.service -n 50
```

If the session manager starts before Wayland, run the environment import and restart at Hyprland startup. Reopen the Bridge window after restarting its service. To stop and disable the service, run `systemctl --user disable --now bridge.service`. Use the Android notification to disconnect.

## Build from source

Use a Linux host with Bash, JDK 21, curl, zip and Node 22+. The Android build also needs SDK Platform 35 and Build Tools 35.0.0. The scripts download the two pinned dependencies from Maven Central, verify SHA-256 and reuse them from `out/lib`.

```sh
bash scripts/test.sh
bash scripts/smoke-linux.sh
export ANDROID_HOME="$HOME/Android/Sdk"
bash scripts/android.sh
bash scripts/package.sh
```

The outputs are `out/Bridge.apk` and `out/Bridge-Hyprland.tar.gz`. For Linux alone, run `bash linux/install.sh` in the source checkout. The Android build generates a local test keystore in `out/debug.jks`. For updates that retain app data, keep your signing key private and reuse the same key. Set `BRIDGE_KEYSTORE` and `BRIDGE_PASSWORD` for a dedicated single-key signing store. Independent test builds with different keys require uninstalling and pairing again.

## Test checklist

- Run the loopback protocol test and the website tests with `scripts/test.sh`. The Linux smoke test separately requires working Unix domain sockets and an available runtime directory.
- Pair without internet, change IP, deny a file, interrupt a large transfer, then verify it resumes without duplication.
- Let the phone sleep, resume, restart the service and repeat the screenshot handoff. Check microphone delay, camera orientation, notification access, media controls and input disablement on the actual devices.
- Compare idle battery use, peak memory and transfer throughput on the target Wi-Fi. Performance depends on the handset, compositor and connection.

## Bundled components

ZXing Core 3.5.3 provides offline QR encoding and decoding. The UI bundle carries its Apache 2.0 license and notices. The desktop uses JSON-java 20250517, distributed as public domain. Android provides its own JSON implementation. The typography, wallpapers and 3D device meshes come from the Bridge website, with font licenses included in the UI assets.
