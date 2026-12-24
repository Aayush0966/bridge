package bridge;

import static bridge.Wire.*;

import java.io.*;
import java.net.*;
import java.nio.file.*;
import java.security.*;
import java.util.*;
import java.util.concurrent.*;
import java.util.function.BooleanSupplier;
import javax.net.ssl.*;
import org.json.JSONObject;

public class SessionTest {
  static class Sink implements Peer.Host {
    Map<String, byte[]> saved = new ConcurrentHashMap<>();
    volatile int inputs, requests;
    volatile String copied;
    volatile boolean acceptClipboard;

    public boolean clipboard(String value) {
      if (!acceptClipboard) return false;
      copied = value;
      return true;
    }

    volatile int offers, debugging;
    volatile String clip = "", told = "";
    volatile Boolean link;

    public void changed() {}

    public void disconnected() {}

    public void attention(String a, String b) {
      told = a + "|" + b;
    }

    public void offer(JSONObject item) {
      offers++;
    }

    public void message(boolean url) {
      link = url;
    }

    public void publish(File f, String n) throws Exception {
      saved.put(n, Files.readAllBytes(f.toPath()));
    }

    public void event(JSONObject h, byte[] b) {
      if (h.optString("t").equals("input")) inputs++;
      if (h.optString("t").equals("reportRequest")) requests++;

      if (h.optString("t").equals("debug")) debugging++;
      if (h.optString("t").equals("clip"))
        clip = new String(b, java.nio.charset.StandardCharsets.UTF_8);
    }
  }

  static void check(boolean condition, String msg) {
    if (!condition) throw new AssertionError(msg);
    System.out.println("PASS " + msg);
  }

  static void await(BooleanSupplier test, String msg) throws Exception {
    for (int i = 0; i < 500; i++) {
      if (test.getAsBoolean()) {
        check(true, msg);
        return;
      }
      Thread.sleep(12);
    }
    throw new AssertionError("Timeout " + msg);
  }

  final ExecutorService pool = Executors.newCachedThreadPool();
  final Sink desk = new Sink(), mobile = new Sink();
  final Peer laptop, phone;
  final String pin;
  final KeyPair key;
  final SSLServerSocket listener;

  static void grant(Peer p, String cap, boolean value) throws Exception {
    p.action(json("op", "grant", "cap", cap, "value", value));
  }

  /** Messages arrive in order, so a later round trip proves an earlier one was handled. */
  void settle(int battery) throws Exception {
    phone.send(json("t", "battery", "value", battery));
    laptop.action(json("op", "tell", "title", "settle", "text", "" + battery));
    await(
        () -> laptop.view().optInt("battery") == battery && mobile.told.equals("settle|" + battery),
        "messages settled");
  }

  static JSONObject transfer(Peer p) {
    return p.view().getJSONObject("drops");
  }

  SessionTest(Path home) throws Exception {
    KeyStore store = KeyStore.getInstance("PKCS12");
    char[] pass = "test-pass".toCharArray();
    try (InputStream in = Files.newInputStream(home.resolve("test.p12"))) {
      store.load(in, pass);
    }
    KeyManagerFactory km = KeyManagerFactory.getInstance(KeyManagerFactory.getDefaultAlgorithm());
    km.init(store, pass);
    SSLContext ctx = SSLContext.getInstance("TLS");
    ctx.init(km.getKeyManagers(), null, null);
    pin = digest(store.getCertificate("bridge").getEncoded());
    listener =
        (SSLServerSocket)
            ctx.getServerSocketFactory().createServerSocket(0, 4, InetAddress.getLoopbackAddress());
    laptop = new Peer(desk, home.resolve("linux").toFile(), false, "Linux");
    phone = new Peer(mobile, home.resolve("android").toFile(), true, "Phone");
    key = KeyPairGenerator.getInstance("EC").generateKeyPair();
  }

  Future<?> link(String fingerprint, String ticket, KeyPair phoneKey) {
    pool.submit(
        () -> {
          try (SSLSocket socket = (SSLSocket) listener.accept()) {
            laptop.serve(socket, pin);
          } catch (Exception ignored) {
          }
        });
    return pool.submit(
        () -> {
          phone.dial(
              InetAddress.getLoopbackAddress(),
              listener.getLocalPort(),
              fingerprint,
              ticket,
              phoneKey);
          return null;
        });
  }

  void refuse(String fingerprint, String ticket, KeyPair phoneKey, String why) throws Exception {
    try {
      link(fingerprint, ticket, phoneKey).get(4, TimeUnit.SECONDS);
    } catch (ExecutionException ok) {
    }
    check(!phone.online && !laptop.online, why);
  }

