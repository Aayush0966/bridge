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


def send(name, text):
    file = Path(os.environ['XDG_RUNTIME_DIR'], name)
    file.write_text(text)
    command('send', path=str(file))


inbox, clipboard = Path(os.environ['BRIDGE_INBOX']), Path(os.environ['FAKE_CLIPBOARD'])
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
        wait(lambda s: s['online'])
        print('PASS paired with one approval, on the phone')
        command('grant', cap='auto', value=True)
        command('grant', cap='clip', value=True)
        state = wait(lambda s: s['note'] == 'Received smoke.txt')
        assert state['clip'] and state['remote']['clip'], 'clipboard consent on both devices'
        assert (inbox / 'smoke.txt').read_text() == 'Android to Linux'
        print('PASS Android file saved on Linux without a tap')
        send('reply.txt', 'Linux to Android')
        (clipboard / 'types').write_text('text/plain\n')
        (clipboard / 'text').write_text('copied on Linux')
        with (clipboard / 'events').open('a') as events:
            events.write('x\n')
        # Android has turned automatic saving off by the time its text arrives.
        deadline = time.monotonic() + 60
        while (clipboard / 'text').read_text() != 'copied on Android':
            assert time.monotonic() < deadline, 'Android clipboard'
            time.sleep(0.1)
        print('PASS clipboard both ways')
        send('ask.txt', 'Ask first')
    finally:
        output = process.communicate(timeout=70)[0].decode()
        print(output[-1200:])
    assert 'BRIDGE_DEVICE_PASS' in output
    assert subprocess.check_output(['adb','shell','cat','/sdcard/Download/Bridge/reply.txt']) == b'Linux to Android'
    print('PASS Linux to Android Downloads')
    print('PASS Accept in the notification')

# The emulator already trusts this computer for adb, so Bridge needs no code to link it.
print(subprocess.check_output(['linux/bridge', 'link'], text=True).strip())
granted = subprocess.check_output(['adb', 'shell', 'dumpsys', 'package', 'dev.lowkeybuilds.bridge'], text=True)
assert 'android.permission.WRITE_SECURE_SETTINGS: granted=true' in granted
shot = Path(os.environ['XDG_RUNTIME_DIR'], 'shot.png')
subprocess.check_call(['linux/bridge', 'shot', str(shot)])
assert shot.read_bytes().startswith(b'\x89PNG')
print('PASS phone linked and screenshot taken with real adb')
