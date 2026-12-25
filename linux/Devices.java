package bridge;

import static bridge.Wire.json;
import static java.nio.charset.StandardCharsets.UTF_8;

import java.io.*;
import java.nio.file.*;
import java.util.*;
import java.util.concurrent.*;
import org.json.JSONObject;

/** Bounded adapters. Only fixed actions and validated values cross into desktop programs. */
final class Devices {
  private final Desktop desktop;

  private static ThreadPoolExecutor executor(int capacity) {
    ThreadPoolExecutor pool =
        new ThreadPoolExecutor(
            1,
            1,
            15,
            TimeUnit.SECONDS,
            new ArrayBlockingQueue<>(capacity),
            new ThreadPoolExecutor.DiscardOldestPolicy());
    pool.allowCoreThreadTimeOut(true);
    return pool;
  }

  private final ExecutorService controls = executor(16),
      music = executor(6),
      sound = executor(6),
      picture = executor(1);
  private volatile Process loop, audio, webcam;
  private volatile long last, unlockedUntil;
  private volatile int gen;
  private volatile String source = "";
  private volatile boolean micReady;
  private volatile String wayland = System.getenv("WAYLAND_DISPLAY");
  private volatile String session = System.getenv().getOrDefault("XDG_SESSION_ID", "auto");

  String source() {
    return source;
  }

  boolean micReady() {
    return micReady;
  }

  // The service may have started before the graphical session.
  void session(JSONObject msg) {
    String socket = msg.optString("display");
    if (socket.matches("wayland-[0-9]+")) wayland = socket;
    String id = msg.optString("session");
    if (id.matches("[a-zA-Z0-9]{1,32}")) session = id;
  }

  static boolean installed(String binary) {
    for (String dir : System.getenv().getOrDefault("PATH", "").split(":"))
      if (new File(dir, binary).canExecute()) return true;
    return false;
  }

  private ProcessBuilder local(String... cmd) {
    ProcessBuilder pb = builder(cmd);
    String display = wayland(System.getenv("XDG_RUNTIME_DIR"), wayland);
    if (display != null) pb.environment().put("WAYLAND_DISPLAY", display);
    return pb;
  }

  private boolean unlocked() {
    return "no".equals(run("loginctl", "show-session", session, "-p", "LockedHint", "--value"))
        && "yes".equals(run("loginctl", "show-session", session, "-p", "Active", "--value"));
  }

  String inputStatus() {
    wayland = wayland(System.getenv("XDG_RUNTIME_DIR"), wayland);
    if (wayland == null || wayland.isBlank()) return "Open Bridge inside your Wayland session";
    if (!installed("wlrctl") && !installed("wtype"))
      return "Install wlrctl for pointer and wtype for keyboard";
    if (!installed("wlrctl")) return "Keyboard only · install wlrctl for pointer";
    if (!installed("wtype")) return "Pointer only · install wtype for keyboard";
    return "Wayland helpers installed";
  }

  boolean prepareInput() {
    wayland = wayland(System.getenv("XDG_RUNTIME_DIR"), wayland);
    if (wayland == null || wayland.isBlank() || (!installed("wlrctl") && !installed("wtype"))) {
      desktop.fail(inputStatus());
      return false;
    }
    if (!unlocked()) {
      desktop.fail("Unlock the active desktop session and check loginctl");
      return false;
    }
    unlockedUntil = System.nanoTime() + 2000000000L;
    return true;
  }

  private String waylandRun(String... command) {
    return run(local(command));
  }

  Devices(Desktop desktop) {
    this.desktop = desktop;
  }

  /** The service can start before Hyprland or outlive it, so find the running session each time. */
  static ProcessBuilder builder(String... command) {
    ProcessBuilder b = new ProcessBuilder(command).redirectError(ProcessBuilder.Redirect.DISCARD);
    String display = wayland(System.getenv("XDG_RUNTIME_DIR"), System.getenv("WAYLAND_DISPLAY"));
    if (display != null) b.environment().put("WAYLAND_DISPLAY", display);
    return b;
  }

  static String wayland(String runtime, String current) {
    if (runtime == null) return current;
    Path dir = Path.of(runtime);
    if (current != null && Files.exists(dir.resolve(current))) return current;
    try (var sockets = Files.newDirectoryStream(dir, "wayland-*[0-9]")) {
      Path newest = null;
      for (Path p : sockets)
        if (newest == null
            || Files.getLastModifiedTime(p).compareTo(Files.getLastModifiedTime(newest)) > 0)
          newest = p;
      return newest == null ? current : newest.getFileName().toString();
    } catch (IOException e) {
      return current;
    }
  }

