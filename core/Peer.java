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

    void publish(File file, String name) throws Exception;

    void event(JSONObject message, byte[] body) throws Exception;

    void disconnected();

    default boolean clipboard(String value) {
      return false;
    }
  }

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
  private boolean approved, remoteApproved;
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

  synchronized boolean remoteAllows(String cap) {
    return remote.optBoolean(cap, false);
  }

  synchronized boolean allowed(String cap) {
    return config.optBoolean(cap, false);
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
            allowed("music")));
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
    approved = remoteApproved = false;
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
        if (pending == null || !code.equals(cmd.optString("code")) || System.nanoTime() >= expires)
          return;
        approved = true;
        if (phone) pending.send(json("t", "approve"));
        else if (remoteApproved) approve();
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
            || !(cap.matches("music|sharing|alerts|stream") || (!phone && cap.equals("autoInput"))))
          return;
        config.put(cap, cmd.optBoolean("value"));
        Drops.save(trust, config);
        if (cap.equals("stream") && !allowed(cap)) {
          host.event(json("t", "stop"), new byte[0]);
          send(json("t", "stop"));
        }
        capabilities();
        if (cap.equals("sharing") && !allowed(cap)) text = "";
        break;
      case "arm":
        armedUntil =
            !phone && online && cmd.optBoolean("value") ? System.nanoTime() + 300_000_000_000L : 0;
        capabilities();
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
          host.attention("Bridge", "Text ready to copy");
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
        if (armed()) host.event(h, f.body);
        return;
      case "audio":
      case "video":
        if (!phone && allowed("stream")) host.event(h, f.body);
        else if (!phone) send(json("t", "stop"));
        return;
      case "alert":
        if (!phone && allowed("alerts")) host.event(h, f.body);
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
    host.attention("Bridge", "Compare the pairing codes");
    changed();
  }

  private void approve() throws Exception {
    if (pending == null || System.nanoTime() >= expires) throw new IOException("Expired");
    JSONObject next = json("key", candidate, "name", peerName, "sharing", false, "music", false);
    Drops.save(trust, next);
    config = next;
    if (!phone) pending.send(json("t", "paired"));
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
          if (!phone && t.equals("approve")) {
            remoteApproved = true;
            if (approved) approve();
          } else if (phone && approved && t.equals("paired")) approve();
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
