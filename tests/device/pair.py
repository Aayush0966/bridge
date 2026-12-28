"""Run on a disposable CI runner with an isolated daemon, inbox and emulator."""
import json
import os
from pathlib import Path
import socket
import subprocess
import time

def command(op, **kw):
    conn.sendall((json.dumps({'op': op, **kw}) + '\n').encode())


def wait(condition):
    deadline = time.monotonic() + 90
    while time.monotonic() < deadline:
        state = json.loads(stream.readline())
        if condition(state):
            return state
    raise TimeoutError('Waiting for the peer')


with socket.socket(socket.AF_UNIX) as conn:
    conn.settimeout(70)
    conn.connect(os.environ['XDG_RUNTIME_DIR']+'/bridge.sock')
    stream = conn.makefile()
    command('watch')
    wait(lambda s: s.get('address') and not s.get('qr'))
    command('invite')
    qr = wait(lambda s: s.get('qr'))['qr'].split(',')[1]
    process = subprocess.Popen(['adb', 'shell', 'am', 'instrument', '-w', '-e', 'invitation', qr,
                                'dev.lowkeybuilds.bridge.tests/bridge.DeviceProbe'], stdout=subprocess.PIPE)
    try:
        code = wait(lambda s: s['code'])['code']
        command('confirm', code=code)
        offer = wait(lambda s: 'in' in s['drops'])['drops']['in']
        assert offer['name'] == 'smoke.txt'
        command('accept', id=offer['id'])
        wait(lambda s: s['note'] == 'Received smoke.txt')
        assert Path(os.environ['BRIDGE_INBOX'], 'smoke.txt').read_text() == 'Android to Linux'
        print('PASS real Android app to Linux')
        reply = Path(os.environ['XDG_RUNTIME_DIR'], 'reply.txt')
        reply.write_text('Linux to Android')
        command('send', path=str(reply))
        wait(lambda s: s['note'] == 'Sent reply.txt')
    finally:
        output = process.communicate(timeout=70)[0].decode()
        print(output[-1200:])
    assert 'BRIDGE_DEVICE_PASS' in output
    assert subprocess.check_output(['adb','shell','cat','/sdcard/Download/Bridge/reply.txt']) == b'Linux to Android'
    print('PASS Linux to Android Downloads')
