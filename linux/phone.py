"""Show and control the paired phone in ordinary laptop windows, using adb and scrcpy.

Android's wireless debugging does the work, so this needs one extra pairing with `bridge link`.
Bridge itself only helps the laptop find the phone and turn wireless debugging back on.
"""
import argparse
import json
import os
from pathlib import Path
import re
import secrets
import shlex
import shutil
import subprocess
import sys
import time
from urllib.parse import urlsplit

PACKAGE = 'dev.lowkeybuilds.bridge'
STATE = Path(os.environ.get('XDG_STATE_HOME') or Path.home() / '.local/state') / 'bridge'
MENU = Path(os.environ.get('XDG_DATA_HOME') or Path.home() / '.local/share') / 'applications'
COMMAND = Path(__file__).resolve().parent / 'bridge'
SETUP = 3  # Exit status that tells the Bridge window to show the one-time setup.
PAIRING, CONNECT = '_adb-tls-pairing._tcp', '_adb-tls-connect._tcp'


class PhoneError(Exception):
    def __init__(self, message, setup=False):
        super().__init__(message)
        self.setup = setup


def run(*command, timeout=15, data=False):
    """Output and exit status. A missing or stuck program counts as a failure."""
    try:
        done = subprocess.run(command, stdin=subprocess.DEVNULL, stdout=subprocess.PIPE,
                              stderr=subprocess.STDOUT if not data else subprocess.DEVNULL,
                              timeout=timeout)
    except (OSError, subprocess.TimeoutExpired):
        return (b'' if data else ''), 1
    return (done.stdout if data else done.stdout.decode(errors='replace')), done.returncode


def need(*tools):
    packages = {'adb': 'android-tools', 'wl-copy': 'wl-clipboard'}
    missing = [packages.get(t, t) for t in tools if not shutil.which(t)]
    if missing:
        raise PhoneError('Install first: sudo pacman -S --needed ' + ' '.join(missing))


def discover(kind):
    """Phones announce wireless debugging over mDNS with a new port each time."""
    found = set()
    out, _ = run('avahi-browse', '-rptk', kind, timeout=6)
    for line in out.splitlines():
        f = line.split(';')
        if len(f) > 8 and f[0] == '=' and f[2] == 'IPv4' and f[8].isdigit():
            found.add((f[3], f[7], f[8]))
    out, _ = run('adb', 'mdns', 'services', timeout=6)
    for line in out.splitlines():
        f = line.split()
        if len(f) == 3 and f[1].rstrip('.') == kind and f[2].count(':') == 1:
            found.add((f[0], *f[2].split(':')))
    return sorted(found)


class Hyprland:
    """Place windows by address. Without Hyprland every call does nothing."""

    def __init__(self):
        self.on = bool(os.environ.get('HYPRLAND_INSTANCE_SIGNATURE') and shutil.which('hyprctl'))

    def read(self, what):
        try:
            return json.loads(run('hyprctl', '-j', what)[0]) if self.on else []
        except ValueError:
            return []

    def window(self, **match):
        for client in self.read('clients'):
            if all(client.get(k) == v for k, v in match.items()):
                return client
        return None

    @staticmethod
    def dispatch(lua, *classic):
        # Lua configs only take the first form. hyprland.conf and older releases only the second.
        if run('hyprctl', 'dispatch', lua)[0].strip() != 'ok':
            run('hyprctl', 'dispatch', *classic)

    def pin(self, client):
        address = 'address:' + client['address']
        if not client.get('floating'):
            self.dispatch(f'hl.dsp.window.float({{ window = "{address}", action = "on" }})',
                          'setfloating', address)
        if not client.get('pinned'):
            self.dispatch(f'hl.dsp.window.pin({{ window = "{address}", action = "on" }})',
                          'pin', address)

    def focus(self, client):
        address = 'address:' + client['address']
        self.dispatch(f'hl.dsp.focus({{ window = "{address}" }})', 'focuswindow', address)

    def float(self, client, size):
        """Float at the phone's own shape, centred on the monitor it opened on."""
        address = 'address:' + client['address']
        self.dispatch(f'hl.dsp.window.float({{ window = "{address}", action = "on" }})',
                      'setfloating', address)
        screen = next((m for m in self.read('monitors') if m['id'] == client['monitor']), None)
        if not screen:
            return
        full = (screen['width'], screen['height'])
        if screen.get('transform', 0) % 2:
            full = full[::-1]
        left, top, right, bottom = screen.get('reserved', (0, 0, 0, 0))
        width = full[0] / screen['scale'] - left - right
        height = full[1] / screen['scale'] - top - bottom
        fit = min(width * .9 / size[0], height * .88 / size[1])
        w, h = round(size[0] * fit), round(size[1] * fit)
        x = round(screen['x'] + left + (width - w) / 2)
        y = round(screen['y'] + top + (height - h) / 2)
        self.dispatch(f'hl.dsp.window.resize({{ window = "{address}", x = {w}, y = {h} }})',
                      'resizewindowpixel', f'exact {w} {h},{address}')
        self.dispatch(f'hl.dsp.window.move({{ window = "{address}", x = {x}, y = {y} }})',
                      'movewindowpixel', f'exact {x} {y},{address}')


