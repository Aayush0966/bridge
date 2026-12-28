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
    return new ThreadPoolExecutor(
        1,
        1,
        0,
        TimeUnit.SECONDS,
        new ArrayBlockingQueue<>(capacity),
        new ThreadPoolExecutor.DiscardOldestPolicy());
  }

  private final ExecutorService controls = executor(16),
      sound = executor(12),
      picture = executor(2);
  private volatile Process loop, audio, webcam;
  private volatile long last, unlockedUntil;
  private volatile int gen;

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
    try {
      Process p = builder(command).start();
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

  static JSONObject readMedia() {
    String result =
        player(
            "metadata",
            "--format",
            "{{status}}\t{{position}}\t{{mpris:length}}\t{{volume}}\t{{artist}}\t{{title}}");
    if (result == null) return json("t", "media");
    String[] fields = result.split("\t", 6);
    if (fields.length != 6) return json("t", "media");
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
        fields[3],
        "artist",
        fields[4],
        "title",
        fields[5]);
  }

  private void control(JSONObject h) {
    String result =
        switch (h.optString("key")) {
          case "previous", "next", "play-pause" -> player(h.optString("key"));
          case "volume" ->
              player(
                  "volume", Double.toString(Math.max(0, Math.min(100, h.optInt("value"))) / 100.0));
          case "seek" -> player("position", "" + Math.max(0, Math.min(86400, h.optInt("value"))));
          default -> null;
        };
    if (result == null) desktop.fail("Open Morphenium or an MPRIS player");
  }

  private void input(JSONObject h) {
    if (!desktop.canControl() || System.nanoTime() >= unlockedUntil) return;
    String x = "" + Math.min(240, Math.max(-240, h.optInt("x"))),
        y = "" + Math.min(240, Math.max(-240, h.optInt("y")));
    String result =
        switch (h.optString("key")) {
          case "move" -> run("wlrctl", "pointer", "move", x, y);
          case "click" -> run("wlrctl", "pointer", "click");
          case "scroll" -> run("wlrctl", "pointer", "scroll", y, x);
          case "type" -> {
            String s = h.optString("text");
            if (s.isBlank() || s.length() > 256 || s.matches("(?s).*\\p{Cntrl}.*")) yield "";
            yield run("wtype", "--", s);
          }
          default -> null;
        };
    if (result == null) desktop.fail("Check wlrctl, wtype and Wayland input permissions");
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
        loop =
            pipe(
                "pw-loopback",
                "-i",
                "media.class=Audio/Sink node.name=BridgeInput node.description=BridgeInput",
                "-o",
                "media.class=Audio/Source node.name=BridgeMicrophone"
                    + " node.description=BridgeMicrophone");
        Thread.sleep(250);
        if (gen != id) return;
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
      Process p = audio;
      if (p != null && gen == id) {
        p.getOutputStream().write(pcm);
        p.getOutputStream().flush();
      }
    } catch (Exception e) {
      if (gen == id) failure("Could not open the PipeWire microphone");
    }
  }

  private void streamVideo(byte[] jpeg, int id, boolean camera) {
    if (gen != id || jpeg.length < 4 || jpeg[0] != (byte) 255 || jpeg[1] != (byte) 216) return;
    desktop.video("data:image/jpeg;base64," + Base64.getEncoder().encodeToString(jpeg));
    String node = System.getenv("BRIDGE_CAMERA");
    if (!camera || node == null || !node.matches("/dev/video[0-9]+")) return;
    try {
      if (webcam == null)
        webcam =
            pipe(
                "ffmpeg",
                "-nostdin",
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
      Process p = webcam;
      if (p != null && gen == id) p.getOutputStream().write(jpeg);
    } catch (Exception e) {
      if (gen == id) failure("Check the virtual camera device");
    }
  }

  void handle(JSONObject msg, byte[] b) {
    int id = gen;
    switch (msg.optString("t")) {
      case "control" ->
          controls.execute(
              () -> {
                if (gen == id) control(msg);
              });
      case "input" ->
          controls.execute(
              () -> {
                if (gen == id) input(msg);
              });
      case "stop" -> stop();
      case "audio", "video" -> {
        if (!active()) desktop.changed();
        last = System.nanoTime();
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
    if (desktop.canControl()) {
      String session = System.getenv().getOrDefault("XDG_SESSION_ID", "auto");
      String locked = run("loginctl", "show-session", session, "-p", "LockedHint", "--value");
      if ("no".equals(locked)) unlockedUntil = System.nanoTime() + 1500000000L;
      else {
        unlockedUntil = 0;
        desktop.disarm();
      }
    }
  }

  synchronized void stop() {
    gen++;
    last = 0;
    unlockedUntil = 0;
    for (Process p : new Process[] {loop, audio, webcam}) if (p != null) p.destroyForcibly();
    audio = loop = webcam = null;
    desktop.changed();
  }
}
