#!/usr/bin/env bash
# Run the installer in an empty home folder, with stand-ins for everything that touches the system.
set -euo pipefail
cd "$(dirname "$0")/.."
tmp=$(mktemp -d)
trap 'rm -rf "$tmp"' EXIT
mkdir -p "$tmp"/{bin,home,build/linux}
cp -r linux/. "$tmp/build/linux/"
cp -r out "$tmp/build/"
for name in sudo systemctl pacman paru; do
  cat >"$tmp/bin/$name" <<'STUB'
#!/usr/bin/env bash
name=$(basename "$0")
echo "$name $*" >>"$CALLS"
case "$name $*" in
  "pacman -T java-runtime>=17") [[ -z ${MISSING:-} ]] || exit 127 ;;
  "pacman -T "*) [[ -z ${MISSING:-} ]] || { printf '%s\n' $MISSING; exit 127; } ;;
  "systemctl is-active -q firewalld") exit 3 ;;
  "sudo ufw "*) exit "${SUDO_FAILS:-0}" ;;
esac
STUB
  chmod +x "$tmp/bin/$name"
done
printf 'ENABLED=yes\n' >"$tmp/ufw.conf"

install() {
  : >"$tmp/calls"
  env -u XDG_STATE_HOME HOME="$tmp/home" CALLS="$tmp/calls" UFW_CONF="$tmp/ufw.conf" \
    PATH="$tmp/bin:$PATH" "$@" bash "$tmp/build/linux/install.sh" >"$tmp/log" 2>&1 || { cat "$tmp/log"; exit 1; }
}
called() { grep -qF -- "$1" "$tmp/calls" || { echo "Missing: $1"; cat "$tmp/calls"; exit 1; }; }
never() { ! grep -qF -- "$1" "$tmp/calls" || { echo "Unexpected: $1"; cat "$tmp/calls"; exit 1; }; }

install MISSING='scrcpy avahi' SUDO_FAILS=1
called 'sudo pacman -S --needed scrcpy avahi jre21-openjdk'
called 'sudo ufw allow proto tcp from 100.64.0.0/10 to any port 42831 comment Bridge'
called 'systemctl --user restart bridge.service'
grep -q 'Not done: sudo ufw' "$tmp/log"
echo 'PASS missing packages are installed, and a refused step does not stop the install'

install
called 'sudo ufw allow proto tcp from 192.168.0.0/16 to any port 42831 comment Bridge'
echo 'PASS the firewall is tried again until it works'

install
never 'sudo '
for file in bridge bridge-daemon phone.py bridge.jar noctalia/v5/phone-panel.luau; do
  test -e "$tmp/home/.local/share/bridge/$file"
done
grep -q 'WantedBy=default.target graphical-session.target' "$tmp/home/.config/systemd/user/bridge.service"
XDG_RUNTIME_DIR="$tmp" "$tmp/home/.local/bin/bridge" mirror --help | grep -q -- --pin
echo 'PASS the installed command finds its phone tools'
echo 'PASS updates do not ask for a password again'
