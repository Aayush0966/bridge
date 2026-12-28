package bridge;

import static bridge.Wire.*;
import static java.nio.charset.StandardCharsets.UTF_8;

import com.google.zxing.*;
import com.google.zxing.qrcode.QRCodeWriter;
import java.awt.image.BufferedImage;
import java.io.*;
import java.net.*;
import java.nio.ByteBuffer;
import java.nio.channels.*;
import java.nio.file.*;
import java.security.*;
import java.util.*;
import java.util.concurrent.*;
import java.util.concurrent.atomic.*;
import javax.imageio.ImageIO;
import javax.net.ssl.*;
import org.json.JSONObject;

public final class Desktop implements Peer.Host {
  private final Peer peer;
  private final String pin;
  private final SSLServerSocketFactory factory;
  private final Path inbox;
  private volatile SSLServerSocket listener;
  private volatile String address = "", qr = "", invited = "", problem = "", lastFile = "";
  private volatile JSONObject playback = json();
  private final AtomicBoolean dirty = new AtomicBoolean(true);
  private final Set<SocketChannel> windows = ConcurrentHashMap.newKeySet();
  private final Set<SocketChannel> indicators = ConcurrentHashMap.newKeySet();
  private final ExecutorService workers = Executors.newCachedThreadPool();
  private final ScheduledExecutorService timers = Executors.newScheduledThreadPool(4);
  private final Semaphore slots = new Semaphore(6);
  private final Devices devices;
  private final Clipboard clipboard;
  private Process advert;
  private volatile Process prompt;
  private volatile long lastAlert;
  private final Path ipc;

  Desktop(Path dir) throws Exception {
    char[] pass = Files.readString(dir.resolve("pass")).strip().toCharArray();
    KeyStore ks = KeyStore.getInstance("PKCS12");
    try (var in = Files.newInputStream(dir.resolve("laptop.p12"))) {
      ks.load(in, pass);
    }
    pin = digest(ks.getCertificate("bridge").getEncoded());
    KeyManagerFactory km = KeyManagerFactory.getInstance(KeyManagerFactory.getDefaultAlgorithm());
    km.init(ks, pass);
    SSLContext context = SSLContext.getInstance("TLS");
    context.init(km.getKeyManagers(), null, null);
    factory = context.getServerSocketFactory();
    inbox =
        Path.of(
            System.getenv()
                .getOrDefault(
                    "BRIDGE_INBOX", System.getProperty("user.home") + "/Downloads/Bridge"));
    Files.createDirectories(inbox);
    ipc = Path.of(Objects.requireNonNull(System.getenv("XDG_RUNTIME_DIR")), "bridge.sock");
    devices = new Devices(this);
    peer =
        new Peer(this, dir.toFile(), false, System.getenv().getOrDefault("BRIDGE_NAME", "CachyOS"));
    clipboard = new Clipboard(peer::clip);
  }

  private static String localIp() throws Exception {
    String desired = System.getenv("BRIDGE_INTERFACE");
    List<NetworkInterface> all = Collections.list(NetworkInterface.getNetworkInterfaces());
    all.sort(Comparator.comparing(n -> !n.getName().startsWith("wl")));
    for (NetworkInterface n : all) {
      if (!n.isUp() || n.isLoopback()) continue;
      if (desired != null
          ? !desired.equals(n.getName())
          : !n.getName().matches("(wl|en|eth|wlan).*")) continue;
      for (InetAddress addr : Collections.list(n.getInetAddresses()))
        if (addr instanceof Inet4Address && (addr.isSiteLocalAddress() || tailnet(addr)))
          return addr.getHostAddress();
    }
    return "";
  }

  private void network() {
    try {
      String ip = localIp();
      if (ip.equals(address) && listener != null && !listener.isClosed()) return;
      if (listener != null) listener.close();
      if (advert != null) advert.destroy();
      if (!ip.equals(address)) peer.disconnect();
      address = "";
      problem = "";
      if (ip.isEmpty()) {
        problem = "Join Wi-Fi or choose a private network interface";
        changed();
        return;
      }
      SSLServerSocket server =
          (SSLServerSocket) factory.createServerSocket(PORT, 8, InetAddress.getByName(ip));
      server.setEnabledProtocols(new String[] {"TLSv1.3"});
      listener = server;
      address = ip;
      changed();
      workers.execute(() -> accept(server));
      if (!"tailscale0".equals(System.getenv("BRIDGE_INTERFACE")))
        try {
          advert =
              new ProcessBuilder(
                      "avahi-publish-service",
                      "Bridge-" + pin.substring(0, 10),
                      "_bridge._tcp",
                      "" + PORT,
                      "v=1")
                  .redirectError(ProcessBuilder.Redirect.DISCARD)
                  .start();
        } catch (IOException ignored) {
        } // QR/manual addresses still work without Avahi.
    } catch (Exception e) {
      problem = "Cannot listen on this network. Check port " + PORT;
      changed();
    }
  }

