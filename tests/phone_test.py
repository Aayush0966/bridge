"""Drive the phone tools against stand-ins for adb, scrcpy, Avahi and Hyprland."""
import json
import os
from pathlib import Path
import signal
import stat
import subprocess
import sys
import tempfile
import unittest

ROOT = Path(__file__).resolve().parent.parent
FAKE = r'''#!%s
import json, os, signal, sys, time
from pathlib import Path
home, tool, a = Path(os.environ['FAKE']), Path(sys.argv[0]).name, sys.argv[1:]
with (home / 'calls').open('a') as f:
    f.write(json.dumps([tool, *a]) + '\n')
world = json.loads((home / 'world').read_text())
def save(**kw):
    world.update(kw)
    (home / 'world').write_text(json.dumps(world))
if tool == 'avahi-browse':
    kind = a[-1]
    drawn = home / 'drawn'
    if 'pairing' in kind and drawn.exists():
        name = drawn.read_text().split('S:')[1].split(';')[0]
        print('=;wlan0;IPv4;' + name + ';' + kind + ';local;p.local;192.168.1.9;40003;')
    if 'pairing' in kind and world['pairing']:
        print('=;wlan0;IPv4;adb-SER1-x;' + kind + ';local;p.local;192.168.1.9;40001;')
        print('=;wlan0;IPv4;adb-OTHER-x;' + kind + ';local;q.local;192.168.1.77;40009;')
    if 'connect' in kind and world['debugging']:
        print('+;wlan0;IPv4;adb-SER1-x;' + kind + ';local')
        print('=;wlan0;IPv4;adb-SER1-x;' + kind + ';local;p.local;192.168.1.9;40002;')
elif tool == 'adb':
    if a[0] == 'devices':
        print('List of devices attached')
        for d in world['devices']: print(d + '\tdevice')
    elif a[0] == 'pair':
        drawn = home / 'drawn'
        secret = drawn.read_text().split('P:')[1].split(';')[0] if drawn.exists() else ''
        ok = a[1:] in (['192.168.1.9:40001', '123456'], ['192.168.1.9:40003', secret])
        print('Successfully paired to 192.168.1.9:40001 [guid=adb-SER1-x]' if ok else 'Failed: Wrong password')
        sys.exit(0 if ok else 1)
    elif a[0] == 'connect':
        save(devices=sorted({*world['devices'], a[1]}))
    elif a[2:5] == ['shell', 'input', 'motionevent']:
        if not world.get('inject'):
            print('java.lang.SecurityException: INJECT_EVENTS', file=sys.stderr)
            sys.exit(255)
    elif a[2:4] == ['shell', 'getprop']:
        mine = a[1].startswith('192.168.1.9') or a[1] == 'USB1'
        print({'ro.serialno': 'SER1' if mine else 'OTHER',
               'ro.product.model': 'Pixel 9' if mine else 'Tablet'}[a[4]])
    elif a[2:5] == ['shell', 'wm', 'size']:
        print('Physical size: 1080x2400')
    elif a[2] == 'shell' and a[3].startswith('ls -t'):
        print('IMG_2.jpg')
        print('notes.txt')
        print('IMG_1.jpg')
    elif a[2] == 'exec-out':
        sys.stdout.buffer.write(b'\x89PNG data')
    elif a[2] == 'install':
        print('Success')
elif tool == 'scrcpy':
    if a == ['--help']:
        print(world['flags'])
    elif '--list-apps' in a:
        print('[server] INFO: List of apps:')
        print(' * Camera                         com.android.camera')
        print(' - WhatsApp                       com.whatsapp')
        print(' - WhatsApp Business              com.whatsapp.w4b')
        print(' - A very long application name here')
        print('                                   com.example.long')
    elif world['broken']:
        print('ERROR: Could not open the device', file=sys.stderr)
        sys.exit(1)
    else:
        title = a[a.index('--window-title') + 1]
        save(clients=[*world['clients'], {'address': '0xabc', 'pid': os.getpid(), 'monitor': 0,
             'initialTitle': title, 'floating': False, 'pinned': False}])
        time.sleep(30)
elif tool == 'hyprctl':
    if a == ['-j', 'clients']: print(json.dumps(world['clients']))
    elif a == ['-j', 'monitors']:
        print(json.dumps([{'id': 0, 'x': 100, 'y': 0, 'width': 2880, 'height': 1800, 'scale': 2,
                           'transform': 0, 'reserved': [0, 40, 0, 0]}]))
    else:
        lua = a[1].startswith('hl.dsp.')
        print('ok' if lua == world['lua'] else 'Invalid dispatcher')
elif tool == 'wl-copy':
    (home / 'clipboard').write_bytes(sys.stdin.buffer.read())
''' % sys.executable


