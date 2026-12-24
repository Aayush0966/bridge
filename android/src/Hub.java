package bridge;

import static bridge.Wire.*;
import static java.nio.charset.StandardCharsets.UTF_8;

import android.app.*;
import android.content.*;
import android.content.pm.ServiceInfo;
import android.media.*;
import android.net.*;
import android.net.nsd.*;
import android.os.*;
import android.provider.MediaStore;
import android.provider.Settings;
import android.security.keystore.*;
import android.webkit.MimeTypeMap;
import java.io.*;
import java.net.*;
import java.security.*;
import java.security.spec.ECGenParameterSpec;
import java.util.*;
import java.util.concurrent.*;
import java.util.concurrent.atomic.AtomicBoolean;
import org.json.JSONObject;

public final class Hub extends Service implements Peer.Host {
  static volatile Hub instance;
  static volatile Runnable observer;

  private static final int CONNECTION = 2,
      NOTICE = 3,
      OFFER = 4,
      MESSAGE = 5,
      SETUP = 6,
      SAVED = 100;
  Peer peer;
  private final ScheduledExecutorService driver = Executors.newScheduledThreadPool(2);
  private final Handler main = new Handler(Looper.getMainLooper());
  private final AtomicBoolean dirty = new AtomicBoolean(true);
  private volatile String host = "", alternate = "", ticket = "", pin = "";
  private volatile boolean connecting, discovering;
  private volatile int revision;
  private volatile int failures;
  private SharedPreferences settings;
  private Capture capture;
  private final ArrayDeque<String> events = new ArrayDeque<>();
  private boolean reportRequested;

  // Only fixed lifecycle labels. Never capture logcat, notifications or shared content.
  synchronized void logEvent(String label) {
    if (events.size() == 48) events.removeFirst();
    events.addLast(new Date() + "  " + label);
  }

  public boolean clipboard(String value) {
    try {
      getSystemService(ClipboardManager.class)
          .setPrimaryClip(ClipData.newPlainText("Bridge", value));
      return true;
    } catch (RuntimeException unavailable) {
      return false;
    }
  }

  private NsdManager nsd;
  private volatile long nextTry;
  private volatile String attempting = "";
  private Ringtone bell;
  private KeyPair key;
  private volatile boolean wifi, shared;
  private volatile String offered = "", messaged = "";
  private int saved;

  // Reconnect the moment there is a reason to, instead of waiting for the next retry.
  private final ConnectivityManager.NetworkCallback network =
      new ConnectivityManager.NetworkCallback() {
        @Override
        public void onAvailable(Network n) {
          wifi = true;
          hurry();
        }

        @Override
        public void onLinkPropertiesChanged(Network n, LinkProperties link) {
          boolean found = false;
          for (LinkAddress a : link.getLinkAddresses()) found |= tailnet(a.getAddress());
          shared = found;
        }

        @Override
        public void onLost(Network n) {
          wifi = shared = false;
          // The address can outlive the callback briefly.
          route(700);
        }
      };
  private final BroadcastReceiver screen =
      new BroadcastReceiver() {
        @Override
        public void onReceive(Context c, Intent i) {
          hurry();
        }
      };

  void hurry() {
    route(0);
    failures = 0;
    nextTry = 0;
  }

  private void route(long delay) {
    try {
      driver.schedule(peer::checkRoute, delay, TimeUnit.MILLISECONDS);
    } catch (RejectedExecutionException stopping) {
    }
  }