  private void accept(SSLServerSocket server) {
    try (server) {
      while (!server.isClosed()) {
        SSLSocket socket = (SSLSocket) server.accept();
        if (!(tailnet(server.getInetAddress())
                ? tailnet(socket.getInetAddress())
                : socket.getInetAddress().isSiteLocalAddress())
            || !slots.tryAcquire()) {
          socket.close();
          continue;
        }
        workers.execute(
            () -> {
              try (socket) {
                peer.serve(socket, pin);
              } catch (Exception ignored) {
              } finally {
                slots.release();
              }
            });
      }
    } catch (IOException ignored) {
    }
  }

  private String qr(String ticket) throws Exception {
    if (ticket.isEmpty() || address.isEmpty()) return "";
    if (ticket.equals(invited)) return qr;
    qr = pairingImage(address, pin, ticket);
    invited = ticket;
    return qr;
  }

  /** QR modules as rows of 0 and 1, for a terminal or the Bridge window to draw. */
  private static JSONObject matrix(String text) throws Exception {
    var code = new QRCodeWriter().encode(text, BarcodeFormat.QR_CODE, 0, 0);
    List<String> rows = new ArrayList<>();
    for (int y = 0; y < code.getHeight(); y++) {
      var row = new StringBuilder();
      for (int x = 0; x < code.getWidth(); x++) row.append(code.get(x, y) ? '1' : '0');
      rows.add(row.toString());
    }
    return json("rows", new org.json.JSONArray(rows));
  }

  static String pairingImage(String address, String pin, String ticket) throws Exception {
    String data = json("v", PROTOCOL, "pin", pin, "ticket", ticket, "host", address).toString();
    var matrix = new QRCodeWriter().encode(data, BarcodeFormat.QR_CODE, 380, 380);
    var img = new BufferedImage(380, 380, BufferedImage.TYPE_BYTE_BINARY);
    for (int y = 0; y < 380; y++)
      for (int x = 0; x < 380; x++) img.setRGB(x, y, matrix.get(x, y) ? 0 : 0xffffff);
    var bytes = new ByteArrayOutputStream();
    ImageIO.write(img, "png", bytes);
    return "data:image/png;base64," + Base64.getEncoder().encodeToString(bytes.toByteArray());
  }

  public void changed() {
    dirty.set(true);
  }

  public void attention(String title, String text) {
    workers.execute(() -> Devices.run("notify-send", "-a", "Bridge", "--", title, text));
  }

  private final AtomicLong inputRevision = new AtomicLong();
  private volatile boolean triedInput;
  private volatile String inputStatus = "";

  public boolean clipboard(String value) {
    return clipboard.writeNow(value);
  }

  public void offer(JSONObject item) {
    String id = item.optString("id");
    ask(
        "File from " + peer.setting("name"),
        item.optString("name"),
        choice -> {
          switch (choice) {
            case "accept", "reject" -> command(json("op", choice, "id", id));
            case "default" -> detach(Path.of("bridge").toAbsolutePath().toString());
            default -> {}
          }
        },
        "default=Open Bridge",
        "accept=Accept",
        "reject=Decline");
  }

  public void message(boolean link) {
    String text = peer.text();
    boolean copied = peer.allowed("clip");
    if (copied) clipboard.write(text);
    List<String> actions = new ArrayList<>(List.of("default=Copy"));
    if (!copied) actions.add("copy=Copy");
    if (link) actions.add("open=Open link");
    ask(
        "From " + peer.setting("name"),
        copied ? "Copied. Paste it anywhere." : link ? "Link" : "Text ready to copy",
        choice -> {
          // Expired or dismissed text is gone everywhere.
          if (!text.equals(peer.text())) return;
          if (choice.equals("open")) detach("xdg-open", text);
          else if (!choice.isEmpty()) clipboard.write(text);
        },
        actions.toArray(String[]::new));
  }

