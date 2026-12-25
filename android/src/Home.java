package bridge;

import android.Manifest;
import android.app.*;
import android.content.*;
import android.content.pm.PackageManager;
import android.content.pm.ResolveInfo;
import android.database.Cursor;
import android.graphics.Color;
import android.hardware.biometrics.BiometricManager.Authenticators;
import android.hardware.biometrics.BiometricPrompt;
import android.media.projection.MediaProjectionManager;
import android.net.Uri;
import android.os.*;
import android.provider.*;
import android.view.*;
import android.webkit.*;
import android.widget.Toast;
import java.util.*;
import org.json.JSONObject;

public final class Home extends Activity {
  private WebView web;
  private static final String ROOT = "file:///android_asset/";
  static final String SETUP = "dev.lowkeybuilds.bridge.SETUP";
  private final Handler main = new Handler(Looper.getMainLooper());
  private boolean ready, resumed, quickDrop, force = true;
  private String pending = "";
  private final List<Uri> attachments = new ArrayList<>();
  private String shared = "", prompted = "";
  private boolean sending;
  private final Runnable refresh =
      new Runnable() {
        public void run() {
          Hub h = Hub.instance;
          if (ready && resumed) {
            try {
              if (h == null) {
                if (!force) web.evaluateJavascript("render({phone:true,offline:true})", null);
                force = true;
              } else if (h.consume() || force) {
                if (sending) send(h);
                JSONObject state =
                    h.view().put("shared", shared).put("attachments", attachments.size());
                approve(h, state.optString("code"));
                if (state.optBoolean("paired")) stayConnected();
                web.evaluateJavascript(
                    "render(JSON.parse(" + JSONObject.quote(state.toString()) + "))", null);
                if (quickDrop) {
                  quickDrop = false;
                  web.evaluateJavascript("openDrop()", null);
                }
                force = false;
              }
            } catch (Exception ignored) {
            }
          }
          if (resumed) {
            main.removeCallbacks(this);
            main.postDelayed(this, h == null ? 350 : 1000);
          }
        }
      };

  // Coalesce progress bursts while waking promptly for media and permission changes.
  private final Runnable update =
      () -> {
        main.removeCallbacks(refresh);
        main.postDelayed(refresh, 48);
      };

  /** The one permission prompt: fingerprint, face or the phone's own PIN. */
  private void unlock(String title, String detail, Runnable then) {
    if (!getSystemService(KeyguardManager.class).isDeviceSecure()) {
      then.run();
      return;
    }
    new BiometricPrompt.Builder(this)
        .setTitle(title)
        .setDescription(detail)
        .setAllowedAuthenticators(Authenticators.BIOMETRIC_WEAK | Authenticators.DEVICE_CREDENTIAL)
        .build()
        .authenticate(
            new CancellationSignal(),
            getMainExecutor(),
            new BiometricPrompt.AuthenticationCallback() {
              @Override
              public void onAuthenticationSucceeded(BiometricPrompt.AuthenticationResult result) {
                then.run();
              }
            });
  }

  private void act(Hub hub, JSONObject action) {
    try {
      hub.action(action);
    } catch (Exception e) {
      hub.peer.notice("Could not complete that action");
    }
  }

  private void confirm(Hub hub, String code) {
    unlock(
        "Pair with this laptop",
        "It should show " + code.substring(0, 3) + " " + code.substring(3),
        () -> act(hub, Wire.json("op", "confirm", "code", code)));
  }

  /** Scanning leads straight to the fingerprint. Without a screen lock, wait for a tap. */
  private void approve(Hub hub, String code) {
    if (code.equals(prompted)) return;
    prompted = code;
    if (!code.isEmpty() && getSystemService(KeyguardManager.class).isDeviceSecure())
      confirm(hub, code);
  }