class PhoneTest(unittest.TestCase):
    def setUp(self):
        temp = tempfile.TemporaryDirectory()
        self.addCleanup(temp.cleanup)
        self.home = Path(temp.name)
        tools = self.home / 'bin'
        tools.mkdir()
        for name in ('adb', 'scrcpy', 'avahi-browse', 'hyprctl', 'wl-copy'):
            (tools / name).write_text(FAKE)
            (tools / name).chmod(stat.S_IRWXU)
        self.world(devices=[], pairing=True, debugging=True, clients=[], broken=False, lua=True,
                   flags='--flex-display --keep-active --no-vd-destroy-content --mouse --keyboard --max-fps --video-bit-rate')
        self.env = {**os.environ, 'PATH': f'{tools}:/usr/bin:/bin', 'FAKE': str(self.home),
                    'XDG_STATE_HOME': str(self.home / 'state'), 'HYPRLAND_INSTANCE_SIGNATURE': 'x',
                    'XDG_DATA_HOME': str(self.home / 'data'), 'HOME': str(self.home),
                    'XDG_PICTURES_DIR': str(self.home / 'Pictures')}
        self.online = {'online': True, 'peer': 'Pixel 9', 'from': '192.168.1.9',
                       'remote': {'debug': True}}
        self.addCleanup(self.stop)

    def stop(self):
        for client in json.loads((self.home / 'world').read_text())['clients']:
            try:
                os.kill(client['pid'], signal.SIGKILL)
            except ProcessLookupError:
                pass

    def world(self, **kw):
        path = self.home / 'world'
        state = json.loads(path.read_text()) if path.exists() else {}
        path.write_text(json.dumps({**state, **kw}))

    def phone(self, *args, code=0, state=None):
        """Run the real entry point with a stand-in Bridge service."""
        script = ('import json, sys; sys.path.insert(0, sys.argv[1]); import phone\n'
                  'world = sys.argv[2]\n'
                  'def command(m):\n'
                  '    w = json.load(open(world)); w["asked"] = m\n'
                  '    if m["op"] == "debug": w["debugging"] = True\n'
                  '    json.dump(w, open(world, "w"))\n'
                  'def encode(text):\n'
                  '    open(world.replace("world", "drawn"), "w").write(text)\n'
                  '    return ["000", "010", "000"]\n'
                  'from pathlib import Path\n'
                  'phone.COMMAND = Path("/nonexistent/bridge")\n'
                  'phone.main(sys.argv[4:], lambda: json.loads(sys.argv[3]), command, encode)')
        done = subprocess.run([sys.executable, '-B', '-c', script, str(ROOT / 'linux'),
                               str(self.home / 'world'), json.dumps(state or self.online), *args],
                              env=self.env, capture_output=True, text=True, timeout=40)
        self.assertEqual(done.returncode, code, done.stderr)
        return done.stdout + done.stderr

    def calls(self, tool):
        path = self.home / 'calls'
        lines = path.read_text().splitlines() if path.exists() else []
        return [c[1:] for c in map(json.loads, lines) if c[0] == tool]

    def linked(self):
        self.phone('link', '123456')
        (self.home / 'calls').unlink()

    def test_setup_is_needed_once(self):
        self.assertIn('bridge link', self.phone('mirror', code=3))

    def test_a_phone_that_already_trusts_this_laptop_needs_no_setup(self):
        self.world(devices=['TABLET', 'USB1'])
        self.phone('mirror')
        self.assertEqual(self.calls('scrcpy')[-1][1], 'USB1')
        self.assertFalse([c for c in self.calls('adb') if c[0] == 'pair'])
        self.assertTrue(any('WRITE_SECURE_SETTINGS' in c[-1] for c in self.calls('adb')))

    def test_link_without_wireless_restore_keeps_settings_permission_off(self):
        self.phone('link', '123456', state={**self.online, 'remote': {'debug': False}})
        self.assertFalse(any('WRITE_SECURE_SETTINGS' in c[-1] for c in self.calls('adb')))

    def test_an_unrelated_adb_device_is_never_adopted(self):
        self.world(devices=['TABLET'])
        self.phone('mirror', code=3)

    def test_scanning_the_code_links_the_phone(self):
        self.world(pairing=False)
        out = self.phone('link')
        self.assertIn('Pair device with QR code', out)
        self.assertIn('Linked Pixel 9', out)
        self.phone('mirror')
        self.assertEqual(self.calls('scrcpy')[-1][1], '192.168.1.9:40002')

    def test_the_window_gets_the_code_to_draw(self):
        first = self.phone('link', '--json').splitlines()[0]
        self.assertEqual(json.loads(first), {'rows': ['000', '010', '000']})

    def test_six_digits_pair_only_the_phone_bridge_is_connected_to(self):
        self.assertIn('Linked Pixel 9', self.phone('link', '123456'))
        self.assertIn(['pair', '192.168.1.9:40001', '123456'], self.calls('adb'))

    def test_link_explains_what_went_wrong(self):
        self.assertIn('did not accept', self.phone('link', '999999', code=1))
        self.assertIn('six digits', self.phone('link', '12', code=1))
        offline = {'online': False, 'from': '', 'peer': 'Pixel 9', 'remote': {}}
        self.assertIn('connect it first', self.phone('link', '123456', code=1, state=offline))

    def test_mirror_floats_at_the_phone_shape_and_pins(self):
        self.linked()
        self.phone('mirror', '--pin')
        self.assertEqual(self.calls('scrcpy')[-1],
                         ['--serial', '192.168.1.9:40002', '--window-title', 'Pixel 9', '--max-size=1440',
                          '--mouse=uhid', '--keyboard=uhid', '--max-fps=60',
                          '--video-bit-rate=6M', '--keep-active'])
        sent = ' '.join(c[1] for c in self.calls('hyprctl') if c[0] == 'dispatch')
        # 1440x900 logical, minus the bar, keeps 9:20 and stays centred on the second monitor.
        self.assertIn('x = 341, y = 757', sent)
        self.assertIn('x = 650, y = 92', sent)
        self.assertIn('window.pin({ window = "address:0xabc", action = "on" })', sent)

    def test_absolute_mouse_when_the_phone_allows_injection(self):
        # Xiaomi with "USB debugging (Security Settings)" on: probe passes,
        # so scrcpy gets the smooth absolute SDK mouse instead of UHID.
        self.linked()
        self.world(inject=True)
        self.phone('mirror')
        args = self.calls('scrcpy')[-1]
        self.assertIn('--mouse=sdk', args)
        self.assertIn('--keyboard=sdk', args)

    def test_older_hyprland_uses_classic_dispatchers(self):
        self.linked()
        self.world(lua=False)
        self.phone('mirror')
        self.assertIn(['dispatch', 'resizewindowpixel', 'exact 341 757,address:0xabc'],
                      self.calls('hyprctl'))

    def test_opening_twice_focuses_the_same_window(self):
        self.linked()
        self.phone('mirror')
        self.phone('mirror')
        self.assertEqual(len([c for c in self.calls('scrcpy') if '--window-title' in c]), 1)
        self.assertIn('hl.dsp.focus', self.calls('hyprctl')[-1][1])

    def test_tile_leaves_placement_to_hyprland(self):
        self.linked()
        self.phone('mirror', '--tile')
        self.assertFalse([c for c in self.calls('hyprctl') if c[0] == 'dispatch'])

    def test_wireless_debugging_is_turned_back_on_through_bridge(self):
        self.linked()
        self.world(devices=[], debugging=False)
        self.phone('mirror')
        self.assertEqual(json.loads((self.home / 'world').read_text())['asked'], {'op': 'debug'})

    def test_another_connected_phone_is_never_used(self):
        self.linked()
        self.world(devices=['TABLET'])
        self.phone('mirror')
        self.assertEqual(self.calls('scrcpy')[-1][1], '192.168.1.9:40002')

    def test_app_opens_in_its_own_resizable_window(self):
        self.linked()
        self.phone('app', 'whatsapp')
        args = self.calls('scrcpy')[-1]
        for flag in ('--new-display=460x960/180', '--start-app=com.whatsapp', '--flex-display',
                     '--no-audio', 'WhatsApp · Pixel 9'):
            self.assertIn(flag, args)
        # Closing the window must end the app, not move it back to the phone.
        self.assertNotIn('--no-vd-destroy-content', args)

    def test_older_scrcpy_gets_only_flags_it_knows(self):
        self.linked()
        self.world(flags='--serial')
        self.phone('app', 'camera')
        args = self.calls('scrcpy')[-1]
        self.assertIn('--new-display=1080x2160/420', args)
        self.assertFalse({'--flex-display', '--keep-active'} & set(args))

    def test_app_list_names_and_errors(self):
        self.linked()
        apps = json.loads(self.phone('apps', '--json'))
        self.assertEqual([a['package'] for a in apps], [
            'com.example.long', 'com.whatsapp', 'com.whatsapp.w4b', 'com.android.camera'])
        self.assertIn('Which one?', self.phone('app', 'what', code=1))
        self.assertIn('No phone app', self.phone('app', 'nothing', code=1))

    def test_launcher_entries_are_added_and_removed(self):
        self.linked()
        self.phone('apps', '--menu')
        entry = self.home / 'data/applications/bridge-phone-com.whatsapp.desktop'
        self.assertIn('Name=WhatsApp (Phone)', entry.read_text())
        self.assertIn('app com.whatsapp', entry.read_text())
        self.assertFalse(list(entry.parent.glob('*camera*')), 'system apps stay out of the launcher')
        self.phone('apps', '--no-menu')
        self.assertFalse(entry.exists())

    def test_a_failed_window_reports_why(self):
        self.linked()
        self.world(broken=True)
        self.assertIn('Could not open the device', self.phone('mirror', code=1))

    def test_developer_commands(self):
        self.linked()
        self.assertIn('Opened http://localhost:3000/a?b=1&c=2', self.phone('open', ':3000/a?b=1&c=2'))
        self.assertIn(['-s', '192.168.1.9:40002', 'reverse', 'tcp:3000', 'tcp:3000'], self.calls('adb'))
        self.assertEqual(self.calls('adb')[-1][-1], "'http://localhost:3000/a?b=1&c=2'")
        self.assertIn('Opened https://example.com', self.phone('open', 'example.com'))
        self.assertIn('web address', self.phone('open', 'file:///etc/passwd', code=1))
        out = self.phone('shot')
        self.assertIn('saved to Pictures/Screenshots and copied', out)
        self.assertTrue((self.home / 'clipboard').read_bytes().startswith(b'\x89PNG'))
        shots = list((self.home / 'Pictures' / 'Screenshots').glob('phone-*.png'))
        self.assertEqual(len(shots), 1)
        self.assertTrue(shots[0].read_bytes().startswith(b'\x89PNG'))
        out = self.phone('photo')
        self.assertIn('saved to Pictures/Phone and copied', out)
        self.assertTrue((self.home / 'Pictures' / 'Phone' / 'IMG_2.jpg').exists())
        apk = self.home / 'app.apk'
        apk.write_bytes(b'x')
        self.assertIn('Installed app.apk', self.phone('install', str(apk)))


if __name__ == '__main__':
    unittest.main()
