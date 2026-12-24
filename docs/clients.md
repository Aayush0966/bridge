# Bridge for Android and Hyprland

The two clients share a small protocol engine and a local interface. Pair one Android phone with one Linux user session. Both devices can exchange files while offline from the internet. Keep Bridge running on the phone and leave the Linux user service enabled.

## Set up once

1. On the laptop, extract the build and run the installer. It asks for your password once, to install missing packages and to let your phone through the CachyOS firewall. The opening covers TCP 42831 from private networks only.

   ```sh
   tar -xzf Bridge-Hyprland.tar.gz
   bash Bridge-Hyprland/linux/install.sh
   ```

2. Install `Bridge.apk` on Android 11 or later and join the same Wi-Fi, or connect the laptop to the phone's hotspot.
3. Open **Bridge** on both. The laptop shows a code. Tap **Scan code** on the phone, check that both show the same six digits, and approve with your fingerprint.

Use **Settings → Permissions** to opt into automatic downloads, background clipboard sharing, automatic input or wireless debugging restoration. Android asks once for notifications and for permission to stay connected in the background. Bridge then reconnects by itself, including after a restart of either device.

To turn a feature off, open **Settings → Permissions** on the device it affects. To change phones, use **Forget device** on both.

## Noctalia Shell

The installer detects the Noctalia 5 executable or the Noctalia 4 Quickshell launcher and copies the matching local plugin. If your launcher has a different name, run `bash ~/.local/share/bridge/noctalia/install.sh 5` for the Luau version or replace 5 with 4 for Quickshell. Then enable Bridge in Noctalia’s Plugins settings and add the phone widget to the bar.

The widget uses a single status stream. It shows connectivity, phone battery, transfer progress and the input indicator without opening WebKit. Click to open Bridge, middle-click to ring your phone or right-click to stop active remote input. Pairing codes, clipboard text and file names stay out of the widget.

### Show the phone on the laptop

Choose **Phone screen** or **Phone apps** in the laptop window. The first time only, Android wants its own approval for this. No app can give it on your behalf.

1. Tap the Bridge notification on the phone. It opens the right settings page. If Developer options are still off, it opens the page with **Build number** first. Tap that seven times, then tap the notification again.
2. Turn on **Wireless debugging**, tap **Pair device with QR code** and scan the code on the laptop. If Android asks about this network, choose **Always allow**.

The phone opens as soon as that is done, and later with one click. If the phone is already trusted for `adb` on this laptop, for example over USB, even this step is skipped.

## Use the two devices

| Goal | Steps |
| --- | --- |
| Phone screen | **Phone screen** shows and controls the whole phone in a normal window. Move it, resize it or keep it on another workspace. Banking apps, passwords and some lock screens stay black. |
| Phone apps | **Phone apps** opens one app in its own window while the phone stays free. Your apps also appear in the laptop's app launcher. Closing the window returns the app to the phone. |
| Copy and paste | Enable **Shared clipboard** on both devices to send new laptop copies to the phone. Android does not let apps read the clipboard in the background, so to send the other way add the **Send clipboard** Quick Settings tile, or select text and choose **Send to laptop**. |
| Screenshot to desktop | Share it to Bridge. Accept the file. With Shared clipboard enabled it is also ready to paste. |
| Files and folders | Share to Bridge on the phone, add the **Bridge Drop** tile, or drag files onto the laptop window. Folders travel as ZIP files. Hidden entries are excluded and desktop symlinks are skipped. Interrupted transfers resume. |
| Find downloads | Linux saves to `~/Downloads/Bridge`. Android uses the system Downloads collection under Bridge. The desktop window asks the file manager to select a completed download. **Show received file** repeats this. If the file manager cannot select it, Bridge shows a GTK file chooser. Keep enough room for temporary and final copies. |
| Text or web page | Enable **Text & links** on both ends. Tap **Send clipboard** or **Write text**. The receiving clipboard is replaced. Links are never opened automatically. If an older client or unavailable clipboard prevents direct delivery, use the temporary copy card. That card expires after two minutes or on disconnect. System clipboard history can last longer. |
| Music | Use **Controls** on the phone to play, pause, seek and change volume in any MPRIS player. |
| Trackpad | Open **Controls → Trackpad & keyboard** on the phone and use your fingerprint. It ends five minutes after the last touch, on lock or with `bridge disarm`. The optional **Enable input on connect** setting requires Trackpad & keyboard and an open laptop window. Closing the window ends input. |
| Microphone, camera, screen | Choose **Phone mic**, **Rear camera**, **Front camera** or **Screen** in Controls. The microphone needs PipeWire with pw-cat and pw-loopback. Select BridgeMicrophone in the calling app. For a webcam, set `BRIDGE_CAMERA` to a writable v4l2loopback device and install FFmpeg. |
| App alerts | Open Settings on the phone, choose **Show app alerts on your laptop** and pick the apps. Only app names are sent. |
| Phone logs | Use **Settings → Diagnostics → Request phone logs** on Linux and approve on Android, or choose **Send Bridge logs** on Android. Accept the text file on Linux. It includes the Android API level and up to 48 in-memory Bridge events with timestamps. No system logs, clipboard values, notifications or file names are collected. |
| Ring | Tap Ring phone or Ring laptop. |

### For developers

```sh
bridge mirror                  # the phone in a window. --pin keeps it above other windows
bridge app whatsapp            # one app in its own window
bridge shot                    # phone screenshot to the clipboard, or to a file
bridge install app-debug.apk   # install a build
bridge open :3000              # open this laptop's dev server on the phone
bridge logs com.example.app    # follow one app's log
bridge shell                   # a shell on the phone
bridge run ./gradlew build     # tell the phone when a command finishes or fails
bridge send "$HOME/Downloads/app.apk"
wl-paste --no-newline --type text | bridge share
```

