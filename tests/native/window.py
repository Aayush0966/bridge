"""Exercise actual WebKitGTK, JS messaging and desktop IPC in a temporary session."""
import runpy
import sys

sys.path.insert(0, 'out')  # Python does this itself when the installed command starts.
app = runpy.run_path('out/bridge', run_name='BridgeClient')
GLib = app['GLib']


class Probe(app['Window']):
    passed = False
    clicked = False

    def do_activate(self):
        super().do_activate()
        GLib.timeout_add(300, self.check)

    def check(self):
        expression = """(() => {
            const button = document.querySelector('[data-go="invite"]');
            if (document.querySelector('#pair img')?.naturalWidth) return 'ok';
            if (!button) return 'starting';
            if (typeof state !== 'undefined' && state.problem) return 'no-interface';
            if (!window.invited) {button.click(); window.invited=true;}
            return 'waiting';
        })()"""
        self.web.evaluate_javascript(expression, -1, None, None, None, self.done, None)
        return True

    def done(self, web, result, *_):
        status = web.evaluate_javascript_finish(result).to_string()
        if getattr(self, "previous", None) != status:
            print("GTK probe", status, flush=True)
            self.previous = status
        if status in ('ok', 'no-interface'):
            self.passed = True
            print('PASS WebKitGTK window', status)
            self.window.destroy()


probe = Probe()
probe.run(sys.argv)
assert probe.passed