class Phone:
    def __init__(self, status, command):
        """`status` reads the Bridge service. `command` sends it one operation."""
        self.status, self.command = status, command
        self.hyprland = Hyprland()
        self.target = ''
        self.saved = {}
        try:
            self.saved = json.loads((STATE / 'phone.json').read_text())
        except (OSError, ValueError):
            pass

    # Connection

    def adb(self, *args, **options):
        return run('adb', '-s', self.target, *args, **options)

    def prop(self, name, target=None):
        return run('adb', '-s', target or self.target, 'shell', 'getprop', name)[0].strip()

    @staticmethod
    def devices():
        out, _ = run('adb', 'devices')
        return [f[0] for f in (line.split('\t') for line in out.splitlines())
                if len(f) == 2 and f[1] == 'device']

    def find(self):
        """The linked phone, by hardware serial. Addresses and names never identify it."""
        for target in self.devices():
            if self.prop('ro.serialno', target) == self.saved['serial']:
                self.target = target
                return True
        return False

    def connect(self):
        need('adb')
        if not self.saved and not self.adopt():
            raise PhoneError('Set up the phone once with: bridge link', setup=True)
        if self.find():
            return
        hint = 'Turn on Wireless debugging on the phone. It must be on the same Wi-Fi.'
        deadline = time.monotonic() + 15
        asked = False
        while time.monotonic() < deadline:
            for name, host, port in discover(CONNECT):
                if self.saved['serial'] in name:
                    run('adb', 'connect', f'{host}:{port}')
            if self.find():
                return
            if not asked:
                asked = True
                state = self.status()
                if state['online'] and state['remote'].get('debug'):
                    self.command({'op': 'debug'})
                    hint = 'Check the phone. Android may ask to allow debugging on this Wi-Fi.'
                elif state['online']:
                    hint += ' Bridge can do this when Phone control is on in its phone settings.'
            time.sleep(.5)
        raise PhoneError(hint)

    def adopt(self):
        """Use a phone that already trusts this computer for adb, such as one on a USB cable."""
        name = self.status().get('peer')
        found = [t for t in self.devices() if name and self.prop('ro.product.model', t) == name]
        if len({self.prop('ro.serialno', t) for t in found}) != 1:
            return False
        self.remember(found[0])
        return True

    def link(self, code='', draw=None):
        """Pair adb with the phone, by QR code or with the six digits Android can show instead."""
        need('adb')
        if not code and self.adopt():
            return
        name, secret = 'bridge-' + secrets.token_hex(4), secrets.token_hex(6)
        host = ''
        if code:
            if not re.fullmatch(r'\d{6}', code):
                raise PhoneError('Enter the six digits shown on the phone')
            host = self.status().get('from')
            if not host:
                raise PhoneError('Open Bridge on the phone and connect it first')
        else:
            draw(f'WIFI:T:ADB;S:{name};P:{secret};;')
            self.command({'op': 'setup'})

        def offered():
            return next((s for s in discover(PAIRING)
                         if (s[1] == host if code else s[0] == name)), None)
        service = self.wait(offered, 10 if code else 180)
        if not service:
            raise PhoneError('Keep "Pair device with pairing code" open on the phone and retry'
                             if code else 'The code expired. Try again.')
        out, _ = run('adb', 'pair', f'{service[1]}:{service[2]}', code or secret, timeout=20)
        paired = re.search(r'Successfully paired.*\[guid=(\S+?)\]', out)
        if not paired:
            raise PhoneError('The phone did not accept the code. Try again.')

        def reach():
            for instance, address, port in discover(CONNECT):
                if instance == paired[1]:
                    run('adb', 'connect', f'{address}:{port}')
                    if f'{address}:{port}' in self.devices():
                        return f'{address}:{port}'
            return next((t for t in self.devices() if t.startswith(paired[1])), None)
        target = self.wait(reach, 12)
        if not target:
            raise PhoneError('Paired, but the phone did not connect. Turn Wireless debugging off '
                             'and on, then try again.')
        self.remember(target)

    def remember(self, target):
        self.target = target
        self.saved = {'serial': self.prop('ro.serialno'),
                      'name': self.prop('ro.product.model') or 'Phone'}
        if not self.saved['serial']:
            raise PhoneError('The phone did not answer. Unlock it and try again.')
        STATE.mkdir(parents=True, exist_ok=True)
        (STATE / 'phone.json').write_text(json.dumps(self.saved))
        # Lets the Bridge app turn wireless debugging on again after a reboot or a Wi-Fi change.
        state = self.status()
        if state['online'] and state['remote'].get('debug'):
            self.adb('shell', 'pm', 'grant', PACKAGE, 'android.permission.WRITE_SECURE_SETTINGS')
            self.command({'op': 'debug'})
        # Listing apps takes a few seconds, so fill the launcher without holding anything up.
        subprocess.Popen([sys.executable, str(COMMAND), 'apps', '--menu'], start_new_session=True,
                         stdin=subprocess.DEVNULL, stdout=subprocess.DEVNULL,
                         stderr=subprocess.DEVNULL)

    @staticmethod
    def wait(check, seconds):
        deadline = time.monotonic() + seconds
        while True:
            result = check()
            if result or time.monotonic() > deadline:
                return result
            time.sleep(.4)

    # Windows

    def show(self, title, args, size, pin, tile, optional=()):
        need('scrcpy')
        current = self.hyprland.window(initialTitle=title)
        if current:
            if pin:
                self.hyprland.pin(current)
            self.hyprland.focus(current)
            return
        # Flags differ between scrcpy releases, so only use the ones this build knows.
        known = run('scrcpy', '--help')[0]
        # Absolute SDK mouse is smoothest (laptop cursor = phone cursor), but
        # Xiaomi blocks injected input unless "USB debugging (Security
        # Settings)" is on. Probe with a harmless off-screen MOVE: success
        # means SDK, INJECT_EVENTS refusal means UHID virtual HID instead.
        # Auto-detected every launch, so enabling that setting + reboot
        # upgrades the mouse with no Bridge change.
        _, blocked = self.adb('shell', 'input', 'motionevent', 'MOVE', '-10', '-10')
        mode = 'uhid' if blocked else 'sdk'
        control = [a for a in (f'--mouse={mode}', f'--keyboard={mode}')
                   if a.split('=')[0] in known]
        # Smooth over Wi-Fi: cap capture at 60fps and 6Mbit/s instead of the
        # phone's full refresh rate at full resolution.
        smooth = [a for a in ('--max-fps=60', '--video-bit-rate=6M')
                  if a.split('=')[0] in known]
        args = args + control + smooth + [a for a in optional if a.split('=')[0] in known]
        # UHID is a relative, captured mouse: Android's pointer acceleration
        # on top of raw counts makes it jumpy, so scale SDL's relative motion
        # down, centred so capture never warps.
        env = {**os.environ, 'SDL_MOUSE_RELATIVE_SPEED_SCALE': '0.35',
               'SDL_MOUSE_RELATIVE_MODE_CENTER': '1',
               'SDL_MOUSE_RELATIVE_WARP_MOTION': '1'}
        STATE.mkdir(parents=True, exist_ok=True)
        log = STATE / 'scrcpy.log'
        with log.open('w') as out:
            process = subprocess.Popen(
                ['scrcpy', '--serial', self.target, '--window-title', title, *args],
                stdin=subprocess.DEVNULL, stdout=out, stderr=out, start_new_session=True,
                env=env)

        def opened():
            if process.poll() is not None:
                lines = [x for x in log.read_text(errors='replace').splitlines() if 'ERROR' in x]
                raise PhoneError(lines[-1] if lines else 'The phone screen closed. Try again.')
            return (self.hyprland.window(pid=process.pid)
                    or self.hyprland.window(initialTitle=title))
        client = self.wait(opened, 20 if self.hyprland.on else 3)
        if not client:
            if self.hyprland.on:
                process.terminate()
                raise PhoneError('The phone did not send a picture. Unlock it and try again.')
            return
        if not tile:
            self.hyprland.float(client, size)
        if pin:
            self.hyprland.pin({**client, 'floating': not tile})

    def mirror(self, pin=False, tile=False, dark=False):
        self.connect()
        sizes = re.findall(r'(\d+)x(\d+)', self.adb('shell', 'wm', 'size')[0])
        size = tuple(map(int, sizes[-1])) if sizes else (1080, 2400)
        # The window is far smaller than 1080x2400; streaming full resolution
        # only adds Wi-Fi and decode lag. 1440 on the long side stays sharp.
        args = (['--turn-screen-off'] if dark else []) + ['--max-size=1440']
        self.show(self.saved['name'], args, size, pin, tile, ['--keep-active'])

    def app(self, query, pin=False, tile=False, sound=False):
        self.connect()
        name, package = self.resolve(query)
        flex = '--flex-display' in run('scrcpy', '--help')[0]
        # A flexible display is redrawn at the window's own size, so resizing or tiling reflows it.
        size, dpi = ((460, 960), 180) if flex else ((1080, 2160), 420)
        args = [f'--new-display={size[0]}x{size[1]}/{dpi}', f'--start-app={package}']
        # No --no-vd-destroy-content: closing the window ends the app instead of
        # moving it back onto the phone screen.
        optional = ['--flex-display', '--keep-active',
                    '--no-vd-system-decorations', '--display-ime-policy=hide']
        self.show(f"{name} · {self.saved['name']}", args + ([] if sound else ['--no-audio']),
                  size, pin, tile, optional)

    # Apps

    def apps(self):
        """Every app that can be opened, with the ones you installed first."""
        need('scrcpy')
        self.connect()
        out, failed = run('scrcpy', '--serial', self.target, '--list-apps', timeout=60)
        lines = out.splitlines()
        found = []
        for i, line in enumerate(lines):
            item = re.match(r' ([*-]) (.*)', line)
            if not item:
                continue
            after = lines[i + 1] if i + 1 < len(lines) else ''
            # Long names push the package to the next line.
            if after.startswith('    ') and re.fullmatch(r'[\w.]+', after.strip()):
                name, package = item[2].strip(), after.strip()
            else:
                name, _, package = item[2].rpartition(' ')
            if name.strip() and re.fullmatch(r'[\w.]+', package):
                found.append({'name': name.strip(), 'package': package, 'system': item[1] == '*'})
        if failed or not found:
            raise PhoneError('Could not list the phone apps. Unlock the phone and try again.')
        found.sort(key=lambda a: (a['system'], a['name'].casefold()))
        STATE.mkdir(parents=True, exist_ok=True)
        (STATE / 'apps.json').write_text(json.dumps(found))
        return found

    def resolve(self, query):
        def match(apps):
            q = query.casefold()
            for test in (lambda a: a['package'] == query,
                         lambda a: a['name'].casefold() == q,
                         lambda a: a['name'].casefold().startswith(q),
                         lambda a: q in a['name'].casefold()):
                hits = [a for a in apps if test(a)]
                if hits:
                    return hits
            return []
        try:
            hits = match(json.loads((STATE / 'apps.json').read_text()))
        except (OSError, ValueError):
            hits = []
        hits = hits or match(self.apps())
        if not hits:
            raise PhoneError(f'No phone app matches "{query}". List them with: bridge apps')
        if len(hits) > 1:
            raise PhoneError('Which one? ' + ', '.join(
                f"{a['name']} ({a['package']})" for a in hits[:8]))
        return hits[0]['name'], hits[0]['package']

    def menu(self, add=True):
        """Put phone apps next to laptop apps in the launcher."""
        apps = [a for a in self.apps() if not a['system']] if add else []
        MENU.mkdir(parents=True, exist_ok=True)
        for old in MENU.glob('bridge-phone-*.desktop'):
            old.unlink()
        for app in apps:
            name = re.sub(r'[\x00-\x1f]', ' ', app['name']).replace('\\', '\\\\')
            (MENU / f"bridge-phone-{app['package']}.desktop").write_text(
                '[Desktop Entry]\nType=Application\nIcon=bridge\nTerminal=false\n'
                f'Name={name} (Phone)\nKeywords=phone;android;\n'
                f"Exec=\"{COMMAND}\" app {app['package']}\n")
        return len(apps)

    # Pictures from the phone

    @staticmethod
    def pictures(folder):
        """~/Pictures/<folder>, honouring the XDG pictures directory when set."""
        base = os.environ.get('XDG_PICTURES_DIR') or ''
        root = Path(base).expanduser() if base else Path.home() / 'Pictures'
        place = root / folder
        place.mkdir(parents=True, exist_ok=True)
        return place

    @staticmethod
    def copy_image(image, kind):
        need('wl-copy')
        subprocess.run(['wl-copy', '--type', kind], input=image, check=True,
                       stdout=subprocess.DEVNULL)

    def shot(self, path=''):
        """Phone screenshot onto this laptop: saved in Pictures and copied, ready to paste.

        Nothing is sent to the phone, and the phone's clipboard is never touched.
        """
        self.connect()
        image, failed = self.adb('exec-out', 'screencap', '-p', data=True)
        if failed or not image.startswith(b'\x89PNG'):
            raise PhoneError('Could not take a screenshot')
        if path:
            Path(path).write_bytes(image)
            return f'Saved {path}'
        stamp = time.strftime('%Y%m%d-%H%M%S')
        saved = self.pictures('Screenshots') / f'phone-{stamp}.png'
        saved.write_bytes(image)
        self.copy_image(image, 'image/png')
        return f'Phone screenshot saved to Pictures/Screenshots and copied — paste it here'

    def photo(self):
        """The newest camera photo from the phone, saved here and copied, ready to paste."""
        self.connect()
        out, failed = self.adb('shell', 'ls -t /sdcard/DCIM/Camera/ 2>/dev/null | head -40')
        kinds = {'.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.png': 'image/png',
                 '.webp': 'image/webp'}
        name = next((line.strip() for line in out.splitlines()
                     if Path(line.strip()).suffix.lower() in kinds), '')
        if failed or not name:
            raise PhoneError('No camera photo found on the phone')
        image, failed = self.adb('exec-out', 'cat', shlex.quote(f'/sdcard/DCIM/Camera/{name}'),
                                 data=True, timeout=60)
        if failed or not image:
            raise PhoneError(f'Could not copy {name} from the phone')
        saved = self.pictures('Phone') / name
        saved.write_bytes(image)
        self.copy_image(image, kinds[Path(name).suffix.lower()])
        return f'Latest phone photo saved to Pictures/Phone and copied — paste it here'

    def install(self, path):
        if not Path(path).is_file():
            raise PhoneError(f'No file at {path}')
        self.connect()
        out, failed = self.adb('install', '-r', path, timeout=300)
        if failed or 'Success' not in out:
            raise PhoneError(out.strip().splitlines()[-1] if out.strip() else 'Install failed')
        return f'Installed {Path(path).name}'

    def open(self, address):
        """A bare port or a localhost address is served from this laptop through adb."""
        address = re.sub(r'^:?(\d+)(?=$|/)', r'localhost:\1', address)
        if '://' not in address:
            local = re.match(r'localhost|\d+\.\d+\.\d+\.\d+', address)
            address = ('http://' if local else 'https://') + address
        url = urlsplit(address)
        if url.scheme not in ('http', 'https') or not url.hostname:
            raise PhoneError('Give a port or a web address, for example: bridge open :3000')
        self.connect()
        if url.hostname in ('localhost', '127.0.0.1'):
            port = url.port or (443 if url.scheme == 'https' else 80)
            out, failed = self.adb('reverse', f'tcp:{port}', f'tcp:{port}')
            if failed:
                raise PhoneError(f'Could not share port {port}: {out.strip()}')
        self.adb('shell', 'am', 'start', '-a', 'android.intent.action.VIEW', '-d',
                 shlex.quote(address))
        return f'Opened {address}'

    def logs(self, query=''):
        self.connect()
        args = []
        if query:
            name, package = self.resolve(query)
            pid = self.adb('shell', 'pidof', '-s', package)[0].strip()
            if not pid.isdigit():
                raise PhoneError(f'{name} is not running on the phone')
            args = [f'--pid={pid}']
        os.execvp('adb', ['adb', '-s', self.target, 'logcat', '-v', 'color', *args])

    def shell(self, args):
        self.connect()
        os.execvp('adb', ['adb', '-s', self.target, 'shell', *args])


