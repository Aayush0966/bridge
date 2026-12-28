package bridge;

import static bridge.Wire.*;
import static java.nio.charset.StandardCharsets.UTF_8;

import java.io.*;
import java.nio.file.*;
import java.security.MessageDigest;
import java.util.*;
import org.json.JSONObject;

/** One active transfer each way, with immutable, private outgoing snapshots. */
final class Drops {
  static final int CHUNK = 128 * 1024, WINDOW = 6;
  static final long RESERVE = 16L * 1024 * 1024;
  final File root;
  private final Peer peer;
  private final LinkedHashMap<String, JSONObject> offers = new LinkedHashMap<>();
  private JSONObject incoming;
  private boolean accepted, paused, sending, verifying;
  private long sent, ack, received;
  private int generation;
  private RandomAccessFile input, output;
  private final File receipt;

  Drops(Peer p, File dir) throws Exception {
    root = dir;
    peer = p;
    receipt = new File(root, "receipt");
    Files.createDirectories(root.toPath());
    File[] entries = root.listFiles();
    if (entries == null) throw new IOException("Cannot open transfer cache");
    Arrays.sort(entries, Comparator.comparingLong(File::lastModified));
    for (File f : entries) {
      String n = f.getName();
      if (n.endsWith(".tmp")
          || (n.endsWith(".data") && !new File(root, n.replace(".data", ".offer")).exists()))
        Files.deleteIfExists(f.toPath());
      if (n.endsWith(".offer") && new File(root, n.replace(".offer", ".data")).isFile()) {
        JSONObject o = readMeta(f);
        offers.put(o.getString("id"), o);
      }
      if (n.equals("incoming")) {
        incoming = readMeta(f);
        received = part().length();
      }
    }
  }

  static void save(File f, JSONObject data) throws IOException {
    Path tmp = new File(f.getPath() + ".tmp").toPath();
    Files.write(tmp, data.toString().getBytes(UTF_8));
    Files.move(
        tmp, f.toPath(), StandardCopyOption.REPLACE_EXISTING, StandardCopyOption.ATOMIC_MOVE);
  }

  static JSONObject readMeta(File f) throws Exception {
    return new JSONObject(new String(Files.readAllBytes(f.toPath()), UTF_8));
  }

  static String safeName(String name) throws IOException {
    if (name.isEmpty()
        || name.startsWith(".")
        || name.getBytes(UTF_8).length > 190
        || name.matches("(?s).*[\\\\/\\p{Cntrl}\\p{Cf}].*"))
      throw new IOException("Unsafe file name");
    return name;
  }

  static String hash(File f) throws Exception {
    try (InputStream in = new FileInputStream(f)) {
      MessageDigest d = MessageDigest.getInstance("SHA-256");
      byte[] b = new byte[CHUNK];
      int n;
      while ((n = in.read(b)) != -1) d.update(b, 0, n);
      return encode(d.digest());
    }
  }

  private File part() {
    return new File(root, "received.part");
  }

  private JSONObject current() {
    return offers.isEmpty() ? null : offers.values().iterator().next();
  }

  private String outId() {
    return id(current());
  }

  private static String id(JSONObject o) {
    return o == null ? "" : o.optString("id");
  }

  void stage(Peer.Source source, String name, int session) throws Exception {
    safeName(name);
    String key = token();
    File tmp = new File(root, key + ".tmp");
    MessageDigest d = MessageDigest.getInstance("SHA-256");
    try {
      try (OutputStream dest =
          new BufferedOutputStream(
              new java.security.DigestOutputStream(new FileOutputStream(tmp), d) {
                long budget;

                @Override
                public void write(byte[] data, int off, int n) throws IOException {
                  if (session != peer.epoch || peer.closed)
                    throw new IOException("Pairing changed");
                  if (budget <= 0) {
                    if (root.getUsableSpace() < RESERVE)
                      throw new IOException("Free up storage to send");
                    budget = 4 * 1024 * 1024;
                  }
                  budget -= n;
                  super.write(data, off, n);
                }
              },
              CHUNK)) {
        source.write(dest);
      }
      synchronized (peer) {
        if (session != peer.epoch || !peer.trusted()) throw new IOException("Pair first");
        if (offers.size() >= 32) throw new IOException("Transfer queue full");
        JSONObject o =
            json(
                "t",
                "offer",
                "id",
                key,
                "name",
                name,
                "size",
                tmp.length(),
                "hash",
                encode(d.digest()));
        Files.move(tmp.toPath(), new File(root, key + ".data").toPath());
        save(new File(root, key + ".offer"), o);
        offers.put(key, o);
        if (offers.size() == 1) reconnect();
        peer.changed();
      }
    } finally {
      tmp.delete();
    }
  }