  /** Ask once, right after pairing, so Android does not cut the connection to save power. */
  private void stayConnected() {
    SharedPreferences asked = getSharedPreferences("asked", 0);
    if (asked.getBoolean("background", false)) return;
    asked.edit().putBoolean("background", true).apply();
    if (!getSystemService(PowerManager.class).isIgnoringBatteryOptimizations(getPackageName()))
      try {
        startActivity(
            new Intent(
                Settings.ACTION_REQUEST_IGNORE_BATTERY_OPTIMIZATIONS,
                Uri.parse("package:" + getPackageName())));
      } catch (ActivityNotFoundException unavailable) {
      }
  }

  /**
   * Choosing Bridge in the share sheet is the decision to send. Android ends access to shared files
   * with this window, so return to the previous app only after they have been copied.
   */
  private void send(Hub hub) {
    if (!hub.peer.trusted()) return;
    if (!attachments.isEmpty()) transfer(hub);
    else if (!shared.isEmpty()) {
      if (!hub.peer.theirs("sharing") || !hub.peer.allowed("sharing")) return;
      act(hub, Wire.json("op", "share", "text", shared));
      shared = "";
    } else if (!hub.peer.view().optBoolean("preparing")) {
      sending = false;
      Toast.makeText(this, "Sending to " + hub.peer.setting("name"), Toast.LENGTH_SHORT).show();
      finish();
    }
  }

  /** Open the screen with the wireless debugging switch, or the step that comes before it. */
  private void developer() {
    boolean ready =
        Settings.Global.getInt(
                getContentResolver(), Settings.Global.DEVELOPMENT_SETTINGS_ENABLED, 0)
            == 1;
    String row = ready ? "toggle_adb_wireless" : "build_number";
    Bundle highlight = new Bundle();
    highlight.putString(":settings:fragment_args_key", row);
    Toast.makeText(
            this,
            ready
                ? "Open Wireless debugging, turn it on, then tap Pair device with QR code"
                : "Tap Build number seven times, then tap the Bridge notification again",
            Toast.LENGTH_LONG)
        .show();
    try {
      startActivity(
          new Intent(
                  ready
                      ? Settings.ACTION_APPLICATION_DEVELOPMENT_SETTINGS
                      : Settings.ACTION_DEVICE_INFO_SETTINGS)
              .putExtra(":settings:fragment_args_key", row)
              .putExtra(":settings:show_fragment_args", highlight));
    } catch (ActivityNotFoundException e) {
      startActivity(new Intent(Settings.ACTION_SETTINGS));
    }
  }

  private void start() {
    startForegroundService(new Intent(this, Hub.class));
    force = true;
  }