  interface Choice {
    void made(String action) throws Exception;
  }

  /** A notification with buttons. Desktops without them still show the text. */
  private void ask(String title, String text, Choice choice, String... actions) {
    workers.execute(
        () -> {
          List<String> cmd = new ArrayList<>(List.of("notify-send", "-a", "Bridge", "-t", "60000"));
          for (String action : actions) Collections.addAll(cmd, "-A", action);
          Collections.addAll(cmd, "--", title, text);
          try {
            Process p =
                new ProcessBuilder(cmd).redirectError(ProcessBuilder.Redirect.DISCARD).start();
            Process old = prompt;
            prompt = p;
            // Stop listening to an older prompt. Its transfer can still be handled in the window.
            if (old != null) old.destroy();
            if (!p.waitFor(5, TimeUnit.MINUTES)) {
              p.destroy();
              return;
            }
            String chosen = new String(p.getInputStream().readNBytes(64), UTF_8).strip();
            if (p.exitValue() == 0) choice.made(chosen);
            else if (prompt == p) attention(title, text);
          } catch (Exception e) {
            peer.notice("Could not complete that action");
          }
        });
  }

  /** Programs opened from here must outlive a restart of this service. */
  private static void detach(String... command) {
    List<String> cmd = new ArrayList<>(List.of("systemd-run", "--user", "--collect", "--quiet"));
    Collections.addAll(cmd, command);
    Devices.run(cmd.toArray(String[]::new));
  }

  private static String image(Path path) throws IOException {
    String mime = Files.probeContentType(path);
    return mime != null && List.of("image/png", "image/jpeg", "image/webp").contains(mime)
        ? mime
        : "";
  }

  private static boolean copyImage(Path path) throws IOException {
    String mime = image(path);
    return !mime.isEmpty() && Clipboard.store(mime, Files.newInputStream(path));
  }

  public void disconnected() {
    inputRevision.incrementAndGet();
    triedInput = false;
    devices.stop();
  }

  public void publish(File f, String name) throws Exception {
    Path path = inbox.resolve(name);
    for (int i = 1; Files.exists(path, LinkOption.NOFOLLOW_LINKS); i++)
      path = inbox.resolve(i + "-" + name);
    // CREATE_NEW prevents replacing an existing download, including a symlink.
    Path temp = Files.createTempFile(inbox, ".bridge-", ".part");
    try {
      Files.copy(f.toPath(), temp, StandardCopyOption.REPLACE_EXISTING);
      Files.move(temp, path);
    } finally {
      Files.deleteIfExists(temp);
    }
    lastFile = path.toString();
    boolean copied = peer.allowed("clip") && copyImage(path);
    attention(copied ? "Copied. Paste it anywhere." : "Saved to Bridge", name);
  }

  public void event(JSONObject msg, byte[] body) {
    switch (msg.optString("t")) {
      case "alert" -> {
        long now = System.currentTimeMillis();
        if (now - lastAlert > 1000) {
          lastAlert = now;
          attention("Phone notification", msg.optString("app").replaceAll("[^\\w.]", ""));
        }
      }
      case "ring" -> {
        if (System.currentTimeMillis() - lastAlert > 3000) {
          lastAlert = System.currentTimeMillis();
          attention("Bridge", "Your phone is ringing this laptop");
          workers.execute(() -> Devices.run("canberra-gtk-play", "-i", "phone-incoming-call"));
        }
      }
      case "clip" -> clipboard.write(new String(body, UTF_8));
      default -> devices.handle(msg, body);
    }
  }

  void fail(String message) {
    peer.notice(message);
  }

  void stopStream() {
    peer.send(json("t", "stop"));
  }

  void disarm() {
    inputRevision.incrementAndGet();
    try {
      peer.action(json("op", "arm", "value", false));
    } catch (Exception ignored) {
    }
  }

  boolean canControl() {
    return peer.armed();
  }

  void video(byte[] jpeg) {
    if (!windows.isEmpty())
      broadcast(
          windows,
          json("frame", "data:image/jpeg;base64," + Base64.getEncoder().encodeToString(jpeg)));
  }

  boolean musicAllowed() {
    return peer.online && peer.allowed("music");
  }

