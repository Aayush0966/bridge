#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/.."
bash scripts/linux.sh
scratch=$(mktemp -d)
trap 'rm -rf "$scratch"' EXIT
keytool -genkeypair -alias bridge -keystore "$scratch/test.p12" -storepass test-pass -storetype PKCS12 \
  -dname CN=BridgeTest -keyalg EC -groupname secp256r1 -validity 1 -noprompt
javac --release 17 -cp "out/bridge.jar:out/lib/*" -d "$scratch" android/src/CameraFrames.java tests/native/*.java
java -cp "$scratch" bridge.CameraFramesTest
timeout 60 java -cp "$scratch:out/bridge.jar:out/lib/*" bridge.SessionTest "$scratch"
node --check ui/app.js
node --check ui/scene.js
node --test tests/*.test.mjs
