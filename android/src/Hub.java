package bridge;

import static bridge.Wire.*;

import android.app.*;
import android.content.*;
import android.content.pm.ServiceInfo;
import android.media.*;
import android.net.nsd.*;
import android.os.*;
import android.provider.MediaStore;
import android.security.keystore.*;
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
                  if (n.getHost() instanceof Inet4Address
                      && n.getHost().isSiteLocalAddress()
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
    getSystemService(NotificationManager.class)
        .createNotificationChannel(
            new NotificationChannel(
                "bridge", "Device connection", NotificationManager.IMPORTANCE_LOW));
    try {
      peer = new Peer(this, getFilesDir(), true, Build.MODEL);
      instance = this;
    } catch (Exception e) {
      stopSelf();
    }
  }

  private Notification notification(String title, String line) {
    PendingIntent open =
        PendingIntent.getActivity(
            this, 0, new Intent(this, Home.class), PendingIntent.FLAG_IMMUTABLE);
    PendingIntent stop =
        PendingIntent.getService(
            this, 1, new Intent(this, Hub.class).setAction("stop"), PendingIntent.FLAG_IMMUTABLE);
    return new Notification.Builder(this, "bridge")
        .setSmallIcon(getResources().getIdentifier("status", "drawable", getPackageName()))
        .setContentTitle(title)
        .setContentText(line)
        .setContentIntent(open)
        .setOnlyAlertOnce(true)
        .setVisibility(Notification.VISIBILITY_SECRET)
        .addAction(new Notification.Action.Builder(null, "Disconnect", stop).build())
        .build();
  }

  private boolean started;

  @Override
  public int onStartCommand(Intent i, int flags, int id) {
    if (i != null && "stop".equals(i.getAction())) {
      stopSelf();
      return START_NOT_STICKY;
    }
    if (peer == null) return START_NOT_STICKY;
    if (!started) {
      started = true;
      foreground(0, "Ready to pair");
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
    return START_NOT_STICKY;
  }

  void foreground(int extra, String status) {
    startForeground(
        2,
        notification("Bridge", status),
        ServiceInfo.FOREGROUND_SERVICE_TYPE_CONNECTED_DEVICE | extra);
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
          nextTry = SystemClock.elapsedRealtime() + (1000L << failures);
          if (failures == 1 || failures >= 4) main.post(this::search);
        }
      }
      changed();
    }
  }

  static boolean vpn(String ip) {
    try {
      return tailnet(local(ip));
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
    if (!peer.online || !peer.remoteAllows("stream")) {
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
      foreground(0, peer.online ? "Connected" : "Waiting for laptop");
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

  private volatile boolean connected;

  public void changed() {
    Runnable listener = observer;
    if (!dirty.getAndSet(true) && listener != null) listener.run();
    if (peer != null && connected != peer.online) {
      connected = peer.online;
      logEvent(connected ? "Connected" : "Disconnected");
      main.post(
          () -> {
            if (instance != this) return;
            if (connected) {
              host = attempting;
              alternate = "";
              settings.edit().putString("host", host).apply();
              ticket = "";
              failures = 0;
              stopSearch();
              getSystemService(NotificationManager.class).cancel(3);
              peer.send(
                  json(
                      "t",
                      "battery",
                      "value",
                      getSystemService(BatteryManager.class)
                          .getIntProperty(BatteryManager.BATTERY_PROPERTY_CAPACITY)));
            }
            if (capture == null)
              foreground(
                  0, connected ? "Connected to " + peer.setting("name") : "Waiting for laptop");
          });
    }
  }

  boolean consume() {
    return dirty.getAndSet(false);
  }

  public void attention(String title, String line) {
    getSystemService(NotificationManager.class).notify(3, notification(title, line));
  }

  public void publish(File file, String name) throws Exception {
    logEvent("Receiving file");
    ContentValues v = new ContentValues();
    v.put(MediaStore.Downloads.DISPLAY_NAME, name);
    v.put(MediaStore.Downloads.RELATIVE_PATH, "Download/Bridge");
    v.put(MediaStore.Downloads.IS_PENDING, 1);
    String type = URLConnection.guessContentTypeFromName(name);
    v.put(MediaStore.Downloads.MIME_TYPE, type == null ? "application/octet-stream" : type);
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
      attention("Saved to Downloads/Bridge", name);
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
    if (peer != null) {
      stopCapture();
      peer.close();
    }
    if (bell != null) bell.stop();
    stopSearch();
    driver.shutdownNow();
    main.removeCallbacksAndMessages(null);
    getSystemService(NotificationManager.class).cancel(3);
    super.onDestroy();
  }
}
