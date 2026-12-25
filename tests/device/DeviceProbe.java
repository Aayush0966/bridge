package bridge;

import static java.nio.charset.StandardCharsets.UTF_8;

import android.app.*;
import android.content.*;
import android.graphics.Bitmap;
import android.graphics.BitmapFactory;
import android.os.*;
import android.view.ViewGroup;
import android.webkit.WebView;
import com.google.zxing.*;
import com.google.zxing.common.HybridBinarizer;
import com.google.zxing.qrcode.QRCodeReader;
import java.io.ByteArrayInputStream;
import java.util.concurrent.*;
import java.util.function.BooleanSupplier;

/** Test-only APK. Never linked into the phone app. */
public final class DeviceProbe extends Instrumentation {
  private String image;
  private WebView web;

  public void onCreate(Bundle args) {
    super.onCreate(args);
    image = args.getString("invitation");
    start();
  }

  private static void await(BooleanSupplier condition, String label) throws Exception {
    for (int i = 0; i < 150; i++) {
      if (condition.getAsBoolean()) return;
      Thread.sleep(100);
    }
    throw new AssertionError(label);
  }

  private String clipboard() {
    String[] text = {""};
    runOnMainSync(
        () -> {
          ClipData clip =
              getTargetContext().getSystemService(ClipboardManager.class).getPrimaryClip();
          if (clip != null) text[0] = "" + clip.getItemAt(0).getText();
        });
    return text[0];
  }

  private Notification.Action notification(String label) {
    for (android.service.notification.StatusBarNotification shown :
        getTargetContext().getSystemService(NotificationManager.class).getActiveNotifications())
      if (shown.getNotification().actions != null)
        for (Notification.Action action : shown.getNotification().actions)
          if (label.contentEquals(action.title)) return action;
    return null;
  }

  private String js(String code) {
    CompletableFuture<String> result = new CompletableFuture<>();
    runOnMainSync(() -> web.evaluateJavascript(code, result::complete));
    try {
      return result.get(25, TimeUnit.SECONDS);
    } catch (Exception e) {
      throw new AssertionError(e);
    }
  }

  @Override
  public void onStart() {
    Bundle result = new Bundle();
    try {
      Home activity =
          (Home)
              startActivitySync(
                  new Intent(getTargetContext(), Home.class)
                      .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK));
      runOnMainSync(
          () ->
              web =
                  (WebView)
                      ((ViewGroup) activity.findViewById(android.R.id.content)).getChildAt(0));
      await(
          () ->
              Hub.instance != null
                  && "true".equals(js("!!document.querySelector('[data-go=scan]')")),
          "Android WebView startup");
      byte[] png = android.util.Base64.decode(image, android.util.Base64.DEFAULT);
      Bitmap bitmap = BitmapFactory.decodeByteArray(png, 0, png.length);
      int w = bitmap.getWidth(), h = bitmap.getHeight();
      int[] pixels = new int[w * h];
      bitmap.getPixels(pixels, 0, w, 0, 0, w, h);
      String payload =
          new QRCodeReader()
              .decode(new BinaryBitmap(new HybridBinarizer(new RGBLuminanceSource(w, h, pixels))))
              .getText();
      Hub hub = Hub.instance;
      runOnMainSync(() -> hub.invite(payload));
      await(
          () -> "true".equals(js("!!document.querySelector('[data-go=confirm]')")),
          "pairing challenge");
      js("document.querySelector('[data-go=confirm]').click()");
      await(() -> hub.peer.online, "one approval, on the phone");
      await(
          () -> "true".equals(js("!!document.querySelector('[data-go=choose]')")),
          "Android connected state");
      String navigation =
          js(
              "(() => {const go = key => document.querySelector('nav [data-go=' + key +"
                  + " ']').click();go('remote');if (!document.querySelector('[data-go=pad]') ||"
                  + " !document.querySelector('#playback small')) return false;go('settings');const"
                  + " region = document.querySelector('#scroll');region.scrollTop ="
                  + " region.scrollHeight;const ok = document.querySelector('[data-cap=sharing]')"
                  + " && document.querySelector('nav').getBoundingClientRect().bottom <="
                  + " innerHeight + 1;return ok && back() && region.scrollTop === 0 &&"
                  + " !!document.querySelector('[data-go=choose]');})()");
      if (!"true".equals(navigation)) throw new AssertionError("Phone controls and settings");
      hub.peer.action(Wire.json("op", "grant", "cap", "debug", "value", true));
      hub.peer.action(Wire.json("op", "grant", "cap", "clip", "value", true));
      hub.peer.action(Wire.json("op", "grant", "cap", "auto", "value", true));
      await(() -> hub.peer.theirs("clip"), "desktop opted into clipboard");
      hub.peer.stage(
          "smoke.txt", () -> new ByteArrayInputStream("Android to Linux".getBytes(UTF_8)));
      await(() -> hub.peer.view().optString("note").equals("Sent smoke.txt"), "send Android file");
      await(
          () -> hub.peer.view().optString("note").equals("Received reply.txt"),
          "saved to MediaStore without a tap");
      await(() -> clipboard().equals("copied on Linux"), "laptop clipboard on Android");
      // Linux sends the next file once it sees this text, so ask-first is already on by then.
      hub.peer.action(Wire.json("op", "grant", "cap", "auto", "value", false));
      if (!hub.peer.clip("copied on Android")) throw new AssertionError("Android clipboard");
      await(() -> notification("Accept") != null, "offer notification");
      notification("Accept").actionIntent.send();
      await(
          () -> hub.peer.view().optString("note").equals("Received ask.txt"),
          "accepted from the notification");
      result.putString("result", "BRIDGE_DEVICE_PASS");
      finish(-1, result);
    } catch (Throwable error) {
      error.printStackTrace();
      result.putString("error", error.toString());
      finish(0, result);
    }
  }
}