  @Override
  protected void onCreate(Bundle saved) {
    super.onCreate(saved);
    Window window = getWindow();
    window.setDecorFitsSystemWindows(false);
    int surface = Color.rgb(9, 17, 29);
    web = new WebView(this);
    web.setBackgroundColor(surface);
    web.setOverScrollMode(View.OVER_SCROLL_NEVER);
    web.setVerticalScrollBarEnabled(false);
    web.setHorizontalScrollBarEnabled(false);
    setContentView(web);
    // Only the native container applies the cutout, keyboard and navigation insets.
    View content = findViewById(android.R.id.content);
    content.setBackgroundColor(surface);
    content.setOnApplyWindowInsetsListener(
        (v, i) -> {
          android.graphics.Insets insets =
              i.getInsets(
                  WindowInsets.Type.systemBars()
                      | WindowInsets.Type.displayCutout()
                      | WindowInsets.Type.ime());
          v.setPadding(insets.left, insets.top, insets.right, insets.bottom);
          return WindowInsets.CONSUMED;
        });
    content.requestApplyInsets();
    WebSettings prefs = web.getSettings();
    prefs.setJavaScriptEnabled(true);
    prefs.setAllowFileAccess(false);
    prefs.setAllowContentAccess(false);
    prefs.setBlockNetworkLoads(true);
    prefs.setAllowFileAccessFromFileURLs(false);
    prefs.setAllowUniversalAccessFromFileURLs(false);
    prefs.setSupportMultipleWindows(false);
    web.setWebViewClient(
        new WebViewClient() {
          @Override
          public boolean shouldOverrideUrlLoading(WebView w, WebResourceRequest r) {
            return true;
          }

          @Override
          public WebResourceResponse shouldInterceptRequest(WebView w, WebResourceRequest r) {
            if (r.getUrl().toString().startsWith(ROOT)) return null;
            return new WebResourceResponse("text/plain", "UTF-8", null);
          }

          public void onPageFinished(WebView w, String url) {
            ready = url.equals(ROOT + "index.html");
            if (resumed) update.run();
            force = true;
          }
        });
    web.addJavascriptInterface(
        new Object() {
          @JavascriptInterface
          public void post(String data) {
            runOnUiThread(() -> command(data));
          }
        },
        "Bridge");
    web.loadUrl(ROOT + "index.html");
    if (Build.VERSION.SDK_INT >= 33)
      getOnBackInvokedDispatcher()
          .registerOnBackInvokedCallback(
              android.window.OnBackInvokedDispatcher.PRIORITY_DEFAULT, this::onBackPressed);
    start();
    // Android repeats the first intent after a theme change or from Recents. Never share twice.
    if (saved == null && (getIntent().getFlags() & Intent.FLAG_ACTIVITY_LAUNCHED_FROM_HISTORY) == 0)
      onNewIntent(getIntent());
    if (Build.VERSION.SDK_INT >= 33
        && checkSelfPermission(Manifest.permission.POST_NOTIFICATIONS)
            != PackageManager.PERMISSION_GRANTED)
      requestPermissions(new String[] {Manifest.permission.POST_NOTIFICATIONS}, 109);
  }

  @Override
  protected void onResume() {
    super.onResume();
    if (Hub.instance != null) Hub.instance.hurry();
    resumed = true;
    force = true;
    Hub.observer = update;
    web.onResume();
    main.post(refresh);
  }

  @Override
  protected void onPause() {
    resumed = false;
    if (Hub.observer == update) Hub.observer = null;
    main.removeCallbacks(refresh);
    web.onPause();
    super.onPause();
  }

  @Override
  protected void onDestroy() {
    web.removeJavascriptInterface("Bridge");
    web.destroy();
    super.onDestroy();
  }

  @Override
  public void onBackPressed() {
    web.evaluateJavascript(
        "back()",
        v -> {
          if (!"true".equals(v)) finish();
        });
  }

  private void add(Uri uri) {
    if (uri != null && "content".equals(uri.getScheme()) && attachments.size() < 32)
      attachments.add(uri);
  }

  @Override
  protected void onNewIntent(Intent i) {
    super.onNewIntent(i);
    if (resumed) update.run();
    quickDrop = DropTile.ACTION.equals(i.getAction());
    if (quickDrop) force = true;
    if (SETUP.equals(i.getAction())) developer();
    if (!Intent.ACTION_SEND.equals(i.getAction())
        && !Intent.ACTION_SEND_MULTIPLE.equals(i.getAction())) return;
    attachments.clear();
    shared = "";
    try {
      if (i.getClipData() != null) {
        ClipData clip = i.getClipData();
        for (int n = 0; n < Math.min(clip.getItemCount(), 32); n++) add(clip.getItemAt(n).getUri());
      } else if (Intent.ACTION_SEND.equals(i.getAction()))
        add(i.getParcelableExtra(Intent.EXTRA_STREAM));
      else {
        ArrayList<Uri> list = i.getParcelableArrayListExtra(Intent.EXTRA_STREAM);
        if (list != null) for (Uri uri : list) add(uri);
      }
      CharSequence text = i.getCharSequenceExtra(Intent.EXTRA_TEXT);
      if (attachments.isEmpty() && text != null)
        shared = text.subSequence(0, Math.min(text.length(), 4096)).toString();
      sending = !attachments.isEmpty() || !shared.isEmpty();
    } catch (RuntimeException ignored) {
      attachments.clear();
    }
    force = true;
  }