For a shortcut, add one line to your Hyprland configuration. Use the first form with `hyprland.lua` and the second with `hyprland.conf`.

```
hl.bind("SUPER + P", hl.dsp.exec_cmd("~/.local/bin/bridge mirror"))
bind = SUPER, P, exec, ~/.local/bin/bridge mirror
```

The CLI supports automation from trusted local applications. `bridge watch` emits JSON lines for status changes without exposing clipboard text, files or pairing codes. Use `bridge waybar` as a Waybar custom module with JSON output. For an optional clickable capsule, install Quickshell and run the following from your session.

```sh
qs -p "$HOME/.local/share/bridge/quickshell/shell.qml"
```

For reliable input cut-off, call `~/.local/bin/bridge disarm` **before** starting your locker, for example in the hypridle before-sleep and lock commands. Bridge checks the logind lock hint while input is enabled. Some Wayland lockers do not update it immediately.

## What pairing allows

Approving a laptop trusts it with this phone, and the phone with it. Pair only your own devices.

- Only the paired phone can connect. Its key never leaves the Android Keystore, and the laptop's certificate is pinned.
- The laptop accepts the phone that scans its code, once, within three minutes. It names the phone when pairing finishes. If that is not yours, choose **Forget device**.
- Copied entries that a password manager marks as private never leave the laptop.
- Received files are saved. They are never opened or installed on their own.
- Linking the phone screen lets this laptop user control the phone through `adb`, as any developer computer can. Optional **Restore wireless debugging** in Android settings lets the laptop grant Bridge WRITE_SECURE_SETTINGS during linking. Leave this off for manual debugging. Disabling it stops Bridge requests but does not revoke existing Android permissions or ADB trust. To undo it, use **Revoke USB debugging authorizations** in Developer options.

## Network and troubleshooting

The default listener uses a private IPv4 address on a Wi-Fi or Ethernet interface, preferring Wi-Fi. It listens on TCP 42831. Do not expose this port publicly. If the phone cannot reach the laptop, run the installer again, or allow that port in your firewall. QR pairing works without multicast. Optional Avahi discovery uses mDNS on UDP 5353. Guest networks and some hotspots isolate clients.

To select a different interface or inbox, set entries in `~/.config/bridge.env` and restart the service. Paths should be absolute. For optional remote connectivity, connect both devices to your own Tailscale network and set `BRIDGE_INTERFACE=tailscale0` instead of a LAN interface. This switches the listener to the private overlay and disables LAN announcements. Enter the laptop's Tailscale IPv4 address under Reconnect. The VPN handles cross-network routing. No relay account is required for local Wi-Fi.

```ini
BRIDGE_INTERFACE=wlan0
BRIDGE_NAME=CachyOS
# BRIDGE_INBOX=/home/me/Downloads/Bridge
# BRIDGE_CAMERA=/dev/video10
```

```sh
systemctl --user restart bridge.service
systemctl --user status bridge.service
journalctl --user -u bridge.service -n 50
```

Reopen the Bridge window after restarting its service. To stop and disable the service, run `systemctl --user disable --now bridge.service`. Use the Android notification to disconnect.

## Build from source

Use a Linux host with Bash, JDK 21, curl, zip and Node 22+. The Android build also needs SDK Platform 35 and Build Tools 35.0.0. The scripts download the two pinned dependencies from Maven Central, verify SHA-256 and reuse them from `out/lib`.

```sh
bash scripts/test.sh
bash scripts/smoke-linux.sh
export ANDROID_HOME="$HOME/Android/Sdk"
bash scripts/android.sh
bash scripts/package.sh
```

The outputs are `out/Bridge.apk` and `out/Bridge-Hyprland.tar.gz`. For Linux alone, run `bash linux/install.sh` in the source checkout. The Android build generates a local test keystore in `out/debug.jks`. Test builds signed with different keys cannot replace each other, so they need uninstalling and pairing again.

### Publish updates that install over the old version

Create one signing key and keep it. Anyone who has it can publish an update to your phone, and without it you cannot.

```sh
keytool -genkeypair -keystore ~/bridge-signing.p12 -storetype PKCS12 -alias bridge -keyalg RSA -keysize 3072 -validity 10000 -dname CN=Bridge
```

Add two repository secrets under **Settings → Secrets and variables → Actions**. `BRIDGE_PASSWORD` is the password you chose. `BRIDGE_KEYSTORE` is the output of this command.

```sh
base64 -w0 ~/bridge-signing.p12
```

Then push a tag such as `v0.2.0`. GitHub tests both clients, signs the APK and publishes a release.

## Test checklist

- Run the loopback protocol test and the website tests with `scripts/test.sh`. The Linux smoke test separately requires working Unix domain sockets and an available runtime directory.
- Pair without internet, change IP, interrupt a large transfer, then verify it resumes without duplication.
- Restart the phone and the laptop. Check that they reconnect, that the clipboard works, and that **Phone screen** opens without setup.
- Let the phone sleep, resume, restart the service and repeat the screenshot handoff. Check microphone delay, camera orientation, notification access, media controls and input disablement on the actual devices.
- Compare idle battery use, peak memory and transfer throughput on the target Wi-Fi. Performance depends on the handset, compositor and connection.

## Bundled components

ZXing Core 3.5.3 provides offline QR encoding and decoding. The UI bundle carries its Apache 2.0 license and notices. The desktop uses JSON-java 20250517, distributed as public domain. Android provides its own JSON implementation. The typography, wallpapers and 3D device meshes come from the Bridge website, with font licenses included in the UI assets.
