package bridge;

import android.app.Activity;
import android.content.*;
import android.net.Uri;
import android.os.Bundle;
import android.widget.Toast;

/** An invisible window that sends the clipboard once, after a tile or notification tap. */
public class Clip extends Activity {
  private boolean done;

  /** The "Send to laptop" entry in Android's text selection menu. Never reads the clipboard. */
  public static final class Selection extends Clip {
    @Override
    protected void onCreate(Bundle saved) {
      super.onCreate(saved);
      send(getIntent().getCharSequenceExtra(Intent.EXTRA_PROCESS_TEXT));
      finish();
    }

    @Override
    void ready() {}
  }

  @Override
  public void onWindowFocusChanged(boolean focused) {
    super.onWindowFocusChanged(focused);
    if (!focused || done) return;
    done = true;
    ready();
    finish();
  }

  void ready() {
    ClipData clip = getSystemService(ClipboardManager.class).getPrimaryClip();
    if (clip == null || clip.getItemCount() == 0) {
      toast("Copy something first");
      return;
    }
    ClipData.Item item = clip.getItemAt(0);
    Uri uri = item.getUri();
    Hub hub = Hub.instance;
    if (item.getText() == null && uri != null && "content".equals(uri.getScheme())) {
      if (hub == null || !hub.peer.trusted()) {
        toast("Open Bridge and pair a laptop first");
        return;
      }
      ContentResolver files = getContentResolver();
      hub.peer.stage(Home.name(files, uri), () -> files.openInputStream(uri));
      toast("Sending to " + hub.peer.setting("name"));
    } else send(item.coerceToText(this));
  }

  void send(CharSequence text) {
    Hub hub = Hub.instance;
    if (hub == null || !hub.peer.online) toast("Laptop is not connected");
    else if (text == null || text.length() == 0) toast("Copy some text first");
    else if (hub.peer.clip(text.toString())) toast("Sent to " + hub.peer.setting("name"));
    else if (!hub.peer.allowed("clip") || !hub.peer.theirs("clip"))
      toast("Turn on Shared clipboard on both devices");
    else toast("Too long to send as text. Share it as a file.");
  }

  private void toast(String message) {
    Toast.makeText(this, message, Toast.LENGTH_SHORT).show();
  }
}