def terminal(rows):
    """Two modules per character, light on dark, which phone cameras read reliably."""
    rows = rows + ['0' * len(rows[0])] * (len(rows) % 2)
    blocks = {'00': '█', '01': '▀', '10': '▄', '11': ' '}
    for pair in zip(rows[::2], rows[1::2]):
        print('\x1b[97;40m' + ''.join(blocks[a + b] for a, b in zip(*pair)) + '\x1b[0m')
    print('On the phone, tap the Bridge notification, turn on Wireless debugging,\n'
          'then tap Pair device with QR code and scan this.', flush=True)


def parser():
    p = argparse.ArgumentParser(prog='bridge')
    sub = p.add_subparsers(dest='command', required=True)

    def window(name, text):
        c = sub.add_parser(name, help=text)
        c.add_argument('--pin', action='store_true', help='float above every workspace')
        c.add_argument('--tile', action='store_true', help='tile like any other window')
        return c
    c = sub.add_parser('link', help='allow this laptop to show and control the phone')
    c.add_argument('code', nargs='?', default='', help='six digits, if you cannot scan')
    c.add_argument('--json', action='store_true', help=argparse.SUPPRESS)
    c = window('mirror', 'show and control the whole phone')
    c.add_argument('--dark', action='store_true', help="keep the phone's own screen off")
    c = window('app', 'open one phone app in its own window')
    c.add_argument('--sound', action='store_true', help='play its sound on the laptop')
    c.add_argument('name', nargs='+')
    c = sub.add_parser('apps', help='list phone apps, or add them to your launcher')
    c.add_argument('--json', action='store_true')
    c.add_argument('--menu', action=argparse.BooleanOptionalAction)
    c = sub.add_parser('shot', help='save a phone screenshot in Pictures here and copy it, '
                                     'or save it to FILE')
    c.add_argument('file', nargs='?', default='')
    sub.add_parser('photo', help='save the newest phone camera photo in Pictures here and copy it')
    c = sub.add_parser('install', help='install an APK')
    c.add_argument('apk')
    c = sub.add_parser('open', help='open a web address or a laptop port such as :3000')
    c.add_argument('address')
    c = sub.add_parser('logs', help='follow the phone log, or one app')
    c.add_argument('name', nargs='*')
    c = sub.add_parser('shell', help='run a command on the phone')
    c.add_argument('args', nargs=argparse.REMAINDER)
    return p


