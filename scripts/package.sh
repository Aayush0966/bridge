#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/.."
base=out/Bridge-Hyprland
mkdir -p "$base"/{linux,out,docs}
cp linux/{bridge,bridge-daemon,phone.py,install.sh} "$base/linux/"
cp -r linux/quickshell linux/noctalia "$base/linux/"
cp -r out/{bridge.jar,ui,lib} "$base/out/"
cp LICENSE README.md "$base/"
cp docs/clients.md "$base/docs/"
tar -C out -czf out/Bridge-Hyprland.tar.gz Bridge-Hyprland
