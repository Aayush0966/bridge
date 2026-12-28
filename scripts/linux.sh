#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/.."
bash scripts/deps.sh
bash scripts/ui.sh
rm -rf out/linux
mkdir -p out/linux
javac -encoding UTF-8 --release 17 -cp 'out/lib/*' -d out/linux core/*.java linux/*.java
jar --create --file out/bridge.jar -C out/linux .