  void run() throws Exception {
    for (String name :
        new String[] {"../escape", "a/b", "\\bad", ".hidden", "a\u202e.png", "a\nb"}) {
      try {
        Drops.safeName(name);
        throw new AssertionError(name);
      } catch (IOException expected) {
      }
    }
    check(true, "unsafe names rejected");
    laptop.invite();
    String ticket = laptop.ticket();
    String qr = Desktop.pairingImage("192.168.2.42", pin, ticket);
    var im =
        javax.imageio.ImageIO.read(
            new ByteArrayInputStream(Base64.getDecoder().decode(qr.split(",")[1])));
    var rgb =
        new com.google.zxing.RGBLuminanceSource(380, 380, im.getRGB(0, 0, 380, 380, null, 0, 380));
    String qrText =
        new com.google.zxing.qrcode.QRCodeReader()
            .decode(
                new com.google.zxing.BinaryBitmap(new com.google.zxing.common.HybridBinarizer(rgb)))
            .getText();
    var invitation = new JSONObject(qrText);
    check(
        pin.equals(invitation.getString("pin"))
            && ticket.equals(invitation.getString("ticket"))
            && invitation.getString("host").equals("192.168.2.42"),
        "desktop QR round trip");
    refuse(token(), ticket, key, "incorrect certificate pin");
    refuse(pin, token(), key, "incorrect QR invitation");
    link(pin, ticket, key);
    await(() -> !phone.view().optString("code").isEmpty(), "pairing challenge");
    String code = phone.view().getString("code");
    check(code.length() == 6 && laptop.view().getString("code").equals(code), "both codes match");
    laptop.action(json("op", "confirm", "code", code));
    phone.action(json("op", "confirm", "code", "000000".equals(code) ? "111111" : "000000"));
    Thread.sleep(150);
    check(!laptop.online && !phone.online, "only the phone can approve, with the right code");
    phone.action(json("op", "confirm", "code", code));
    await(() -> phone.online && laptop.online, "authenticated TLS link");
    check(
        !laptop.allowed("auto")
            && !phone.allowed("auto")
            && !laptop.allowed("autoInput")
            && !phone.allowed("clip")
            && !laptop.allowed("clip")
            && !phone.allowed("debug"),
        "automatic features wait for consent");
    grant(laptop, "clip", true);
    grant(phone, "clip", true);
    await(() -> phone.theirs("clip") && laptop.theirs("clip"), "both sides ready");
    check(laptop.allowed("music") && phone.allowed("sharing"), "ready after pairing");
    grant(laptop, "sharing", false);
    grant(laptop, "auto", false);
    grant(phone, "auto", false);
    phone.action(json("op", "share", "text", "private"));
    await(() -> phone.view().optString("note").contains("Enable"), "receiver permission required");
    laptop.action(json("op", "grant", "cap", "sharing", "value", true));
    phone.action(json("op", "share", "text", "नेपाल ⌒"));
    await(() -> laptop.view().optString("text").equals("नेपाल ⌒"), "unicode handoff");
    desk.acceptClipboard = true;
    phone.action(json("op", "share", "text", "  https://example.org/  "));
    await(
        () ->
            "  https://example.org/  ".equals(desk.copied)
                && laptop.view().optString("text").isEmpty(),
        "direct clipboard without inbox or trimming");
    laptop.action(json("op", "reportRequest"));
    await(() -> mobile.requests == 1, "phone receives diagnostics prompt");
    check(!transfer(laptop).has("in"), "no automatic report upload");
    check(
        Devices.percent("0,42") == 42
            && Devices.percent("0.16") == 16
            && Devices.percent("") == -1
            && Devices.percent("NaN") == -1,
        "unknown volume stays distinct from mute");
    phone.action(json("op", "input", "key", "click"));
    phone.send(json("t", "battery", "value", 75));
    await(() -> laptop.view().optInt("battery") == 75, "battery status");
    check(desk.inputs == 0, "input is ignored until the phone unlocks it");
    phone.action(json("op", "arm", "value", true));
    await(() -> laptop.armed() && phone.theirs("input"), "phone unlocks the trackpad");
    phone.action(json("op", "input", "key", "click"));
    await(() -> desk.inputs == 1, "trackpad input");
    laptop.action(json("op", "arm", "value", false));
    check(!laptop.armed(), "laptop stops the trackpad");
    grant(laptop, "autoInput", true);
    check(laptop.allowed("autoInput"), "laptop can opt into automatic input");
    grant(laptop, "pad", false);
    check(!laptop.allowed("autoInput"), "revoking pointer access clears automatic input");
    phone.action(json("op", "arm", "value", true));
    phone.send(json("t", "battery", "value", 74));
    await(() -> laptop.view().optInt("battery") == 74, "messages in order");
    check(!laptop.armed(), "trackpad turned off on the laptop stays off");
    grant(laptop, "pad", true);
    phone.action(json("op", "arm", "value", true));
    await(laptop::armed, "trackpad allowed again");
    byte[] data = new byte[20 * 1024 * 1024 + 123];
    new Random(41).nextBytes(data);
    phone.stage("payload.apk", () -> new ByteArrayInputStream(data));
    await(() -> transfer(laptop).has("in"), "incoming offer");
    String id = transfer(laptop).getJSONObject("in").getString("id");
    check(desk.saved.isEmpty(), "file waits for explicit acceptance");
    laptop.action(json("op", "accept", "id", id));
    while (transfer(laptop).optLong("received") == 0) Thread.sleep(1);
    phone.action(json("op", "pause", "id", id));
    Thread.sleep(90);
    long offset = transfer(laptop).optLong("received");
    check(offset > 0 && offset < data.length, "pause mid-transfer");
    phone.disconnect();
    await(() -> !laptop.online, "link loss");
    check(
        !laptop.armed() && laptop.view().optString("text").isEmpty(),
        "disconnect clears access and clipboard");
    refuse(
        pin,
        ticket,
        KeyPairGenerator.getInstance("EC").generateKeyPair(),
        "replayed invitation with another phone");
    link(pin, "", key);
    await(() -> phone.online, "reconnect by identity");
    check(transfer(laptop).optLong("received") == offset, "partial bytes retained");
    phone.action(json("op", "resume", "id", id));
    await(
        () -> desk.saved.containsKey("payload.apk") && !transfer(phone).has("out"),
        "complete after reconnect");
    check(Arrays.equals(data, desk.saved.get("payload.apk")), "byte-for-byte verified");
    laptop.stage("empty.txt", () -> new ByteArrayInputStream(new byte[0]));
    await(() -> transfer(phone).has("in"), "reverse direction");
    phone.action(json("op", "accept", "id", transfer(phone).getJSONObject("in").getString("id")));
    await(
        () -> mobile.saved.containsKey("empty.txt") && !transfer(laptop).has("out"), "empty file");
    laptop.stage("decline", () -> new ByteArrayInputStream(data));
    await(() -> transfer(phone).has("in"), "offer for decline");
    phone.action(json("op", "reject", "id", transfer(phone).getJSONObject("in").getString("id")));
    await(() -> !transfer(laptop).has("out"), "decline removes queue entry");
    phone.stage("bad.bin", () -> new ByteArrayInputStream(new byte[] {12, 34, 56}));
    await(() -> transfer(laptop).has("in"), "integrity check setup");
    String corrupt = transfer(laptop).getJSONObject("in").getString("id");
    Files.write(new File(phone.drops.root, corrupt + ".data").toPath(), new byte[] {56, 34, 12});
    laptop.action(json("op", "accept", "id", corrupt));
    await(
        () -> laptop.view().optString("note").startsWith("Could not save"),
        "corrupt transfer rejected");
    check(!desk.saved.containsKey("bad.bin"), "corrupt data never published");
    phone.action(json("op", "cancel", "id", corrupt));
    await(() -> !transfer(laptop).has("in"), "cancelled offer clears receiver");
    instant();
    laptop.action(json("op", "forget"));
    await(() -> !phone.online, "revoked live connection");
    refuse(pin, "", key, "revoked key rejected");
  }

