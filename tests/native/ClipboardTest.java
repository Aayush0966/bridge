package bridge;

import java.nio.file.*;
import java.util.List;
import java.util.concurrent.*;

/** Runs the real clipboard follower against stand-ins for wl-copy and wl-paste on PATH. */
public class ClipboardTest {
  static Path home;

  static void copy(String types, String text) throws Exception {
    Files.writeString(home.resolve("types"), types);
    Files.writeString(home.resolve("text"), text);
    Files.writeString(home.resolve("events"), "x\n", StandardOpenOption.APPEND);
  }

  static void check(boolean ok, String what) {
    if (!ok) throw new AssertionError(what);
    System.out.println("PASS " + what);
  }

  public static void main(String[] args) throws Exception {
    home = Path.of(System.getenv("FAKE_CLIPBOARD"));
    String plain = "text/html\ntext/plain;charset=utf-8\n";
    check(Clipboard.shareable(plain).equals("text/plain;charset=utf-8"), "plain text preferred");
    check(Clipboard.shareable("image/png\ntext/uri-list\n").isEmpty(), "files and images skipped");

    Path runtime = Files.createDirectory(home.resolve("runtime"));
    check("wayland-1".equals(Devices.wayland(runtime + "", "wayland-1")), "no session yet");
    for (String name : List.of("wayland-1", "wayland-1.lock")) Files.createFile(runtime.resolve(name));
    check("wayland-1".equals(Devices.wayland(runtime + "", null)), "session started later is found");
    check("wayland-1".equals(Devices.wayland(runtime + "", "wayland-7")), "ended session replaced");

    Files.createFile(home.resolve("events"));
    copy(plain, "copied before connecting");
    BlockingQueue<String> sent = new LinkedBlockingQueue<>();
    Clipboard clipboard = new Clipboard(sent::add);
    clipboard.follow(true);
    check(sent.poll(1500, TimeUnit.MILLISECONDS) == null, "old clipboard stays here");
    copy(plain, "नेपाल");
    check("नेपाल".equals(sent.poll(5, TimeUnit.SECONDS)), "new copy is shared");
    copy(plain + "x-kde-passwordManagerHint\n", "hunter2");
    copy(plain, "after the password");
    check("after the password".equals(sent.poll(5, TimeUnit.SECONDS)), "password never leaves");
    clipboard.write("from the phone");
    Thread.sleep(600);
    check(Files.readString(home.resolve("text")).equals("from the phone"), "phone text pasted here");
    check(sent.poll(1200, TimeUnit.MILLISECONDS) == null, "phone text does not echo back");
    clipboard.follow(false);
    copy(plain, "after turning off");
    check(sent.poll(1200, TimeUnit.MILLISECONDS) == null, "turning it off stops sharing");
    System.exit(0);
  }
}
