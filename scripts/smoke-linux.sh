#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/.."
tmp=$(mktemp -d)
export XDG_RUNTIME_DIR="$tmp" XDG_STATE_HOME="$tmp" BRIDGE_INBOX="$tmp/Downloads"
cp linux/bridge-daemon out/
out/bridge-daemon &
pid=$!
trap 'kill "$pid" 2>/dev/null || true; rm -rf "$tmp"' EXIT
for i in {1..100}; do [[ -S "$tmp/bridge.sock" ]] && break; sleep 0.1; done
linux/bridge status
python3 - <<'PY'
import json, os, socket
with socket.socket(socket.AF_UNIX) as sock:
    sock.settimeout(6)
    sock.connect(os.environ['XDG_RUNTIME_DIR']+'/bridge.sock')
    stream=sock.makefile()
    sock.sendall(b'{"op":"watch"}\n')
    status=json.loads(stream.readline())
    assert not status["paired"]
    if status['address']:
        sock.sendall(b'{"op":"invite"}\n')
        for i in range(5):
            s=json.loads(stream.readline())
            if s.get("qr","").startswith("data:image/png;base64,"):
                break
        else:
            raise AssertionError("No QR")
        sock.sendall(b'{"op":"abort"}\n')
        print("PASS desktop pairing QR")
    print("PASS desktop IPC")
with socket.socket(socket.AF_UNIX) as sock:
    sock.settimeout(6)
    sock.connect(os.environ['XDG_RUNTIME_DIR']+'/bridge.sock')
    sock.sendall(b'{"op":"indicator"}\n')
    summary=json.loads(sock.makefile().readline())
    assert set(summary) == {"battery", "online", "input", "drops"}
    assert set(summary["drops"]) == {"received", "sent", "accepted"}
    print("PASS minimal indicator feed")
PY
if [[ ${BRIDGE_TEST_WINDOW:-0} == 1 ]]; then
  timeout 45 /usr/bin/python3 tests/native/window.py
fi
if [[ ${BRIDGE_EMULATOR:-0} == 1 ]]; then
  python3 -u tests/device/pair.py
fi