  static String run(String... command) {
    return run(builder(command));
  }

  private static String run(ProcessBuilder builder) {
    try {
      Process p = builder.redirectError(ProcessBuilder.Redirect.DISCARD).start();
      if (!p.waitFor(1500, TimeUnit.MILLISECONDS)) {
        p.destroyForcibly();
        return null;
      }
      try (var in = p.getInputStream()) {
        return p.exitValue() == 0 ? new String(in.readNBytes(4096), UTF_8).strip() : null;
      }
    } catch (Exception e) {
      return null;
    }
  }

  private static String player(String... args) {
    List<String> c = new ArrayList<>(List.of("playerctl", "--player=morphenium,%any"));
    Collections.addAll(c, args);
    return run(c.toArray(String[]::new));
  }

  static int percent(String raw) {
    try {
      double v = Double.parseDouble(raw.replace(',', '.'));
      if (Double.isFinite(v) && v >= 0) return (int) Math.round(Math.min(1, v) * 100);
    } catch (NumberFormatException ignored) {
    }
    return -1;
  }

  static JSONObject readMedia() {
    String result =
        player(
            "metadata",
            "--format",
            "{{status}}\t{{position}}\t{{mpris:length}}\t{{volume}}\t{{artist}}\t{{title}}");
    if (result == null) return json("t", "media");
    String[] fields = result.split("\t", 6);
    if (fields.length != 6) return json("t", "media");
    int volume = percent(fields[3]);
    if (volume < 0) volume = percent(Objects.toString(player("volume"), ""));
    return json(
        "t",
        "media",
        "playing",
        fields[0].equals("Playing"),
        "pos",
        fields[1],
        "duration",
        fields[2],
        "volume",
        volume < 0 ? "" : Double.toString(volume / 100.0),
        "artist",
        fields[4],
        "title",
        fields[5]);
  }

  private void control(JSONObject h) {
    String result =
        switch (h.optString("key")) {
          case "previous", "next", "play-pause" -> player(h.optString("key"));
          case "volume" -> {
            int value = h.optInt("value", -1);
            if (value < 1 || value > 100) yield null;
            yield player("volume", String.format(Locale.ROOT, "%.2f", value / 100.0));
          }
          case "seek" -> player("position", "" + Math.max(0, Math.min(86400, h.optInt("value"))));
          default -> null;
        };
    if (result == null) desktop.fail("Open Morphenium or an MPRIS player");
    else desktop.refreshMedia();
  }

  private void input(JSONObject h) {
    if (!desktop.canControl() || System.nanoTime() >= unlockedUntil) return;
    String x = "" + Math.min(240, Math.max(-240, h.optInt("x"))),
        y = "" + Math.min(240, Math.max(-240, h.optInt("y")));
    String result =
        switch (h.optString("key")) {
          case "move" -> waylandRun("wlrctl", "pointer", "move", x, y);
          case "click" -> waylandRun("wlrctl", "pointer", "click");
          case "scroll" -> waylandRun("wlrctl", "pointer", "scroll", y, x);
          case "type" -> {
            String s = h.optString("text");
            if (s.isBlank() || s.length() > 256 || s.matches("(?s).*\\p{Cntrl}.*")) yield "";
            yield waylandRun("wtype", "--", s);
          }
          default -> null;
        };
    if (result == null) {
      String tool = "type".equals(h.optString("key")) ? "wtype" : "wlrctl";
      desktop.fail(
          installed(tool)
              ? "Wayland denied " + tool + ". Check compositor permissions."
              : "Install " + tool + " on your laptop, then try again");
      desktop.disarm();
    }
  }

  private static Process pipe(String... cmd) throws IOException {
    return new ProcessBuilder(cmd)
        .redirectOutput(ProcessBuilder.Redirect.DISCARD)
        .redirectError(ProcessBuilder.Redirect.DISCARD)
        .start();
  }

