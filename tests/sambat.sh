#!/usr/bin/env bash
# Run the plugin in an isolated Luau VM with in-memory Noctalia services.
set -euo pipefail
cd "$(dirname "$0")/.."
bundle=$(mktemp --suffix=.luau)
trap 'rm -f "$bundle"' EXIT
{
  echo 'local modules = {}; local function require(name) return assert(modules[name], name) end'
  echo 'local os = {date = function() return { year=2026, month=12, day=29, wday=3 } end}'
  for file in sambat-dates names festivals tithi events; do
    echo "modules['./$file.luau'] = (function()"
    cat "linux/noctalia/v5/$file.luau"
    echo; echo 'end)()'
  done
  echo 'do'
  cat linux/noctalia/v5/calendar.luau
  echo 'end'
  cat tests/sambat.luau
  echo 'do'
  cat linux/noctalia/v5/sambat.luau
  echo 'end'
  cat <<'LUAU'
assert(barText == "14 Poush 2083")
barMode = "AD"
update()
assert(barText == "29 December 2026")
script = "nepali"
update()
assert(barText == "२९ डिसेम्बर २०२६")
onClick()
assert(opened == "lowkeybuilds/bridge:calendar")
print("Passed bar widget in both calendars and scripts")
LUAU
} > "$bundle"
"${LUAU:-luau}" "$bundle"
