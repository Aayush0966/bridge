package bridge;

import static bridge.Wire.*;

import java.io.*;
import java.net.*;
import java.security.KeyPair;
import java.util.concurrent.*;
import javax.net.ssl.SSLSocket;
import org.json.JSONObject;

/** Shared paired-device state. Only local UI commands can grant capabilities. */
final class Peer implements AutoCloseable {
  interface Host {
    void changed();

    void attention(String title, String text);

    /** A file needs a decision. Not called when files are accepted automatically. */
    void offer(JSONObject item);

    /** Text arrived by hand. Read it with text() so it never sits in a notification. */
    void message(boolean link);

    void publish(File file, String name) throws Exception;

    void event(JSONObject message, byte[] body) throws Exception;

    void disconnected();

    default boolean clipboard(String value) {
      return false;
    }
  }

  /** Known per-device settings. Preserve existing decisions on reconnect. */
  static final String[] CAPABILITIES = {
    "sharing", "music", "stream", "alerts", "auto", "clip", "debug", "pad"
  };

  /** Clipboard text travels as a body, so it is not bound by the control header limit. */
  static final int CLIP = 100 * 1024;

  final Host host;
  final boolean phone;
  final String name;
  final Drops drops;
  final File trust;
  final ExecutorService disk = Executors.newSingleThreadExecutor();
  private final ScheduledExecutorService clock = Executors.newSingleThreadScheduledExecutor();
  private Wire active, pending;
  private String ticket = "", code = "", candidate = "", peerName = "", note = "", text = "";
  private long expires, noticeId, armedUntil, lastChange;
  private boolean approved;
  private JSONObject config, media = json(), remote = json();
  private int battery = -1, preparing;
  volatile int epoch;
  volatile boolean online, closed;

  Peer(Host host, File home, boolean phone, String name) throws Exception {
    this.host = host;
    this.phone = phone;
    this.name = name;
    trust = new File(home, "trust.json");
    config = trust.exists() ? Drops.readMeta(trust) : json();
    drops = new Drops(this, new File(home, "drops"));
    if (!trusted()) drops.clear();
    clock.scheduleAtFixedRate(this::tick, 1, 1, TimeUnit.SECONDS);
  }

  synchronized boolean trusted() {
    return config.has("key");
  }

  synchronized boolean allowed(String cap) {
    return config.optBoolean(cap, false);
  }

  /** What the other device says it allows. It still checks every message itself. */
  synchronized boolean theirs(String cap) {
    return online && remote.optBoolean(cap, false);
  }

  synchronized String text() {
    return text;
  }

  /** Copied text is shared only while both devices have the shared clipboard turned on. */
  synchronized boolean clip(String s) {
    byte[] body = s.getBytes(java.nio.charset.StandardCharsets.UTF_8);
    if (!allowed("clip") || !theirs("clip") || body.length == 0 || body.length > CLIP) return false;
    send(json("t", "clip"), body);
    return true;
  }

  synchronized String address() {
    return active == null ? "" : active.socket.getInetAddress().getHostAddress();
  }

  /** A lost network leaves the socket half open. Close it now instead of waiting for a timeout. */
  synchronized void checkRoute() {
    try {
      if (active != null
          && NetworkInterface.getByInetAddress(active.socket.getLocalAddress()) == null) drop();
    } catch (SocketException ignored) {
    }
  }

  synchronized String setting(String k) {
    return config.optString(k);
  }

  synchronized boolean armed() {
    return !phone && online && armedUntil != 0 && System.nanoTime() < armedUntil;
  }

  synchronized void invite() {
    if (trusted()) return;
    abort();
    ticket = token();
    expires = System.nanoTime() + 180_000_000_000L;
    changed();
  }

  synchronized String ticket() {
    return ticket;
  }

  synchronized void notice(String s) {
    note = s;
    noticeId++;
    changed();
  }

  void changed() {
    host.changed();
  }

  private void capabilities() {
    send(
        json(
            "t",
            "caps",
            "clipboard",
            true,
            "reports",
            true,
            "stream",
            allowed("stream"),
            "sharing",
            allowed("sharing"),
            "alerts",
            allowed("alerts"),
            "input",
            armed(),
            "music",
            allowed("music"),
            "clip",
            allowed("clip"),
            "debug",
            allowed("debug"),
            "pad",
            allowed("pad")));
  }