  private final AtomicBoolean refreshQueued = new AtomicBoolean();

  void refreshMedia() {
    if (refreshQueued.compareAndSet(false, true))
      timers.schedule(
          () -> {
            refreshQueued.set(false);
            media();
          },
          65,
          TimeUnit.MILLISECONDS);
  }

  private synchronized void media() {
    if (!peer.online || !peer.allowed("music")) {
      if (playback.has("t")) {
        playback = json();
        peer.send(json("t", "media"));
        changed();
      }
      return;
    }
    JSONObject current = Devices.readMedia();
    if (!musicAllowed() || current.similar(playback)) return;
    playback = current;
    peer.send(playback);
    changed();
  }

  private void command(JSONObject cmd) throws Exception {
    switch (cmd.optString("op")) {
      case "arm" -> {
        triedInput = true;
        if (!cmd.optBoolean("value")) disarm();
        else enableInput();
      }
      case "grant" -> {
        if ("clip".equals(cmd.optString("cap"))) {
          // Start before advertising consent. The restart timer must not undo a grant in flight.
          synchronized (clipboard) {
            if (peer.trusted()) clipboard.follow(cmd.optBoolean("value"));
            peer.action(cmd);
          }
        } else peer.action(cmd);
        if ("pad".equals(cmd.optString("cap")) && !cmd.optBoolean("value")) disarm();
        if ("autoInput".equals(cmd.optString("cap"))) {
          triedInput = false;
          if (!cmd.optBoolean("value")) disarm();
        }
        if ("music".equals(cmd.optString("cap"))) refreshMedia();
      }
      case "invite" -> {
        if (!address.isEmpty()) peer.invite();
        else peer.notice("Connect to Wi-Fi first");
      }
      case "send" -> {
        File f = new File(cmd.getString("path"));
        if (f.isDirectory()) {
          peer.enqueue(
              f.getName() + ".zip",
              dest -> {
                Path root = f.toPath();
                try (var zip = new java.util.zip.ZipOutputStream(dest);
                    var walk = Files.walk(root)) {
                  zip.setLevel(1);
                  for (Iterator<Path> it = walk.iterator(); it.hasNext(); ) {
                    Path p = it.next();
                    if (!Files.isRegularFile(p, LinkOption.NOFOLLOW_LINKS)) continue;
                    Path rel = root.relativize(p);
                    if (rel.toString().startsWith(".") || rel.toString().contains("/.")) continue;
                    for (Path segment : rel) Drops.safeName(segment.toString());
                    zip.putNextEntry(new java.util.zip.ZipEntry(rel.toString()));
                    Peer.copy(Files.newInputStream(p, LinkOption.NOFOLLOW_LINKS), zip);
                    zip.closeEntry();
                  }
                }
              });
          return;
        }
        if (!f.isFile() || !f.canRead()) throw new IOException("Choose a readable file");
        peer.stage(f.getName(), () -> new FileInputStream(f));
      }
      case "image" -> {
        if (!copyImage(Path.of(lastFile))) throw new IOException();
        peer.notice("Image copied");
      }
      case "stop" -> {
        devices.stop();
        stopStream();
      }
      case "control" -> {
        if (peer.allowed("music"))
          devices.handle(
              json("t", "control", "key", cmd.optString("key"), "value", cmd.optInt("value", -1)),
              null);
      }
      default -> peer.action(cmd);
    }
  }

  private synchronized void enableInput() throws Exception {
    if (windows.isEmpty() || !peer.online) return;
    long revision = inputRevision.get();
    boolean allowed = devices.prepareInput();
    synchronized (peer) {
      if (allowed && !windows.isEmpty() && peer.online && revision == inputRevision.get())
        peer.action(json("op", "arm", "value", true));
      else changed();
    }
  }

  private void checkDevices() {
    devices.check();
    if (!windows.isEmpty()
        && peer.online
        && !triedInput
        && peer.allowed("pad")
        && peer.allowed("autoInput")) {
      triedInput = true;
      try {
        enableInput();
      } catch (Exception ignored) {
        disarm();
      }
    }
  }

  private JSONObject snapshot() throws Exception {
    JSONObject s = peer.view();
    return s.put("vpn", "tailscale0".equals(System.getenv("BRIDGE_INTERFACE")))
        .put("address", address)
        .put("problem", problem)
        .put("qr", qr(peer.ticket()))
        .put("media", playback)
        .put("file", lastFile)
        .put("inputStatus", inputStatus)
        .put("mode", devices.source())
        .put("micReady", devices.micReady())
        .put("streaming", devices.active());
  }