  /** The shortcuts that skip a tap: turning one off on either device stops it. */
  void instant() throws Exception {
    check(desk.offers > 0 && mobile.offers > 0, "offers ask on both devices");
    desk.acceptClipboard = false;
    phone.action(json("op", "share", "text", "https://example.com/a"));
    await(() -> Boolean.TRUE.equals(desk.link), "shared link recognised");

    grant(phone, "clip", false);
    laptop.send(json("t", "clip"), "forced".getBytes());
    settle(41);
    check(!laptop.clip("one sided") && mobile.clip.isEmpty(), "clipboard needs both devices");
    grant(phone, "clip", true);
    await(() -> laptop.theirs("clip") && phone.theirs("clip"), "clipboard allowed again");
    String big = "नेपाल ".repeat(4000);
    check(laptop.clip(big), "clipboard sends past the header limit");
    await(() -> mobile.clip.equals(big), "laptop clipboard on the phone");
    check(phone.clip("from phone"), "phone clipboard sends");
    await(() -> desk.clip.equals("from phone"), "phone clipboard on the laptop");
    check(!laptop.clip("x".repeat(Peer.CLIP + 1)), "oversized clipboard refused");

    grant(phone, "debug", false);
    laptop.send(json("t", "debug"));
    settle(42);
    check(mobile.debugging == 0, "phone control can be turned off");
    grant(phone, "debug", true);
    await(() -> laptop.theirs("debug"), "phone control allowed again");
    laptop.action(json("op", "debug"));
    await(() -> mobile.debugging == 1, "laptop can ask for wireless debugging");

    int asked = desk.offers;
    grant(laptop, "auto", true);
    phone.stage("quick.txt", () -> new ByteArrayInputStream(new byte[] {1, 2, 3}));
    await(() -> desk.saved.containsKey("quick.txt"), "trusted file saved without a tap");
    check(desk.offers == asked, "accepted files do not ask");
    laptop.stage("careful.txt", () -> new ByteArrayInputStream(new byte[] {4}));
    await(() -> transfer(phone).has("in"), "the other device still decides for itself");
    check(!mobile.saved.containsKey("careful.txt"), "one-sided auto accept");
  }

  public static void main(String[] args) throws Exception {
    SessionTest t = new SessionTest(Path.of(args[0]));
    try {
      t.run();
    } finally {
      t.listener.close();
      t.laptop.close();
      t.phone.close();
      t.pool.shutdownNow();
    }
  }
}
