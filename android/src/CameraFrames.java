package bridge;

/** Rotate the callback buffer itself so both WebKit and the virtual webcam see upright pixels. */
final class CameraFrames {
  private final int width, height;
  private final byte[] rotated;

  CameraFrames(int width, int height) {
    this.width = width;
    this.height = height;
    rotated = new byte[width * height * 3 / 2];
  }

  // Keep the previous quadrant when the phone is flat or near a diagonal.
  static int quadrant(int previous, int degrees) {
    if (degrees < 0) return previous;
    int delta = Math.abs(previous - degrees);
    if (Math.min(delta, 360 - delta) < 55) return previous;
    return ((degrees + 45) / 90 * 90) % 360;
  }

  static int rotation(int sensor, int device, boolean front) {
    return (sensor + (front ? -device : device) + 360) % 360;
  }

  byte[] orient(byte[] source, int degrees) {
    if (degrees == 0) return source;
    // NV21 has a full-size Y plane followed by half-resolution interleaved VU pairs.
    rotatePlane(source, 0, width, height, 1, degrees);
    rotatePlane(source, width * height, width / 2, height / 2, 2, degrees);
    return rotated;
  }

  private void rotatePlane(byte[] src, int offset, int w, int h, int bytes, int degrees) {
    int from = offset;
    int step = (degrees == 90 ? h : degrees == 180 ? -1 : -h) * bytes;
    for (int y = 0; y < h; y++) {
      int first = degrees == 90 ? h - 1 - y : degrees == 180 ? (h - y) * w - 1 : (w - 1) * h + y;
      int to = offset + first * bytes;
      for (int x = 0; x < w; x++, to += step) {
        rotated[to] = src[from++];
        if (bytes == 2) rotated[to + 1] = src[from++];
      }
    }
  }
}