  synchronized JSONObject view() {
    return json(
        "phone",
        phone,
        "name",
        name,
        "online",
        online,
        "autoInput",
        allowed("autoInput"),
        "paired",
        trusted(),
        "code",
        code,
        "confirmed",
        approved,
        "peer",
        trusted() ? setting("name") : peerName,
        "seconds",
        Math.max(0, (expires - System.nanoTime()) / 1000000000L),
        "media",
        media,
        "input",
        armed(),
        "sharing",
        allowed("sharing"),
        "music",
        allowed("music"),
        "alerts",
        allowed("alerts"),
        "stream",
        allowed("stream"),
        "auto",
        allowed("auto"),
        "clip",
        allowed("clip"),
        "debug",
        allowed("debug"),
        "pad",
        allowed("pad"),
        "text",
        text,
        "remote",
        remote,
        "battery",
        battery,
        "preparing",
        preparing > 0,
        "drops",
        drops.state(),
        "note",
        note,
        "noticeId",
        noticeId);
  }

  private synchronized void tick() {
    if (!ticket.isEmpty() && System.nanoTime() >= expires) {
      abort();
      notice("Invitation expired. Start pairing again.");
    }
    if (armedUntil != 0 && !armed()) {
      armedUntil = 0;
      capabilities();
      changed();
    }
    if (active != null) {
      if (active.writingSince != 0 && System.nanoTime() - active.writingSince > 15_000_000_000L)
        active.close();
      if (System.nanoTime() - lastChange >= 10000000000L) {
        send(json("t", "ping"));
        lastChange = System.nanoTime();
      }
    }
    if (!ticket.isEmpty()) changed();
  }

  synchronized void send(JSONObject msg) {
    send(msg, new byte[0]);
  }

  synchronized void send(JSONObject msg, byte[] body) {
    if (active != null && online) active.send(msg, body);
  }

  synchronized void abort() {
    if (phone && !trusted()) epoch++;
    ticket = code = candidate = peerName = "";
    approved = false;
    expires = 0;
    if (pending != null) pending.close();
    pending = null;
    changed();
  }

  private void drop() {
    if (active != null) active.close();
    active = null;
    online = false;
    armedUntil = 0;
    drops.disconnect();
    text = "";
    battery = -1;
    media = json();
    remote = json();
    host.disconnected();
    changed();
  }

  synchronized void disconnect() {
    abort();
    drop();
  }

  synchronized void action(JSONObject cmd) throws Exception {
    String op = cmd.optString("op");
    switch (op) {
      case "confirm":
        // Only the phone decides, after its screen lock. The laptop showed the one-use QR code.
        if (!phone
            || pending == null
            || !code.equals(cmd.optString("code"))
            || System.nanoTime() >= expires) return;
        approved = true;
        pending.send(json("t", "approve"));
        break;
      case "abort":
        abort();
        break;
      case "forget":
        java.nio.file.Files.deleteIfExists(trust.toPath());
        epoch++;
        config = json();
        disconnect();
        drops.clear();
        notice("Pairing removed");
        break;
      case "grant":
        String cap = cmd.optString("cap");
        if (!trusted()
            || !(java.util.Arrays.asList(CAPABILITIES).contains(cap)
                || (!phone && cap.equals("autoInput")))) return;
        if (cap.equals("autoInput") && !allowed("pad")) {
          notice("Enable Trackpad & keyboard first");
          return;
        }
        config.put(cap, cmd.optBoolean("value"));
        Drops.save(trust, config);
        if (cap.equals("stream") && !allowed(cap)) {
          host.event(json("t", "stop"), new byte[0]);
          send(json("t", "stop"));
        }
        capabilities();
        if (cap.equals("sharing") && !allowed(cap)) text = "";
        if (cap.equals("pad") && !allowed(cap)) {
          config.put("autoInput", false);
          Drops.save(trust, config);
          arm(false);
        }
        break;
      case "arm":
        if (phone) send(json("t", "arm", "value", cmd.optBoolean("value")));
        else arm(cmd.optBoolean("value"));
        break;
      case "reportRequest":
        if (!phone && online && remote.optBoolean("reports")) send(json("t", "reportRequest"));
        break;
      case "share":
        String s = cmd.optString("text");
        if (!online || !allowed("sharing")) {
          notice("Enable text sharing on both devices while connected");
          return;
        }
        if (s.trim().isEmpty() || s.length() > 4096 || s.indexOf(0) >= 0) {
          notice("Choose 1 to 4,096 characters");
          return;
        }
        send(json("t", "text", "text", s, "clipboard", remote.optBoolean("clipboard")));
        break;
      case "clear":
        text = "";
        break;
      case "debug":
        if (!phone && theirs("debug")) send(json("t", op));
        break;
      case "setup":
        if (!phone && online) send(json("t", op));
        break;
      case "tell":
        if (!phone && online)
          send(
              json(
                  "t",
                  "tell",
                  "title",
                  trim(cmd.optString("title"), 80),
                  "text",
                  trim(cmd.optString("text"), 400)));
        break;
      case "ring":
        if (online) send(json("t", "ring"));
        break;
      case "control":
        if (phone && online)
          send(json("t", "control", "key", cmd.optString("key"), "value", cmd.optInt("value", -1)));
        break;
      case "input":
        if (phone && online)
          send(
              json(
                  "t",
                  "input",
                  "key",
                  cmd.optString("key"),
                  "x",
                  cmd.optInt("x"),
                  "y",
                  cmd.optInt("y"),
                  "text",
                  cmd.optString("text")));
        break;
      default:
        drops.action(op, cmd.optString("id"));
    }
    changed();
  }

