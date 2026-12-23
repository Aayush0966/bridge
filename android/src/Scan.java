package bridge;

import android.app.Activity;
import android.content.Intent;
import android.hardware.Camera;
import android.os.*;
import android.view.*;
import android.widget.*;
import com.google.zxing.*;
import com.google.zxing.common.HybridBinarizer;
import com.google.zxing.qrcode.QRCodeReader;
import java.util.Comparator;
import java.util.concurrent.*;
import java.util.concurrent.atomic.AtomicBoolean;

@SuppressWarnings("deprecation")
public final class Scan extends Activity implements SurfaceHolder.Callback {
  private Camera camera;
  private final ExecutorService decoder = Executors.newSingleThreadExecutor();
  private final AtomicBoolean busy = new AtomicBoolean();

  protected void onCreate(Bundle state) {
    super.onCreate(state);
    FrameLayout frame = new FrameLayout(this);
    SurfaceView surface = new SurfaceView(this);
    surface.getHolder().addCallback(this);
    frame.addView(surface);
    TextView tip = new TextView(this);
    tip.setText("Point at the pairing code on your laptop");
    tip.setTextSize(17);
    tip.setPadding(32, 48, 32, 48);
    tip.setGravity(Gravity.CENTER);
    tip.setBackgroundColor(0xb0001020);
    frame.addView(tip, -1, -2);
    setContentView(frame);
  }

  public void surfaceCreated(SurfaceHolder holder) {
    try {
      camera = Camera.open();
      Camera.Parameters p = camera.getParameters();
      Camera.Size size =
          p.getSupportedPreviewSizes().stream()
              .min(
                  Comparator.comparingInt(s -> Math.abs(s.width - 1280) + Math.abs(s.height - 720)))
              .get();
      p.setPreviewSize(size.width, size.height);
      if (p.getSupportedFocusModes().contains("continuous-picture"))
        p.setFocusMode("continuous-picture");
      camera.setParameters(p);
      camera.setDisplayOrientation(90);
      camera.setPreviewDisplay(holder);
      camera.setPreviewCallback(
          (pixels, c) -> {
            if (!busy.compareAndSet(false, true) || decoder.isShutdown()) return;
            decoder.execute(
                () -> {
                  try {
                    LuminanceSource l =
                        new PlanarYUVLuminanceSource(
                            pixels, size.width, size.height, 0, 0, size.width, size.height, false);
                    String value =
                        new QRCodeReader()
                            .decode(new BinaryBitmap(new HybridBinarizer(l)))
                            .getText();
                    runOnUiThread(
                        () -> {
                          setResult(RESULT_OK, new Intent().putExtra("qr", value));
                          finish();
                        });
                  } catch (Exception ignored) {
                    busy.set(false);
                  }
                });
          });
      camera.startPreview();
    } catch (Exception e) {
      Toast.makeText(this, "Camera unavailable", Toast.LENGTH_LONG).show();
      finish();
    }
  }

  public void surfaceChanged(SurfaceHolder h, int fmt, int w, int height) {}

  public void surfaceDestroyed(SurfaceHolder h) {
    if (camera != null) {
      camera.release();
      camera = null;
    }
  }

  protected void onDestroy() {
    decoder.shutdownNow();
    super.onDestroy();
  }
}
