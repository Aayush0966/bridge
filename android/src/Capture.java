package bridge;

import static bridge.Wire.json;

import android.app.Activity;
import android.content.Intent;
import android.content.pm.ServiceInfo;
import android.graphics.*;
import android.hardware.Camera;
import android.hardware.display.*;
import android.media.*;
import android.media.projection.*;
import android.os.*;
import android.util.DisplayMetrics;
import android.view.Display;
import android.view.OrientationEventListener;
import java.io.*;
import java.nio.ByteBuffer;
import java.util.Comparator;

/** One visibly initiated source at a time. Keep latency bounded by dropping old frames. */
@SuppressWarnings("deprecation")
final class Capture {
  private final Hub hub;
  private final Handler main = new Handler(Looper.getMainLooper());
  private volatile boolean ended;
  String mode;
  private AudioRecord mic;
  private Camera camera;
  private OrientationEventListener orientation;
  private volatile int deviceDegrees;
  private SurfaceTexture texture;
  private MediaProjection projection;
  private VirtualDisplay display;
  private ImageReader reader;
  private HandlerThread worker;
  private long last;

  Capture(Hub hub) {
    this.hub = hub;
  }

  void start(String type, Intent data) throws Exception {
    mode = type;
    if (type.equals("mic")) {
      hub.foreground(ServiceInfo.FOREGROUND_SERVICE_TYPE_MICROPHONE, "Microphone in use");
      int min =
          AudioRecord.getMinBufferSize(
              24000, AudioFormat.CHANNEL_IN_MONO, AudioFormat.ENCODING_PCM_16BIT);
      mic =
          new AudioRecord(
              MediaRecorder.AudioSource.VOICE_COMMUNICATION,
              24000,
              AudioFormat.CHANNEL_IN_MONO,
              AudioFormat.ENCODING_PCM_16BIT,
              Math.max(8192, min * 2));
      mic.startRecording();
      new Thread(this::record, "Bridge microphone").start();
      return;
    }
    worker = new HandlerThread("Bridge frames");
    worker.start();
    Handler handler = new Handler(worker.getLooper());
    if (type.equals("camera")) {
      hub.foreground(ServiceInfo.FOREGROUND_SERVICE_TYPE_CAMERA, "Camera in use");
      handler.post(this::camera);
    } else {
      hub.foreground(ServiceInfo.FOREGROUND_SERVICE_TYPE_MEDIA_PROJECTION, "Sharing screen");
      projection =
          hub.getSystemService(MediaProjectionManager.class)
              .getMediaProjection(Activity.RESULT_OK, data);
      projection.registerCallback(
          new MediaProjection.Callback() {
            @Override
            public void onStop() {
              finish();
            }
          },
          main);
      DisplayMetrics metrics = hub.getResources().getDisplayMetrics();
      float scale = Math.min(1f, 960f / Math.max(metrics.widthPixels, metrics.heightPixels));
      int width = Math.round(metrics.widthPixels * scale),
          height = Math.round(metrics.heightPixels * scale);
      reader = ImageReader.newInstance(width, height, PixelFormat.RGBA_8888, 2);
      reader.setOnImageAvailableListener(this::screen, handler);
      display =
          projection.createVirtualDisplay(
              "Bridge",
              width,
              height,
              metrics.densityDpi,
              DisplayManager.VIRTUAL_DISPLAY_FLAG_AUTO_MIRROR,
              reader.getSurface(),
              null,
              handler);
    }
  }

  private void record() {
    try {
      while (!ended) {
        byte[] pcm = new byte[1920];
        int n = mic.read(pcm, 0, pcm.length);
        if (n <= 0) break;
        if (!ended)
          hub.peer.send(
              json("t", "audio"), n == pcm.length ? pcm : java.util.Arrays.copyOf(pcm, n));
      }
    } finally {
      finish();
    }
  }

