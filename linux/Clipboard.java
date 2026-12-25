package bridge;

import static java.nio.charset.StandardCharsets.UTF_8;

import java.io.*;
import java.util.List;
import java.util.concurrent.*;
import java.util.function.Consumer;

/** Follows copied text while this laptop allows it. Entries marked as passwords stay here. */
final class Clipboard {
  private static final long ECHO = 3_000_000_000L;
  private final Consumer<String> copied;
  private final ExecutorService worker = Executors.newSingleThreadExecutor();
  private volatile Process watch;
  private volatile String last = "";
  private volatile long lastAt;

  Clipboard(Consumer<String> copied) {
    this.copied = copied;
  }

  /** Called every second with the current permission, so a crashed watcher comes back. */
  synchronized void follow(boolean on) {
    if (!on) {
      if (watch != null) watch.destroy();
      watch = null;
      return;
    }
    if (watch != null && watch.isAlive()) return;
    try {
      // The first event reports what was copied before. Only new copies leave this laptop.
      remember(read());
      Process p = Devices.builder("wl-paste", "--watch", "echo", "changed").start();
      watch = p;
      Thread t = new Thread(() -> events(p), "bridge-clipboard");
      t.setDaemon(true);
      t.start();
    } catch (IOException unavailable) {
      watch = null;
    }
  }

  private void events(Process p) {
    try (var lines = p.inputReader()) {
      while (lines.readLine() != null)
        worker.execute(
            () -> {
              if (watch != p) return;
              String text = read();
              if (text.isEmpty() || (text.equals(last) && System.nanoTime() - lastAt < ECHO))
                return;
              remember(text);
              copied.accept(text);
            });
    } catch (IOException ended) {
    }
  }

  private void remember(String text) {
    last = text;
    lastAt = System.nanoTime();
  }

  /** Text that is safe to share, or nothing. */
  private static String read() {
    String type = shareable(types());
    if (type.isEmpty()) return "";
    byte[] text = output(Peer.CLIP + 1, "wl-paste", "--no-newline", "--type", type);
    // A password copied between the two reads would otherwise slip through.
    return text.length > Peer.CLIP || shareable(types()).isEmpty() ? "" : new String(text, UTF_8);
  }

  private static String types() {
    return new String(output(16384, "wl-paste", "--list-types"), UTF_8);
  }

  /** The plain text format to ask for. Password managers mark their entries with a KDE hint. */
  static String shareable(String types) {
    List<String> offered = types.lines().toList();
    if (offered.contains("x-kde-passwordManagerHint")) return "";
    for (String type : List.of("text/plain;charset=utf-8", "text/plain", "UTF8_STRING"))
      if (offered.contains(type)) return type;
    return "";
  }

  private static byte[] output(int limit, String... command) {
    try {
      Process p = Devices.builder(command).start();
      try (InputStream in = p.getInputStream()) {
        // A hung clipboard owner must not block every later copy.
        ScheduledFuture<?> stop = TIMEOUT.schedule(p::destroyForcibly, 2, TimeUnit.SECONDS);
        byte[] data = in.readNBytes(limit);
        stop.cancel(false);
        return data;
      } finally {
        p.destroy();
      }
    } catch (IOException e) {
      return new byte[0];
    }
  }

  private static final ScheduledExecutorService TIMEOUT =
      Executors.newSingleThreadScheduledExecutor(
          r -> {
            Thread t = new Thread(r, "bridge-clipboard-timeout");
            t.setDaemon(true);
            return t;
          });

  boolean writeNow(String text) {
    remember(text);
    return store("text/plain;charset=utf-8", new ByteArrayInputStream(text.getBytes(UTF_8)));
  }

  void write(String text) {
    worker.execute(
        () -> {
          remember(text);
          store("text/plain;charset=utf-8", new ByteArrayInputStream(text.getBytes(UTF_8)));
        });
  }

  /** wl-copy stays in the background to serve the selection after its parent exits. */
  static boolean store(String mime, InputStream source) {
    try (source) {
      Process p =
          Devices.builder("wl-copy", "--type", mime)
              .redirectOutput(ProcessBuilder.Redirect.DISCARD)
              .start();
      try (OutputStream out = p.getOutputStream()) {
        source.transferTo(out);
      }
      return p.waitFor(3, TimeUnit.SECONDS) && p.exitValue() == 0;
    } catch (Exception e) {
      return false;
    }
  }
}
