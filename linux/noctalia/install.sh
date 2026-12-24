#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")"
case "${1:-5}" in
  5) dest="${XDG_DATA_HOME:-$HOME/.local/share}/noctalia/plugins/bridge" ;;
  4) dest="${XDG_CONFIG_HOME:-$HOME/.config}/noctalia/plugins/bridge" ;;
  *) echo 'Choose Noctalia 4 or 5' >&2; exit 2 ;;
esac
mkdir -p "$dest"
cp -r "v${1:-5}/." "$dest/"
echo 'Enable Bridge in Noctalia Plugins and add its widget in Bar settings.'
