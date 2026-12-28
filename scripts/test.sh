#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/.."
bash scripts/linux.sh
scratch=$(mktemp -d)
trap 'rm -rf "$scratch"' EXIT
keytool -genkeypair -alias bridge -keystore "$scratch/test.p12" -storepass test-pass -storetype PKCS12 \
  -dname CN=BridgeTest -keyalg EC -groupname secp256r1 -validity 1 -noprompt
javac --release 17 -cp "out/bridge.jar:out/lib/*" -d "$scratch" android/src/CameraFrames.java tests/native/*.java
mkdir "$scratch"/{tools,clipboard}
for name in wl-copy wl-paste; do install -m 755 tests/native/fake-clipboard.sh "$scratch/tools/$name"; done

clipboard() {
  PATH="$scratch/tools:$PATH" FAKE_CLIPBOARD="$scratch/clipboard" \
    timeout 60 java -cp "$scratch:out/bridge.jar:out/lib/*" bridge.ClipboardTest
}
interface() {
  java -cp "$scratch" bridge.CameraFramesTest
  node --check ui/app.js
  node --check ui/scene.js
  node --test tests/*.test.mjs
}

# These share nothing, so run them side by side and print each log in full.
declare -A jobs
run() { local name=$1; shift; "$@" >"$scratch/$name.log" 2>&1 & jobs[$name]=$!; }
run session timeout 90 java -cp "$scratch:out/bridge.jar:out/lib/*" bridge.SessionTest "$scratch"
run clipboard clipboard
run phone python3 -B tests/phone_test.py
run install bash tests/install_test.sh
run interface interface
failed=0
for name in "${!jobs[@]}"; do
  if wait "${jobs[$name]}"; then result=passed; else result=FAILED; failed=1; fi
  echo "== $name $result"
  cat "$scratch/$name.log"
done
exit "$failed"
