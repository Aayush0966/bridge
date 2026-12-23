#!/usr/bin/env bash
set -euo pipefail
dest=out/ui
mkdir -p "$dest"/{assets,styles}
cp ui/* "$dest/"
cp website/assets/{borealis.webp,summit.webp,bridge.svg,*.woff,*LICENSE*} "$dest/assets/"
cp website/styles/devices.css "$dest/styles/"
sed 's/^export //' website/js/devices.js > "$dest/devices.js"