  private void closeFiles() {
    try {
      if (input != null) input.close();
    } catch (IOException ignored) {
    }
    try {
      if (output != null) output.close();
    } catch (IOException ignored) {
    }
    input = null;
    output = null;
  }

  void disconnect() {
    closeFiles();
    sending = false;
    sent = ack = 0;
  }

  void reconnect() {
    peer.send(json("t", "queue", "id", outId()));
    if (current() != null && !paused) peer.send(current());
  }

  void clear() {
    generation++;
    disconnect();
    offers.clear();
    incoming = null;
    accepted = paused = verifying = false;
    File[] files = root.listFiles();
    if (files != null) for (File f : files) f.delete();
  }

  JSONObject state() {
    return json(
        "out",
        current(),
        "in",
        incoming,
        "sent",
        ack,
        "received",
        received,
        "paused",
        paused,
        "accepted",
        accepted,
        "verifying",
        verifying,
        "count",
        offers.size());
  }

  /** The offer that still needs a decision, or nothing. */
  String waiting() {
    return accepted ? "" : id(incoming);
  }

  void action(String op, String key) throws Exception {
    if (key.isEmpty()) return;
    if (key.equals(id(incoming)) && !verifying) {
      if (op.equals("accept") && !accepted) {
        accepted = true;
        begin();
      }
      if (op.equals("reject")) {
        peer.send(json("t", "reject", "id", key));
        forgetIn();
      }
    }
    if (key.equals(outId())) {
      if (op.equals("pause")) {
        paused = true;
        sending = false;
      }
      if (op.equals("resume") && paused) {
        paused = false;
        reconnect();
      }
      if (op.equals("cancel")) {
        peer.send(json("t", "cancel", "id", key));
        forgetOut();
      }
    }
    peer.changed();
  }

  private void forgetIn() throws Exception {
    if (output != null) output.close();
    output = null;
    incoming = null;
    received = 0;
    accepted = verifying = false;
    generation++;
    Files.deleteIfExists(new File(root, "incoming").toPath());
    Files.deleteIfExists(part().toPath());
  }

  private void forgetOut() throws Exception {
    if (input != null) input.close();
    input = null;
    String id = outId();
    offers.remove(id);
    sent = ack = 0;
    paused = sending = false;
    Files.deleteIfExists(new File(root, id + ".offer").toPath());
    Files.deleteIfExists(new File(root, id + ".data").toPath());
    reconnect();
  }

  private void begin() throws Exception {
    if (!peer.online || verifying) return;
    if (output != null) output.close();
    output = new RandomAccessFile(part(), "rw");
    received = output.length();
    long size = incoming.getLong("size");
    if (received > size) {
      output.setLength(0);
      received = 0;
    }
    if (size - received > root.getUsableSpace() - RESERVE - size) {
      accepted = false;
      output.close();
      output = null;
      peer.notice("Free up storage before accepting");
      return;
    }
    output.seek(received);
    peer.send(json("t", "ready", "id", id(incoming), "offset", received));
    if (size == received) finish();
  }