  static String name(ContentResolver files, Uri u) {
    try (Cursor c = files.query(u, new String[] {OpenableColumns.DISPLAY_NAME}, null, null, null)) {
      if (c != null && c.moveToFirst() && !c.isNull(0)) return c.getString(0);
    } catch (Exception ignored) {
    }
    return "Shared file";
  }

  private void transfer(Hub hub) {
    if (!hub.peer.trusted()) {
      hub.peer.notice("Pair a laptop first");
      return;
    }
    for (Uri u : attachments) {
      ContentResolver resolver = getContentResolver();
      hub.peer.stage(name(resolver, u), () -> resolver.openInputStream(u));
    }
    attachments.clear();
    force = true;
  }

  private void cameraOrMic(String action) {
    String perm =
        action.equals("mic") ? Manifest.permission.RECORD_AUDIO : Manifest.permission.CAMERA;
    if (checkSelfPermission(perm) != PackageManager.PERMISSION_GRANTED) {
      pending = action;
      requestPermissions(new String[] {perm}, 101);
      return;
    }
    if (action.equals("scan")) startActivityForResult(new Intent(this, Scan.class), 1);
    else if (Hub.instance != null) Hub.instance.capture(action, null);
  }

  @Override
  public void onRequestPermissionsResult(int code, String[] perms, int[] results) {
    if (code == 101 && results.length > 0 && results[0] == PackageManager.PERMISSION_GRANTED)
      cameraOrMic(pending);
    else if (code == 101) {
      if (Hub.instance != null) Hub.instance.logEvent("Permission declined for " + pending);
      Toast.makeText(this, "Allow this permission to use the feature", Toast.LENGTH_LONG).show();
    }
  }

  @Override
  protected void onActivityResult(int code, int result, Intent i) {
    super.onActivityResult(code, result, i);
    Hub hub = Hub.instance;
    if (hub == null || result != RESULT_OK || i == null) return;
    if (code == 1) hub.invite(i.getStringExtra("qr"));
    if (code == 2) {
      attachments.clear();
      if (i.getClipData() != null) {
        ClipData data = i.getClipData();
        for (int n = 0; n < Math.min(32, data.getItemCount()); n++) add(data.getItemAt(n).getUri());
      } else add(i.getData());
      transfer(hub);
    }
    if (code == 3) hub.capture("screen", i);
    if (code == 4 && i.getData() != null) Folder.send(hub, i.getData());
  }

  // Keep the installed app list local to Android. Only the selected package IDs are saved.
  private void chooseApps(Hub hub) {
    String previous = getSharedPreferences("device", 0).getString("apps", "");
    new Thread(
            () -> {
              PackageManager pm = getPackageManager();
              Intent launcher =
                  new Intent(Intent.ACTION_MAIN).addCategory(Intent.CATEGORY_LAUNCHER);
              Map<String, String> names = new HashMap<>();
              for (ResolveInfo app : pm.queryIntentActivities(launcher, 0)) {
                String id = app.activityInfo.packageName;
                if (!id.equals(getPackageName()))
                  names.put(id, app.loadLabel(pm).toString().replaceAll("[\\r\\n]+", " "));
              }
              Set<String> selected = new HashSet<>(Arrays.asList(previous.split("[,\\s]+")));
              selected.remove("");
              for (String id : selected) names.putIfAbsent(id, id);
              List<String> ids = new ArrayList<>(names.keySet());
              ids.sort(Comparator.comparing(names::get, String.CASE_INSENSITIVE_ORDER));
              String[] labels = new String[ids.size()];
              boolean[] checked = new boolean[ids.size()];
              for (int i = 0; i < ids.size(); i++) {
                String id = ids.get(i);
                String name = names.get(id);
                labels[i] = name.equals(id) ? id : name + "\n" + id;
                checked[i] = selected.contains(id);
              }
              main.post(
                  () -> {
                    if (!resumed || isFinishing() || hub != Hub.instance) return;
                    new AlertDialog.Builder(this)
                        .setTitle("Share alerts from")
                        .setMultiChoiceItems(
                            labels,
                            checked,
                            (dialog, i, value) -> {
                              if (value) selected.add(ids.get(i));
                              else selected.remove(ids.get(i));
                            })
                        .setNegativeButton("Cancel", null)
                        .setPositiveButton(
                            "Save",
                            (dialog, which) -> {
                              if (hub == Hub.instance && hub.peer.allowed("alerts"))
                                command(
                                    Wire.json("op", "allowApps", "apps", String.join(",", selected))
                                        .toString());
                            })
                        .show();
                  });
            },
            "Bridge app picker")
        .start();
  }

