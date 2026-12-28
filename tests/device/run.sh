#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/../.."
tools=${BUILD_TOOLS:-$ANDROID_HOME/build-tools/35.0.0}
api="$ANDROID_HOME/platforms/android-35/android.jar"
dir=out/probe
rm -rf "$dir"
mkdir -p "$dir"/{dex,classes}
"$tools/aapt2" link --manifest tests/device/AndroidManifest.xml -I "$api" -o "$dir/base.apk"
javac --release 8 -Xlint:-options -encoding UTF-8 -cp "$api:out/lib/zxing.jar:out/android/app.jar" -d "$dir/classes" tests/device/DeviceProbe.java
jar cf "$dir/code.jar" -C "$dir/classes" .
"$tools/d8" --min-api 30 --lib "$api" --classpath out/android/app.jar --classpath out/lib/zxing.jar --output "$dir/dex" "$dir/code.jar"
(cd "$dir/dex" && zip -q -0 ../base.apk classes*.dex)
"$tools/zipalign" -f 4 "$dir/base.apk" "$dir/aligned.apk"
"$tools/apksigner" sign --ks out/debug.jks --ks-pass pass:android --out "$dir/test.apk" "$dir/aligned.apk"
"$tools/apksigner" verify "$dir/test.apk"
if [[ ${1:-} == --compile-only ]]; then exit 0; fi
[[ ${CI:-} == true && $(adb shell getprop ro.kernel.qemu | tr -d '\r') == 1 ]]
# Android restricts clipboard reads to the focused app. Keep this disposable emulator awake.
adb shell settings put system screen_off_timeout 300000
adb shell input keyevent KEYCODE_WAKEUP
adb shell wm dismiss-keyguard
adb install --no-incremental -g out/Bridge.apk
adb install --no-incremental -t "$dir/test.apk"
# Bridge asks for this once after pairing. The dialog would cover the page under test.
adb shell dumpsys deviceidle whitelist +dev.lowkeybuilds.bridge
export FAKE_CLIPBOARD="$PWD/out/clipboard"
rm -rf "$FAKE_CLIPBOARD"
mkdir -p "$FAKE_CLIPBOARD/bin"
touch "$FAKE_CLIPBOARD"/{types,text,events}
for name in wl-copy wl-paste; do install -m 755 tests/native/fake-clipboard.sh "$FAKE_CLIPBOARD/bin/$name"; done
export PATH="$FAKE_CLIPBOARD/bin:$PATH"
if ! BRIDGE_EMULATOR=1 bash scripts/smoke-linux.sh; then
  cat "$FAKE_CLIPBOARD/calls" || true
  adb shell dumpsys window | grep -E 'mCurrentFocus|mFocusedApp' || true
  timeout 8 adb logcat -d -s AndroidRuntime:E System.err:W chromium:E | tail -80
  exit 1
fi