COMMANDS = ('link', 'mirror', 'app', 'apps', 'shot', 'photo', 'install', 'open', 'logs', 'shell')


def main(argv, status, command, encode):
    a = parser().parse_args(argv)
    phone = Phone(status, command)
    try:
        if a.command == 'link':
            def draw(text):
                rows = encode(text)
                if a.json:
                    print(json.dumps({'rows': rows}), flush=True)
                else:
                    terminal(rows)
            phone.link(a.code, draw)
            print(f"Linked {phone.saved['name']}. Try: bridge mirror")
        elif a.command == 'mirror':
            phone.mirror(a.pin, a.tile, a.dark)
        elif a.command == 'app':
            phone.app(' '.join(a.name), a.pin, a.tile, a.sound)
        elif a.command == 'apps' and a.menu is not None:
            count = phone.menu(a.menu)
            print(f'Added {count} phone apps to your launcher' if a.menu
                  else 'Removed phone apps from your launcher')
        elif a.command == 'apps':
            apps = phone.apps()
            print(json.dumps(apps) if a.json else
                  '\n'.join(f"{x['name']:<30} {x['package']}" for x in apps))
        elif a.command == 'shot':
            print(phone.shot(a.file))
        elif a.command == 'photo':
            print(phone.photo())
        elif a.command == 'install':
            print(phone.install(a.apk))
        elif a.command == 'open':
            print(phone.open(a.address))
        elif a.command == 'logs':
            phone.logs(' '.join(a.name))
        elif a.command == 'shell':
            phone.shell(a.args)
    except PhoneError as error:
        print(error, file=sys.stderr)
        sys.exit(SETUP if error.setup else 1)