  private void command(String raw) {
    if (!ready || !resumed) return;
    try {
      JSONObject j = new JSONObject(raw);
      String op = j.getString("op");
      if (op.equals("start")) {
        start();
        return;
      }
      Hub h = Hub.instance;
      if (h == null) return;
      switch (op) {
        case "scan":
        case "mic":
        case "camera":
        case "front":
          cameraOrMic(op);
          break;
        case "screen":
          startActivityForResult(
              getSystemService(MediaProjectionManager.class).createScreenCaptureIntent(), 3);
          break;
        case "archive":
          startActivityForResult(new Intent(Intent.ACTION_OPEN_DOCUMENT_TREE), 4);
          break;
        case "choose":
          startActivityForResult(
              new Intent(Intent.ACTION_OPEN_DOCUMENT)
                  .setType("*/*")
                  .addCategory(Intent.CATEGORY_OPENABLE)
                  .putExtra(Intent.EXTRA_ALLOW_MULTIPLE, true),
              2);
          break;
        case "sendClipboard":
          if (h.peer.online && h.peer.allowed("sharing")) {
            ClipData contents = getSystemService(ClipboardManager.class).getPrimaryClip();
            CharSequence value =
                contents == null || contents.getItemCount() == 0
                    ? null
                    : contents.getItemAt(0).getText();
            if (value == null) h.peer.notice("Copy some text first");
            else h.peer.action(Wire.json("op", "share", "text", value.toString()));
          }
          break;
        case "copy":
          getSystemService(ClipboardManager.class)
              .setPrimaryClip(ClipData.newPlainText("Bridge", j.getString("text")));
          h.peer.notice("Copied");
          break;
        case "open":
          Uri uri = Uri.parse(j.getString("text"));
          if ("https".equals(uri.getScheme()) || "http".equals(uri.getScheme()))
            startActivity(new Intent(Intent.ACTION_VIEW, uri));
          break;
        case "transfer":
          transfer(h);
          break;
        case "dismiss":
          sending = false;
          attachments.clear();
          shared = "";
          force = true;
          break;
        case "chooseApps":
          if (h.peer.allowed("alerts")) chooseApps(h);
          break;
        case "alertsSetup":
          startActivity(new Intent(Settings.ACTION_NOTIFICATION_LISTENER_SETTINGS));
          break;
        case "confirm":
          confirm(h, j.getString("code"));
          break;
        case "pad":
          unlock(
              "Use this phone as a trackpad",
              "Controls " + h.peer.setting("name"),
              () -> act(h, Wire.json("op", "arm", "value", true)));
          break;
        case "disconnect":
          startService(new Intent(this, Hub.class).setAction("stop"));
          finish();
          break;
        default:
          h.action(j);
      }
    } catch (Exception e) {
      Toast.makeText(this, "Action unavailable on this device", Toast.LENGTH_SHORT).show();
    }
  }
}