  private void finish() throws Exception {
    verifying = true;
    output.close();
    output = null;
    int gen = generation;
    JSONObject item = incoming;
    // Keep the final hash and publication off the session lock and the Android UI thread.
    File verified = new File(root, id(item) + ".verified.tmp");
    Files.move(part().toPath(), verified.toPath(), StandardCopyOption.REPLACE_EXISTING);
    peer.disk.execute(
        () -> {
          try {
            if (!hash(verified).equals(item.getString("hash")))
              throw new IOException("Integrity check failed");
            String name = item.getString("name");
            synchronized (peer) {
              if (gen != generation || item != incoming) return;
            }
            peer.host.publish(verified, name);
            synchronized (peer) {
              if (gen != generation || item != incoming) return;
              save(receipt, item);
              peer.send(json("t", "done", "id", id(item)));
              forgetIn();
              peer.notice("Received " + name);
            }
          } catch (Exception e) {
            synchronized (peer) {
              if (gen != generation) return;
              verifying = false;
              accepted = false;
              part().delete();
              received = 0;
              peer.notice("Could not save file. Check storage and retry.");
            }
          } finally {
            verified.delete();
          }
        });
  }

  private void pump() throws Exception {
    long size = current().getLong("size");
    while (sending && !paused && sent < size && sent - ack < WINDOW * CHUNK) {
      byte[] b = new byte[(int) Math.min(CHUNK, size - sent)];
      input.readFully(b);
      peer.send(json("t", "chunk", "id", outId(), "offset", sent), b);
      sent += b.length;
    }
  }

  boolean receive(Frame packet) throws Exception {
    JSONObject h = packet.h;
    String t = h.getString("t"), key = h.optString("id");
    if (t.equals("queue")) {
      if (incoming != null && !key.equals(id(incoming)) && !verifying) {
        forgetIn();
        peer.changed();
      }
      return true;
    }
    if (key.isEmpty()) return false;
    if (t.equals("offer")) {
      String name = safeName(h.getString("name"));
      long size = h.getLong("size");
      String digest = h.getString("hash");
      if (size < 0 || !digest.matches("[A-Za-z0-9_-]{43}") || !key.matches("[A-Za-z0-9_-]{43}"))
        throw new IOException("Invalid offer");
      if (receipt.exists() && key.equals(id(readMeta(receipt)))) {
        peer.send(json("t", "done", "id", key));
        return true;
      }
      if (!key.equals(id(incoming))) {
        if (verifying) throw new IOException("Busy");
        forgetIn();
        incoming = json("name", name, "size", size, "id", key, "hash", digest);
        save(new File(root, "incoming"), incoming);
        if (!peer.allowed("auto")) peer.host.offer(incoming);
      } else if (size != incoming.getLong("size") || !digest.equals(incoming.getString("hash")))
        throw new IOException("Offer changed");
      if (peer.allowed("auto")) accepted = true;
      if (accepted) begin();
    } else if (key.equals(id(incoming))) {
      if (t.equals("cancel") && !verifying) forgetIn();
      if (t.equals("chunk") && accepted && !verifying) {
        int n = packet.body.length;
        if (output == null
            || n < 1
            || n > CHUNK
            || h.getLong("offset") != received
            || n > incoming.getLong("size") - received) throw new IOException("Bad chunk");
        output.write(packet.body);
        received += n;
        peer.send(json("t", "ack", "id", key, "offset", received));
        if (received == incoming.getLong("size")) finish();
      }
    } else if (key.equals(outId())) {
      if (t.equals("ready") && !paused) {
        long pos = h.getLong("offset");
        if (pos < 0 || pos > current().getLong("size")) throw new IOException("Bad offset");
        if (input != null) input.close();
        input = new RandomAccessFile(new File(root, key + ".data"), "r");
        input.seek(pos);
        sent = ack = pos;
        sending = true;
        pump();
      }
      if (t.equals("ack") && sending) {
        long pos = h.getLong("offset");
        if (pos > sent) throw new IOException("Bad acknowledgement");
        ack = Math.max(ack, pos);
        pump();
      }
      if (t.equals("done") || t.equals("reject")) {
        String name = current().optString("name");
        forgetOut();
        peer.notice((t.equals("done") ? "Sent " : "Declined ") + name);
      }
    }
    peer.changed();
    return true;
  }
}