  /** Input stays available while it is used, and ends five minutes after the last touch. */
  private void arm(boolean value) {
    boolean before = armed();
    armedUntil = !phone && online && value ? System.nanoTime() + 300_000_000_000L : 0;
    if (before != armed()) capabilities();
  }

  private static String trim(String s, int max) {
    return s.substring(0, Math.min(max, s.length()));
  }

  interface Source {
    void write(OutputStream dest) throws Exception;
  }

  static void copy(InputStream source, OutputStream out) throws IOException {
    if (source == null) throw new IOException("Unavailable file");
    try (InputStream in = source) {
      byte[] b = new byte[Drops.CHUNK];
      int n;
      while ((n = in.read(b)) != -1) out.write(b, 0, n);
    }
  }

  void stage(String label, Callable<InputStream> source) {
    enqueue(label, dest -> copy(source.call(), dest));
  }

  synchronized void enqueue(String label, Source source) {
    if (!trusted()) {
      notice("Pair a device first");
      return;
    }
    if (preparing >= 32) {
      notice("Transfer queue full");
      return;
    }
    int id = epoch;
    preparing++;
    changed();
    disk.execute(
        () -> {
          try {
            if (epoch != id) return;
            drops.stage(source, label, id);
          } catch (Exception e) {
            notice("Could not prepare " + label + ". Check access and free space.");
          } finally {
            synchronized (this) {
              preparing--;
              changed();
            }
          }
        });
  }

  private synchronized void receive(Frame f) throws Exception {
    JSONObject h = f.h;
    String op = h.getString("t");
    switch (op) {
      case "ping":
        return;
      case "caps":
        remote = h;
        break;
      case "reportRequest":
        if (phone) host.event(h, f.body);
        return;
      case "text":
        if (allowed("sharing")
            && !h.optString("text").trim().isEmpty()
            && h.optString("text").length() <= 4096
            && h.optString("text").indexOf(0) < 0) {
          if (h.optBoolean("clipboard") && host.clipboard(h.optString("text"))) {
            text = "";
            send(json("t", "delivered", "clipboard", true));
            notice("Copied to clipboard");
            return;
          }
          text = h.optString("text");
          host.message(text.matches("https?://\\S+"));
          send(json("t", "delivered"));
          final String old = text;
          clock.schedule(
              () -> {
                synchronized (this) {
                  if (old == text) {
                    text = "";
                    changed();
                  }
                }
              },
              120,
              TimeUnit.SECONDS);
        } else send(json("t", "blocked"));
        break;
      case "delivered":
        notice(h.optBoolean("clipboard") ? "Copied to the other clipboard" : "Text delivered");
        return;
      case "blocked":
        notice("Enable text sharing on the receiving device");
        return;
      case "battery":
        battery = Math.min(100, Math.max(-1, h.optInt("value", -1)));
        break;
      case "media":
        if (phone) media = h;
        break;
      case "control":
        if (!phone && allowed("music")) host.event(h, f.body);
        return;
      case "input":
        if (armed()) {
          arm(true);
          host.event(h, f.body);
        }
        return;
      case "arm":
        if (!phone && allowed("pad")) arm(h.optBoolean("value"));
        break;
      case "audio":
      case "video":
        if (!phone && allowed("stream")) host.event(h, f.body);
        else if (!phone) send(json("t", "stop"));
        return;
      case "alert":
        if (!phone && allowed("alerts")) host.event(h, f.body);
        return;
      case "clip":
        if (allowed("clip") && f.body.length > 0 && f.body.length <= CLIP) host.event(h, f.body);
        return;
      case "debug":
        if (phone && allowed("debug")) host.event(h, f.body);
        else if (!phone) notice("Turn on Wireless debugging on the phone");
        return;
      case "setup":
        if (phone) host.event(h, f.body);
        return;
      case "tell":
        if (phone && allowed("sharing"))
          host.attention(trim(h.optString("title"), 80), trim(h.optString("text"), 400));
        return;
      case "ring":
      case "stop":
        host.event(h, f.body);
        return;
      default:
        drops.receive(f);
        return;
    }
    changed();
  }