  private final NsdManager.DiscoveryListener discovery =
      new NsdManager.DiscoveryListener() {
        public void onDiscoveryStarted(String s) {}

        public void onDiscoveryStopped(String s) {
          discovering = false;
        }

        public void onStartDiscoveryFailed(String s, int e) {
          discovering = false;
        }

        public void onStopDiscoveryFailed(String s, int e) {
          discovering = false;
        }

        public void onServiceLost(NsdServiceInfo info) {}

        public void onServiceFound(NsdServiceInfo info) {
          if (!peer.trusted()
              || !info.getServiceName()
                  .startsWith("Bridge-" + peer.setting("key").substring(0, 10))) return;
          nsd.resolveService(
              info,
              new NsdManager.ResolveListener() {
                public void onResolveFailed(NsdServiceInfo n, int e) {}

                public void onServiceResolved(NsdServiceInfo n) {
                  // Only a hint: the laptop still has to prove its pinned identity.
                  if (n.getHost() instanceof Inet4Address
                      && (n.getHost().isSiteLocalAddress() || tailnet(n.getHost()))
                      && !peer.online) {
                    alternate = n.getHost().getHostAddress();
                    nextTry = 0;
                  }
                }
              });
        }
      };

  private void search() {
    if (discovering || nsd == null || vpn(host) || instance != this) return;
    try {
      discovering = true;
      nsd.discoverServices("_bridge._tcp.", NsdManager.PROTOCOL_DNS_SD, discovery);
      main.postDelayed(this::stopSearch, 7000);
    } catch (Exception e) {
      discovering = false;
    }
  }

  private void stopSearch() {
    if (discovering)
      try {
        nsd.stopServiceDiscovery(discovery);
      } catch (Exception ignored) {
      }
    discovering = false;
  }

  private KeyPair identity() throws Exception {
    KeyStore store = KeyStore.getInstance("AndroidKeyStore");
    store.load(null);
    if (!store.containsAlias("bridge-phone")) {
      KeyPairGenerator g = KeyPairGenerator.getInstance("EC", "AndroidKeyStore");
      g.initialize(
          new KeyGenParameterSpec.Builder("bridge-phone", KeyProperties.PURPOSE_SIGN)
              .setAlgorithmParameterSpec(new ECGenParameterSpec("secp256r1"))
              .setDigests(KeyProperties.DIGEST_SHA256)
              .build());
      return g.generateKeyPair();
    }
    return new KeyPair(
        store.getCertificate("bridge-phone").getPublicKey(),
        (PrivateKey) store.getKey("bridge-phone", null));
  }

  @Override
  public void onCreate() {
    settings = getSharedPreferences("device", 0);
    host = settings.getString("host", "");
    nsd = getSystemService(NsdManager.class);
    NotificationManager alerts = getSystemService(NotificationManager.class);
    alerts.createNotificationChannel(
        new NotificationChannel("bridge", "Device connection", NotificationManager.IMPORTANCE_LOW));
    alerts.createNotificationChannel(
        new NotificationChannel(
            "activity", "Files and messages", NotificationManager.IMPORTANCE_HIGH));
    try {
      peer = new Peer(this, getFilesDir(), true, Build.MODEL);
      instance = this;
    } catch (Exception e) {
      stopSelf();
    }
  }

  private PendingIntent home() {
    return PendingIntent.getActivity(
        this, 0, new Intent(this, Home.class), PendingIntent.FLAG_IMMUTABLE);
  }

  private Notification.Action service(int code, String label, String action, String id) {
    Intent i = new Intent(this, Hub.class).setAction(action).putExtra("id", id);
    return new Notification.Action.Builder(
            null,
            label,
            PendingIntent.getService(
                this, code, i, PendingIntent.FLAG_IMMUTABLE | PendingIntent.FLAG_UPDATE_CURRENT))
        .build();
  }

  private Notification.Builder builder(String channel, String title, String line) {
    return new Notification.Builder(this, channel)
        .setSmallIcon(getResources().getIdentifier("status", "drawable", getPackageName()))
        .setContentTitle(title)
        .setContentText(line)
        .setContentIntent(home())
        .setVisibility(Notification.VISIBILITY_SECRET);
  }

