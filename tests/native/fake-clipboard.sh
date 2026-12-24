#!/usr/bin/env bash
# Stands in for wl-copy and wl-paste, depending on the name it is called by.
set -euo pipefail
cd "$FAKE_CLIPBOARD"
echo "${0##*/} ${1:-}" >>calls
case "${0##*/} $*" in
  "wl-paste --list-types") cat types ;;
  "wl-paste --watch "*) exec tail -n +1 -F events 2>/dev/null ;;
  "wl-paste --no-newline "*) cat text ;;
  "wl-copy --type "*) cat >text; echo 'text/plain;charset=utf-8' >types; echo x >>events ;;
  *) exit 2 ;;
esac
