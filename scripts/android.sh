#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/.."
bash scripts/deps.sh
bash scripts/ui.sh
sdk=${ANDROID_HOME:?Set ANDROID_HOME}
tools=${BUILD_TOOLS:-$sdk/build-tools/35.0.0}
api="$sdk/platforms/android-35/android.jar"
dir=out/android
rm -rf "$dir"
mkdir -p "$dir"/{dex,classes}
"$tools/aapt2" compile --dir android/res -o "$dir/res.zip"
# Updates need a version code at least as high as the installed one. Release tags such as v0.3.1 set it.
version=${BRIDGE_VERSION:-0.2.0}
version=${version#v}
[[ "$version" =~ ^([0-9]+)\.([0-9]{1,2})\.([0-9]{1,2})$ ]] || { echo "Use a version such as 0.3.1" >&2; exit 1; }
code=$((BASH_REMATCH[1] * 10000 + 10#${BASH_REMATCH[2]} * 100 + 10#${BASH_REMATCH[3]}))
"$tools/aapt2" link --version-code "$code" --version-name "$version" --manifest android/AndroidManifest.xml -I "$api" -A out/ui -o "$dir/base.apk" "$dir/res.zip"
javac --release 8 -Xlint:-options -encoding UTF-8 -cp "$api:out/lib/zxing.jar" -d "$dir/classes" core/*.java android/src/*.java
jar cf "$dir/app.jar" -C "$dir/classes" .
"$tools/d8" --release --min-api 30 --lib "$api" --output "$dir/dex" "$dir/app.jar" out/lib/zxing.jar
(cd "$dir/dex" && zip -q -0 ../base.apk classes*.dex)
"$tools/zipalign" -f 4 "$dir/base.apk" "$dir/aligned.apk"
if [[ -z ${BRIDGE_KEYSTORE:-} ]]; then
  BRIDGE_KEYSTORE=out/debug.jks
  export BRIDGE_PASSWORD=android
  [[ -e "$BRIDGE_KEYSTORE" ]] || keytool -genkeypair -keystore "$BRIDGE_KEYSTORE" -storepass android -alias bridge -keyalg RSA -keysize 3072 -validity 10000 -dname "CN=Bridge local debug"
fi
"$tools/apksigner" sign --ks "$BRIDGE_KEYSTORE" --ks-pass env:BRIDGE_PASSWORD --out out/Bridge.apk "$dir/aligned.apk"
"$tools/apksigner" verify --verbose out/Bridge.apk