  // UI clients are same-user Unix sockets. The service never exposes a browser HTTP API.
  private void broadcast(Set<SocketChannel> subscribers, JSONObject data) {
    if (subscribers.isEmpty()) return;
    byte[] bytes = (data.toString() + "\n").getBytes(UTF_8);
    for (SocketChannel c : subscribers) {
      try {
        synchronized (c) {
          ByteBuffer b = ByteBuffer.wrap(bytes);
          while (b.hasRemaining()) c.write(b);
        }
      } catch (IOException e) {
        subscribers.remove(c);
        try {
          c.close();
        } catch (IOException ignored) {
        }
      }
    }
  }

  private void ui(SocketChannel c) {
    try (c) {
      var reader = new BufferedReader(new InputStreamReader(Channels.newInputStream(c), UTF_8));
      String line;
      while ((line = reader.readLine()) != null) {
        JSONObject msg = new JSONObject(line);
        if (msg.optString("op").equals("indicator")) {
          indicators.add(c);
          changed();
          continue;
        }
        if (msg.optString("op").equals("watch")) {
          devices.session(msg);
          inputStatus = devices.inputStatus();
          windows.add(c);
          changed();
          continue;
        }
        if (msg.optString("op").equals("encode")) {
          c.write(ByteBuffer.wrap((matrix(msg.getString("text")) + "\n").getBytes(UTF_8)));
          return;
        }
        if (msg.optString("op").equals("status")) {
          JSONObject view = peer.view().put("from", peer.address());
          c.write(ByteBuffer.wrap((view.toString() + "\n").getBytes(UTF_8)));
          return;
        }
        try {
          command(msg);
        } catch (Exception e) {
          peer.notice("Could not complete that action");
        }
      }
    } catch (Exception ignored) {
    } finally {
      indicators.remove(c);
      if (windows.remove(c) && windows.isEmpty()) {
        triedInput = false;
        disarm();
      }
    }
  }

  void start() throws Exception {
    try (var channel = ServerSocketChannel.open(StandardProtocolFamily.UNIX)) {
      Files.deleteIfExists(ipc);
      channel.bind(UnixDomainSocketAddress.of(ipc));
      timers.scheduleWithFixedDelay(this::network, 0, 4, TimeUnit.SECONDS);
      timers.scheduleWithFixedDelay(this::media, 1, 2, TimeUnit.SECONDS);
      timers.scheduleWithFixedDelay(
          () -> {
            if ((!windows.isEmpty() || !indicators.isEmpty()) && dirty.getAndSet(false)) {
              try {
                if (!windows.isEmpty()) broadcast(windows, snapshot());
                if (!indicators.isEmpty()) {
                  JSONObject v = peer.view();
                  JSONObject brief = new JSONObject(v, "online", "battery", "input");
                  JSONObject drops = v.getJSONObject("drops");
                  JSONObject stats = new JSONObject(drops, "received", "sent", "accepted");
                  for (String key : List.of("in", "out"))
                    if (drops.has(key))
                      stats.put(key, json("size", drops.getJSONObject(key).getLong("size")));
                  broadcast(indicators, brief.put("drops", stats));
                }
              } catch (Exception e) {
                peer.notice("Could not display state");
              }
            }
          },
          0,
          100,
          TimeUnit.MILLISECONDS);
      timers.scheduleWithFixedDelay(this::checkDevices, 1, 1, TimeUnit.SECONDS);
      // Restart the watcher after a compositor restart, only with local consent.
      // Nothing is sent unless both devices are connected and allow it.
      timers.scheduleWithFixedDelay(
          () -> {
            synchronized (clipboard) {
              clipboard.follow(peer.trusted() && peer.allowed("clip"));
            }
          },
          0,
          1,
          TimeUnit.SECONDS);
      for (; ; ) {
        SocketChannel c = channel.accept();
        workers.execute(() -> ui(c));
      }
    }
  }

  public static void main(String[] args) throws Exception {
    try {
      new Desktop(Path.of(args[0])).start();
    } catch (Exception failure) {
      failure.printStackTrace();
      System.exit(1);
    }
  }
}
