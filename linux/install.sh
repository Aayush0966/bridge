#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/.."

# The only steps that need your password: missing packages, and letting your phone in. CachyOS
# blocks incoming connections by default. The opening covers private networks only.
missing=()
if command -v pacman >/dev/null; then
  mapfile -t missing < <(pacman -T python-gobject gtk3 webkit2gtk-4.1 wl-clipboard playerctl \
    libnotify avahi android-tools scrcpy wtype 2>/dev/null || true)
  pacman -T 'java-runtime>=17' >/dev/null 2>&1 || missing+=(jre21-openjdk)
fi
steps=()
if ((${#missing[@]})); then steps+=("pacman -S --needed ${missing[*]}"); fi
if command -v avahi-daemon >/dev/null || [[ " ${missing[*]} " == *' avahi '* ]]; then
  systemctl is-active -q avahi-daemon || steps+=('systemctl enable --now avahi-daemon')
fi
opened="${XDG_STATE_HOME:-$HOME/.local/state}/bridge/firewall"
if [[ ! -e "$opened" ]]; then
  if grep -qs '^ENABLED=yes' "${UFW_CONF:-/etc/ufw/ufw.conf}"; then
    for net in 10.0.0.0/8 172.16.0.0/12 192.168.0.0/16 100.64.0.0/10; do
      steps+=("ufw allow proto tcp from $net to any port 42831 comment Bridge")
    done
  elif systemctl is-active -q firewalld; then
    for net in 10.0.0.0/8 172.16.0.0/12 192.168.0.0/16 100.64.0.0/10; do
      steps+=("bridge-private-rule $net")
    done
    steps+=('firewall-cmd --reload')
  fi
fi
if ((${#steps[@]})); then
  echo 'Bridge needs your password once for:'
  printf '  sudo %s\n' "${steps[@]}"
  ready=1
  for step in "${steps[@]}"; do
    # shellcheck disable=SC2086 # Each step is a fixed list of plain words.
    if [[ $step == bridge-private-rule* ]]; then
      net=${step#* }
      sudo firewall-cmd --permanent --add-rich-rule="rule family=ipv4 source address=$net port port=42831 protocol=tcp accept" || ready=0
    else
      sudo $step || { ready=0; echo "Not done: sudo $step" >&2; }
    fi
  done
  if ((ready)); then mkdir -p -m 700 "$(dirname "$opened")"; touch "$opened"; fi
fi
if ! command -v wlrctl >/dev/null; then
  # Only in the AUR, so paru shows its build script before anything runs.
  if command -v paru >/dev/null; then paru -S --needed wlrctl || true; fi
  command -v wlrctl >/dev/null || echo 'To use the phone as a trackpad, install wlrctl from the AUR.'
fi

if [[ -d core ]]; then bash scripts/linux.sh; fi
base="$HOME/.local/share/bridge"
mkdir -p "$base" "$HOME/.local/bin" "$HOME/.config/systemd/user" "$HOME/.local/share/applications" "$HOME/.local/share/icons/hicolor/scalable/apps"
cp -r out/bridge.jar out/lib out/ui linux/quickshell linux/noctalia linux/bridge{,-daemon} linux/phone.py "$base/"
chmod 755 "$base/bridge" "$base/bridge-daemon"
ln -sfn "$base/bridge" "$HOME/.local/bin/bridge"
cp out/ui/assets/bridge.svg "$HOME/.local/share/icons/hicolor/scalable/apps/"
cat >"$HOME/.config/systemd/user/bridge.service" <<'UNIT'
[Unit]
Description=Bridge wireless device service
After=network.target graphical-session.target
PartOf=graphical-session.target

[Service]
ExecStart=%h/.local/share/bridge/bridge-daemon
Restart=on-failure
RestartSec=5
UMask=0077
NoNewPrivileges=yes
EnvironmentFile=-%h/.config/bridge.env

[Install]
WantedBy=default.target graphical-session.target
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
systemctl --user reenable -q bridge.service
systemctl --user restart bridge.service
echo 'Open Bridge from your app launcher.'
if command -v noctalia >/dev/null; then
  bash "$base/noctalia/install.sh" 5
elif command -v noctalia-shell >/dev/null; then
  bash "$base/noctalia/install.sh" 4
fi