  private synchronized void camera() {
    if (ended) return;
    try {
      Camera.CameraInfo info = new Camera.CameraInfo();
      int id = 0;
      for (int i = 0; i < Camera.getNumberOfCameras(); i++) {
        Camera.getCameraInfo(i, info);
        if (info.facing == Camera.CameraInfo.CAMERA_FACING_BACK) {
          id = i;
          break;
        }
      }
      Camera.getCameraInfo(id, info);
      camera = Camera.open(id);
      boolean front = info.facing == Camera.CameraInfo.CAMERA_FACING_FRONT;
      Display screen =
          hub.getSystemService(DisplayManager.class).getDisplay(Display.DEFAULT_DISPLAY);
      deviceDegrees = (360 - screen.getRotation() * 90) % 360;
      // Physical orientation continues to work even with Android auto-rotate locked.
      orientation =
          new OrientationEventListener(hub) {
            public void onOrientationChanged(int degrees) {
              deviceDegrees = CameraFrames.quadrant(deviceDegrees, degrees);
            }
          };
      boolean sensor = orientation.canDetectOrientation();
      if (sensor) orientation.enable();
      Camera.Parameters p = camera.getParameters();
      Camera.Size size =
          p.getSupportedPreviewSizes().stream()
              .min(Comparator.comparingInt(s -> Math.abs(s.width - 640) + Math.abs(s.height - 480)))
              .get();
      p.setPreviewSize(size.width, size.height);
      p.setPreviewFormat(ImageFormat.NV21);
      camera.setParameters(p);
      texture = new SurfaceTexture(0);
      camera.setPreviewTexture(texture);
      CameraFrames frames = new CameraFrames(size.width, size.height);
      ByteArrayOutputStream out = new ByteArrayOutputStream();
      camera.setPreviewCallback(
          (pixels, c) -> {
            if (skip()) return;
            int device = sensor ? deviceDegrees : (360 - screen.getRotation() * 90) % 360;
            int angle = CameraFrames.rotation(info.orientation, device, front);
            int w = angle % 180 == 0 ? size.width : size.height;
            int h = angle % 180 == 0 ? size.height : size.width;
            out.reset();
            if (new YuvImage(frames.orient(pixels, angle), ImageFormat.NV21, w, h, null)
                .compressToJpeg(new Rect(0, 0, w, h), 72, out)) frame(out, true);
          });
      camera.setErrorCallback((code, c) -> finish());
      camera.startPreview();
    } catch (Exception e) {
      finish();
    }
  }

  private boolean skip() {
    long time = SystemClock.elapsedRealtime();
    if (ended || time - last < 90) return true;
    last = time;
    return false;
  }

  private void frame(ByteArrayOutputStream out, boolean isCamera) {
    if (!ended && out.size() < Wire.MAX_BODY)
      hub.peer.send(json("t", "video", "camera", isCamera), out.toByteArray());
  }

  private void screen(ImageReader source) {
    try (Image im = source.acquireLatestImage()) {
      if (im == null || skip()) return;
      Image.Plane plane = im.getPlanes()[0];
      ByteBuffer buf = plane.getBuffer();
      int stride = plane.getRowStride() / 4;
      Bitmap padded = Bitmap.createBitmap(stride, im.getHeight(), Bitmap.Config.ARGB_8888);
      padded.copyPixelsFromBuffer(buf);
      Bitmap cropped = Bitmap.createBitmap(padded, 0, 0, im.getWidth(), im.getHeight());
      ByteArrayOutputStream out = new ByteArrayOutputStream();
      cropped.compress(Bitmap.CompressFormat.JPEG, 70, out);
      frame(out, false);
      if (cropped != padded) cropped.recycle();
      padded.recycle();
    } catch (Exception e) {
      finish();
    }
  }

  private void finish() {
    main.post(
        () -> {
          if (!ended) hub.stopCapture();
        });
  }

  synchronized void close() {
    ended = true;
    if (mic != null) {
      try {
        mic.stop();
      } catch (Exception ignored) {
      }
      mic.release();
    }
    if (orientation != null) orientation.disable();
    if (camera != null) {
      camera.setPreviewCallback(null);
      camera.release();
    }
    if (texture != null) texture.release();
    if (display != null) display.release();
    if (reader != null) reader.close();
    if (projection != null) projection.stop();
    if (worker != null) worker.quitSafely();
  }
}