  private void pending(Wire w, String key, String nonce, String pin, String label) {
    pending = w;
    candidate = key;
    peerName = label.substring(0, Math.min(48, label.length()));
    try {
      code = code(nonce, pin, key);
    } catch (Exception e) {
      throw new IllegalStateException(e);
    }
    changed();
  }

  private void approve() throws Exception {
    if (pending == null || System.nanoTime() >= expires) throw new IOException("Expired");
    JSONObject next = json("key", candidate, "name", peerName);
    for (String cap : CAPABILITIES)
      next.put(cap, !cap.equals("auto") && !cap.equals("clip") && !cap.equals("debug"));
    Drops.save(trust, next);
    config = next;
    if (!phone) {
      pending.send(json("t", "paired"));
      host.attention("Paired with " + peerName, "Ready to share files and use controls");
    }
    connected(pending);
  }

  private void connected(Wire w) throws IOException {
    if (active != null && active != w) drop();
    if (pending == w) pending = null;
    abort();
    active = w;
    online = true;
    w.socket.setSoTimeout(35000);
    drops.reconnect();
    capabilities();
    send(json("t", "ping"));
    changed();
  }

  /** Laptop sends a fresh challenge. The phone proves possession of its persistent signing key. */
  void serve(SSLSocket socket, String pin) throws Exception {
    try (Wire w = new Wire(socket)) {
      try {
        String nonce = token();
        w.send(json("t", "hello", "v", PROTOCOL, "nonce", nonce, "name", name));
        JSONObject auth = w.read().h;
        String key = auth.getString("key"), invitation = auth.getString("ticket");
        if (auth.getInt("v") != PROTOCOL
            || !verify(key, auth.getString("signature"), proof(nonce, pin, invitation)))
          throw new IOException("Authentication failed");
        synchronized (this) {
          if (closed) return;
          if (trusted() && setting("key").equals(key)) {
            w.send(json("t", "paired"));
            connected(w);
          } else {
            if (trusted()
                || pending != null
                || ticket.isEmpty()
                || !ticket.equals(invitation)
                || System.nanoTime() >= expires) throw new IOException("Unrecognized device");
            socket.setSoTimeout(185000);
            pending(w, key, nonce, pin, auth.optString("name", "Android"));
            w.send(json("t", "compare"));
          }
        }
        listen(w);
      } finally {
        cleanup(w);
      }
    }
  }

  void dial(InetAddress host, int port, String pin, String invitation, KeyPair pair)
      throws Exception {
    String key = encode(pair.getPublic().getEncoded());
    int start = epoch;
    try (SSLSocket socket = connect(host, port, pin);
        Wire w = new Wire(socket)) {
      try {
        JSONObject hello = w.read().h;
        String nonce = hello.getString("nonce");
        if (hello.getInt("v") != PROTOCOL) throw new IOException("Update both apps");
        w.send(
            json(
                "v",
                PROTOCOL,
                "key",
                key,
                "ticket",
                invitation,
                "name",
                name,
                "signature",
                sign(pair.getPrivate(), proof(nonce, pin, invitation))));
        JSONObject reply = w.read().h;
        synchronized (this) {
          if (closed || epoch != start) return;
          if (trusted() && pin.equals(setting("key")) && reply.getString("t").equals("paired"))
            connected(w);
          else if (!trusted() && !invitation.isEmpty() && reply.getString("t").equals("compare")) {
            ticket = invitation;
            expires = System.nanoTime() + 180_000_000_000L;
            socket.setSoTimeout(185000);
            pending(w, pin, nonce, pin, hello.optString("name", "Laptop"));
            code = code(nonce, pin, key);
            changed();
          } else throw new IOException("Pair again");
        }
        listen(w);
      } finally {
        cleanup(w);
      }
    }
  }

  private void listen(Wire w) throws Exception {
    for (; ; ) {
      Frame f = w.read();
      synchronized (this) {
        if (pending == w) {
          String t = f.h.optString("t");
          if (!phone && t.equals("approve")) approve();
          else if (phone && approved && t.equals("paired")) approve();
          else throw new IOException("Pair first");
        } else if (active == w) receive(f);
        else return;
      }
    }
  }

  private synchronized void cleanup(Wire w) {
    if (pending == w) abort();
    if (active == w) drop();
  }

  public synchronized void close() {
    closed = true;
    disconnect();
    clock.shutdownNow();
    disk.shutdownNow();
  }
}