  private Notification connection(String line) {
    Notification.Builder n =
        builder("bridge", "Bridge", line)
            .setOnlyAlertOnce(true)
            .addAction(service(1, "Disconnect", "stop", ""));
    if (peer.allowed("clip") && peer.theirs("clip"))
      n.addAction(
          new Notification.Action.Builder(
                  null,
                  "Send clipboard",
                  PendingIntent.getActivity(
                      this,
                      2,
                      new Intent(this, Clip.class).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK),
                      PendingIntent.FLAG_IMMUTABLE))
              .build());
    return n.build();
  }

  private void post(int id, Notification.Builder n) {
    getSystemService(NotificationManager.class).notify(id, n.setAutoCancel(true).build());
  }

  private boolean started;

  @Override
  public int onStartCommand(Intent i, int flags, int id) {
    String action = i == null || i.getAction() == null ? "" : i.getAction();
    if (action.equals("stop")) {
      settings.edit().putBoolean("on", false).apply();
      stopSelf();
      return START_NOT_STICKY;
    }
    if (peer == null) return START_NOT_STICKY;
    if (!started) {
      try {
        foreground(0, "Ready to pair");
      } catch (IllegalStateException background) {
        // Android can refuse a background restart. Opening the app or the next boot starts it
        // again.
        stopSelf();
        return START_NOT_STICKY;
      }
      started = true;
      getSystemService(ConnectivityManager.class)
          .registerNetworkCallback(
              new NetworkRequest.Builder()
                  .addTransportType(NetworkCapabilities.TRANSPORT_WIFI)
                  .build(),
              network);
      registerReceiver(screen, new IntentFilter(Intent.ACTION_SCREEN_ON));
      driver.scheduleWithFixedDelay(this::connect, 0, 1, TimeUnit.SECONDS);
      driver.scheduleWithFixedDelay(
          () -> {
            if (peer.online)
              peer.send(
                  json(
                      "t",
                      "battery",
                      "value",
                      getSystemService(BatteryManager.class)
                          .getIntProperty(BatteryManager.BATTERY_PROPERTY_CAPACITY)));
          },
          1,
          15,
          TimeUnit.SECONDS);
    }
    if (!action.isEmpty()) button(action, i.getStringExtra("id"));
    return START_STICKY;
  }

  /** Notification buttons. Stale ones carry an old transfer ID and do nothing. */
  private void button(String action, String id) {
    try {
      if (action.equals("accept") || action.equals("reject"))
        peer.action(json("op", action, "id", id));
      if (action.equals("copy") && !peer.text().isEmpty()) {
        copy(peer.text());
        peer.action(json("op", "clear"));
      }
    } catch (Exception e) {
      peer.notice("Could not complete that action");
    }
  }

  private void copy(String text) {
    getSystemService(ClipboardManager.class).setPrimaryClip(ClipData.newPlainText("Bridge", text));
  }

  void foreground(int extra, String status) {
    startForeground(
        CONNECTION,
        connection(status),
        ServiceInfo.FOREGROUND_SERVICE_TYPE_CONNECTED_DEVICE | extra);
  }

  private void refresh() {
    if (instance == this && started && capture == null)
      foreground(0, peer.online ? "Connected to " + peer.setting("name") : "Waiting for laptop");
  }

  private void connect() {
    if (peer.closed
        || peer.online
        || connecting
        || host.isEmpty()
        || SystemClock.elapsedRealtime() < nextTry) return;
    if (!peer.trusted() && ticket.isEmpty()) return;
    int rev = revision;
    String ip = alternate.isEmpty() ? host : alternate;
    alternate = "";
    connecting = true;
    changed();
    try {
      if (key == null) key = identity();
      String target = peer.trusted() ? peer.setting("key") : pin;
      InetAddress addr = local(ip);
      attempting = ip;
      if (rev == revision) peer.dial(addr, PORT, target, ticket, key);
    } catch (Exception ignored) {
    } finally {
      connecting = false;
      if (rev == revision && !peer.closed) {
        if (!peer.trusted()) {
          ticket = "";
          peer.notice("Pairing ended. Scan a fresh code on the same Wi-Fi.");
        } else {
          if (failures == 0 || failures == 3) logEvent("Retrying connection");
          failures = Math.min(5, failures + 1);
          long wait = 1000L << failures;
          // Someone using the phone on Wi-Fi expects the laptop to appear as soon as it wakes.
          if (wifi && getSystemService(PowerManager.class).isInteractive())
            wait = Math.min(wait, 8000);
          nextTry = SystemClock.elapsedRealtime() + wait;
          if (failures == 1 || failures >= 4) main.post(this::search);
        }
      }
      changed();
    }
  }

  /** Tailscale and some Wi-Fi networks share one address range, so look at where the phone is. */
  private boolean vpn(String ip) {
    try {
      return !shared && tailnet(local(ip));
    } catch (Exception e) {
      return false;
    }
  }

  static InetAddress local(String ip) throws Exception {
    if (!ip.matches("[0-9]{1,3}(\\.[0-9]{1,3}){3}")) throw new IOException();
    InetAddress addr = InetAddress.getByName(ip);
    if (!(addr instanceof Inet4Address) || (!addr.isSiteLocalAddress() && !tailnet(addr)))
      throw new IOException();
    return addr;
  }

  void invite(String data) {
    if (peer.trusted() || connecting) {
      peer.notice("Disconnect the previous pairing first");
      return;
    }
    try {
      JSONObject qr = new JSONObject(data);
      String p = qr.getString("pin"), t = qr.getString("ticket");
      if (qr.getInt("v") != PROTOCOL
          || !p.matches("[a-zA-Z0-9_-]{43}")
          || !t.matches("[a-zA-Z0-9_-]{43}")) throw new IOException();
      host = local(qr.getString("host")).getHostAddress();
      pin = p;
      nextTry = 0;
      revision++;
      ticket = t;
      changed();
    } catch (Exception e) {
      peer.notice("Scan a Bridge pairing code");
    }
  }

  void action(JSONObject msg) throws Exception {
    switch (msg.optString("op")) {
      case "retry":
        String ip = msg.optString("address");
        if (!ip.isEmpty())
          try {
            host = local(ip).getHostAddress();
          } catch (Exception e) {
            peer.notice("Enter the laptop's private IPv4 address");
            return;
          }
        nextTry = 0;
        failures = 0;
        alternate = "";
        break;
      case "sendReport":
        if (!peer.online) break;
        String report;
        synchronized (this) {
          report =
              "Bridge diagnostics · Android API "
                  + Build.VERSION.SDK_INT
                  + "\n"
                  + String.join("\n", events)
                  + "\n";
        }
        peer.stage(
            "Bridge-diagnostics.txt",
            () ->
                new ByteArrayInputStream(report.getBytes(java.nio.charset.StandardCharsets.UTF_8)));
        reportRequested = false;
        break;
      case "dismissReport":
        reportRequested = false;
        break;
      case "forget":
        synchronized (this) {
          events.clear();
        }
        reportRequested = false;
      // Fall through to reset discovery and trust.
      case "abort":
        revision++;
        ticket = "";
        alternate = "";
        host = "";
        settings.edit().clear().apply();
        peer.action(msg);
        break;
      case "allowApps":
        settings.edit().putString("apps", msg.optString("apps").trim()).apply();
        break;
      case "stop":
        stopCapture();
        break;
      default:
        peer.action(msg);
    }
    changed();
  }

  void capture(String mode, Intent data) {
    if (!peer.online || !peer.theirs("stream")) {
      peer.notice("Connect and enable Live sharing on the laptop");
      return;
    }
    stopCapture();
    capture = new Capture(this);
    try {
      capture.start(mode, data);
      logEvent("Started " + mode);
    } catch (Exception e) {
      logEvent("Capture failed");
      stopCapture();
      peer.notice("Capture unavailable. Check permissions and try again.");
    }
    changed();
  }

  void stopCapture() {
    if (capture != null) {
      Capture old = capture;
      capture = null;
      old.close();
      logEvent("Stopped " + old.mode);
      peer.send(json("t", "stop"));
      refresh();
      changed();
    }
  }

  JSONObject view() throws Exception {
    return peer.view()
        .put("vpn", vpn(host))
        .put("address", host)
        .put("connecting", connecting && !peer.online)
        .put("apps", settings.getString("apps", ""))
        .put(
            "listener",
            getSystemService(NotificationManager.class)
                .isNotificationListenerAccessGranted(new ComponentName(this, Alerts.class)))
        .put("reportRequested", reportRequested)
        .put("streaming", capture != null)
        .put("mode", capture == null ? "" : capture.mode);
  }

  private volatile boolean connected, sharing;

  /** Remove prompts that were answered elsewhere, cancelled or expired. */
  private void tidy() {
    synchronized (peer) {
      if (!offered.isEmpty() && !offered.equals(peer.drops.waiting())) {
        offered = "";
        getSystemService(NotificationManager.class).cancel(OFFER);
      }
      if (!messaged.isEmpty() && !messaged.equals(peer.text())) {
        messaged = "";
        getSystemService(NotificationManager.class).cancel(MESSAGE);
      }
      boolean now = peer.allowed("clip") && peer.theirs("clip");
      if (now != sharing) {
        sharing = now;
        main.post(this::refresh);
      }
    }
  }

  public void changed() {
    Runnable listener = observer;
    if (!dirty.getAndSet(true) && listener != null) listener.run();
    if (peer != null && instance == this) tidy();
    if (peer != null && connected != peer.online) {
      connected = peer.online;
      logEvent(connected ? "Connected" : "Disconnected");
      main.post(
          () -> {
            if (instance != this) return;
            if (connected) {
              host = attempting;
              alternate = "";
              settings.edit().putString("host", host).putBoolean("on", true).apply();
              ticket = "";
              failures = 0;
              stopSearch();
              getSystemService(NotificationManager.class).cancel(NOTICE);
              peer.send(
                  json(
                      "t",
                      "battery",
                      "value",
                      getSystemService(BatteryManager.class)
                          .getIntProperty(BatteryManager.BATTERY_PROPERTY_CAPACITY)));
            }
            refresh();
          });
    }
  }

  boolean consume() {
    return dirty.getAndSet(false);
  }

  public void attention(String title, String line) {
    post(NOTICE, builder("activity", title, line));
  }

  public void offer(JSONObject item) {
    String id = item.optString("id");
    offered = id;
    post(
        OFFER,
        builder(
                "activity",
                "File from " + peer.setting("name"),
                item.optString("name")
                    + " · "
                    + android.text.format.Formatter.formatShortFileSize(this, item.optLong("size")))
            .addAction(service(3, "Accept", "accept", id))
            .addAction(service(4, "Decline", "reject", id)));
  }

  public void message(boolean link) {
    messaged = peer.text();
    boolean copied = peer.allowed("clip");
    if (copied) {
      String text = messaged;
      main.post(() -> copy(text));
    }
    Notification.Builder n =
        builder(
            "activity",
            "From " + peer.setting("name"),
            copied ? "Copied. Paste it anywhere." : link ? "Link" : "Text ready to copy");
    if (!copied) n.addAction(service(5, "Copy", "copy", ""));
    if (link)
      n.addAction(
          new Notification.Action.Builder(
                  null,
                  "Open",
                  PendingIntent.getActivity(
                      this,
                      6,
                      new Intent(Intent.ACTION_VIEW, android.net.Uri.parse(messaged)),
                      PendingIntent.FLAG_IMMUTABLE | PendingIntent.FLAG_UPDATE_CURRENT))
              .build());
    post(MESSAGE, n);
  }

  private static String type(String name) {
    String type = URLConnection.guessContentTypeFromName(name);
    if (type == null)
      type =
          MimeTypeMap.getSingleton()
              .getMimeTypeFromExtension(
                  name.substring(name.lastIndexOf('.') + 1).toLowerCase(Locale.ROOT));
    return type == null ? "application/octet-stream" : type;
  }

  public void publish(File file, String name) throws Exception {
    logEvent("Receiving file");
    ContentValues v = new ContentValues();
    v.put(MediaStore.Downloads.DISPLAY_NAME, name);
    v.put(MediaStore.Downloads.RELATIVE_PATH, "Download/Bridge");
    v.put(MediaStore.Downloads.IS_PENDING, 1);
    v.put(MediaStore.Downloads.MIME_TYPE, type(name));
    ContentResolver r = getContentResolver();
    android.net.Uri url = r.insert(MediaStore.Downloads.EXTERNAL_CONTENT_URI, v);
    if (url == null) throw new IOException();
    try {
      try (OutputStream out = r.openOutputStream(url)) {
        java.nio.file.Files.copy(file.toPath(), out);
      }
      v.clear();
      v.put(MediaStore.Downloads.IS_PENDING, 0);
      if (r.update(url, v, null, null) != 1) throw new IOException();
      int id = SAVED + saved++ % 16;
      // Opening stays an explicit tap. For an APK that is Android's own install prompt.
      post(
          id,
          builder("activity", "Saved to Downloads/Bridge", name)
              .setContentIntent(
                  PendingIntent.getActivity(
                      this,
                      id,
                      new Intent(Intent.ACTION_VIEW)
                          .setDataAndType(url, type(name))
                          .addFlags(
                              Intent.FLAG_GRANT_READ_URI_PERMISSION
                                  | Intent.FLAG_ACTIVITY_NEW_TASK),
                      PendingIntent.FLAG_IMMUTABLE | PendingIntent.FLAG_UPDATE_CURRENT)));
    } catch (Exception e) {
      r.delete(url, null, null);
      throw e;
    }
  }

  public void event(JSONObject msg, byte[] body) {
    if ("reportRequest".equals(msg.optString("t"))) {
      main.post(
          () -> {
            if (peer.online && !reportRequested) {
              reportRequested = true;
              attention("Bridge", "Laptop requested Bridge diagnostics. Review on your phone.");
              changed();
            }
          });
      return;
    }
    main.post(
        () -> {
          if (msg.optString("t").equals("stop")) {
            stopCapture();
            peer.notice("Sharing stopped. Check stream access on the laptop.");
          } else if (msg.optString("t").equals("clip")) {
            copy(new String(body, UTF_8));
          } else if (msg.optString("t").equals("debug")) {
            debugging();
          } else if (msg.optString("t").equals("setup")) {
            setup();
          } else if (msg.optString("t").equals("ring") && peer.online) {
            if (bell != null) bell.stop();
            bell =
                RingtoneManager.getRingtone(
                    this, RingtoneManager.getDefaultUri(RingtoneManager.TYPE_RINGTONE));
            if (bell != null) {
              bell.play();
              main.postDelayed(bell::stop, 8000);
            }
          }
        });
  }

  /** Take the user straight to the switch. A service may only open a screen through a tap. */
  private void setup() {
    Intent open = new Intent(this, Home.class).setAction(Home.SETUP);
    post(
        SETUP,
        builder("activity", "Show this phone on " + peer.setting("name"), "Tap to continue")
            .setContentIntent(
                PendingIntent.getActivity(this, 7, open, PendingIntent.FLAG_IMMUTABLE)));
  }

  /** Works after the laptop has granted WRITE_SECURE_SETTINGS once, while linking over adb. */
  private void debugging() {
    if (!peer.allowed("debug")) return;
    getSystemService(NotificationManager.class).cancel(SETUP);
    try {
      Settings.Global.putInt(getContentResolver(), "adb_wifi_enabled", 1);
    } catch (SecurityException e) {
      peer.send(json("t", "debug"));
    }
  }

  public void disconnected() {
    main.post(
        () -> {
          reportRequested = false;
          stopCapture();
        });
  }

  @Override
  public IBinder onBind(Intent intent) {
    return null;
  }

  @Override
  public void onDestroy() {
    instance = null;
    if (started) {
      getSystemService(ConnectivityManager.class).unregisterNetworkCallback(network);
      unregisterReceiver(screen);
    }
    if (peer != null) {
      stopCapture();
      peer.close();
    }
    if (bell != null) bell.stop();
    stopSearch();
    driver.shutdownNow();
    main.removeCallbacksAndMessages(null);
    for (int id : new int[] {NOTICE, OFFER, MESSAGE, SETUP})
      getSystemService(NotificationManager.class).cancel(id);
    super.onDestroy();
  }
}
