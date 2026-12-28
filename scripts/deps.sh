#!/usr/bin/env bash
set -euo pipefail
mkdir -p out/lib
fetch() {
  local target="out/lib/$1.jar"
  if [[ ! -f $target ]]; then
    curl -fLsS --retry 2 "https://repo.maven.apache.org/maven2/$2.jar" -o "$target.tmp"
    echo "$3  $target.tmp" | sha256sum -c - >/dev/null
    mv "$target.tmp" "$target"
  fi
  echo "$3  $target" | sha256sum -c - >/dev/null
}
fetch zxing com/google/zxing/core/3.5.3/core-3.5.3 8d8064c1636fdaef7189dd9055c7d59950a8940a12f2293956446ec3c109fd82
fetch json org/json/json/20250517/json-20250517 3ea61b2a06e31edf1c91134fe9106b0ebb16628be169f3db75bc7a2b06b45796
