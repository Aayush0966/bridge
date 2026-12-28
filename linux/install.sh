#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/.."
if [[ -d core ]]; then bash scripts/linux.sh; fi
base="$HOME/.local/share/bridge"
mkdir -p "$base" "$HOME/.local/bin" "$HOME/.config/systemd/user" "$HOME/.local/share/applications" "$HOME/.local/share/icons/hicolor/scalable/apps"
cp -r out/bridge.jar out/lib out/ui linux/quickshell linux/noctalia linux/bridge{,-daemon} "$base/"
chmod 755 "$base/bridge" "$base/bridge-daemon"
ln -sfn "$base/bridge" "$HOME/.local/bin/bridge"
cp out/ui/assets/bridge.svg "$HOME/.local/share/icons/hicolor/scalable/apps/"
cat >"$HOME/.config/systemd/user/bridge.service" <<'UNIT'
[Unit]
Description=Bridge wireless device service
After=network.target
PartOf=graphical-session.target

[Service]
ExecStart=%h/.local/share/bridge/bridge-daemon
Restart=on-failure
RestartSec=5
UMask=0077
NoNewPrivileges=yes
EnvironmentFile=-%h/.config/bridge.env

[Install]
WantedBy=default.target
UNIT
cat >"$HOME/.local/share/applications/dev.lowkeybuilds.Bridge.desktop" <<ENTRY
[Desktop Entry]
Name=Bridge
Type=Application
Exec="$base/bridge"
Icon=bridge
Categories=Utility;Network;
Terminal=false
ENTRY
systemctl --user import-environment WAYLAND_DISPLAY XDG_CURRENT_DESKTOP XDG_SESSION_ID HYPRLAND_INSTANCE_SIGNATURE
systemctl --user daemon-reload
systemctl --user enable bridge.service
systemctl --user restart bridge.service
echo 'Open Bridge from your app launcher.'
if command -v noctalia >/dev/null; then
  bash "$base/noctalia/install.sh" 5
elif command -v noctalia-shell >/dev/null; then
  bash "$base/noctalia/install.sh" 4
fi