  private void streamAudio(byte[] pcm, int id) {
    if (gen != id) return;
    try {
      if (audio == null) {
        synchronized (this) {
          if (id != gen) return;
          loop =
              pipe(
                  "pw-loopback",
                  "--channels",
                  "1",
                  "-i",
                  "media.class=Audio/Sink node.name=BridgeInput node.description=BridgeInput"
                      + " priority.session=1",
                  "-o",
                  "media.class=Audio/Source node.name=BridgeMicrophone"
                      + " node.description=BridgeMicrophone");
        }
        Thread.sleep(100);
        synchronized (this) {
          if (gen != id) return;
          if (loop == null || !loop.isAlive()) throw new IOException();
          audio =
              pipe(
                  "pw-cat",
                  "--playback",
                  "--target",
                  "BridgeInput",
                  "--format",
                  "s16",
                  "--rate",
                  "24000",
                  "--channels",
                  "1",
                  "--latency",
                  "40ms",
                  "-");
        }
      }
      Process p = audio;
      if (p != null && gen == id) {
        p.getOutputStream().write(pcm);
        p.getOutputStream().flush();
        if (!micReady && loop != null && loop.isAlive() && p.isAlive() && id == gen) {
          micReady = true;
          desktop.changed();
        }
      }
    } catch (Exception e) {
      if (gen == id)
        failure("Start PipeWire and install pw-loopback and pw-cat for BridgeMicrophone");
    }
  }

  private void streamVideo(byte[] jpeg, int id, boolean camera) {
    if (gen != id || jpeg.length < 4 || jpeg[0] != (byte) 255 || jpeg[1] != (byte) 216) return;
    desktop.video(jpeg);
    String node = System.getenv("BRIDGE_CAMERA");
    if (!camera || node == null || !node.matches("/dev/video[0-9]+")) return;
    try {
      synchronized (this) {
        if (gen != id) return;
        if (webcam == null)
          webcam =
              pipe(
                  "ffmpeg",
                  "-nostdin",
                  "-probesize",
                  "32",
                  "-analyzeduration",
                  "0",
                  "-threads",
                  "1",
                  "-f",
                  "image2pipe",
                  "-vcodec",
                  "mjpeg",
                  "-i",
                  "pipe:0",
                  "-vf",
                  "scale=640:480:force_original_aspect_ratio=decrease,pad=640:480:(ow-iw)/2:(oh-ih)/2",
                  "-pix_fmt",
                  "yuv420p",
                  "-f",
                  "v4l2",
                  node);
      }
      Process p = webcam;
      if (p != null && gen == id) {
        p.getOutputStream().write(jpeg);
        p.getOutputStream().flush();
      }
    } catch (Exception e) {
      if (gen == id) failure("Check the virtual camera device");
    }
  }

  void handle(JSONObject msg, byte[] b) {
    int id = gen;
    switch (msg.optString("t")) {
      case "control" ->
          music.execute(
              () -> {
                if (gen == id && desktop.musicAllowed()) control(msg);
              });
      case "input" ->
          controls.execute(
              () -> {
                if (gen == id) input(msg);
              });
      case "stop" -> stop();
      case "audio", "video" -> {
        boolean starting = !active();
        source =
            msg.optString("t").equals("audio")
                ? "mic"
                : msg.optBoolean("camera") ? "camera" : "screen";
        last = System.nanoTime();
        if (starting) desktop.changed();
        if (msg.optString("t").equals("video"))
          picture.execute(() -> streamVideo(b, id, msg.optBoolean("camera")));
        else if (b.length <= 4096) sound.execute(() -> streamAudio(b, id));
      }
    }
  }

  boolean active() {
    return last != 0;
  }

  private void failure(String reason) {
    stop();
    desktop.stopStream();
    desktop.fail(reason);
  }

  void check() {
    if (active() && System.nanoTime() - last > 5000000000L) stop();
    Process a = audio, l = loop;
    if (micReady && (a == null || !a.isAlive() || l == null || !l.isAlive()))
      failure("PipeWire stopped. Restart the phone mic.");
    if (desktop.canControl()) {
      if (unlocked()) unlockedUntil = System.nanoTime() + 2000000000L;
      else {
        unlockedUntil = 0;
        desktop.disarm();
      }
    }
  }

  synchronized void stop() {
    gen++;
    last = 0;
    source = "";
    micReady = false;
    for (Process p : new Process[] {loop, audio, webcam}) if (p != null) p.destroyForcibly();
    audio = loop = webcam = null;
    desktop.changed();
  }
}
