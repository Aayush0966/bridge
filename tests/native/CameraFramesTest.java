package bridge;

import java.util.Arrays;

public final class CameraFramesTest {
  static void check(boolean ok) {
    if (!ok) throw new AssertionError("Unexpected camera orientation");
  }

  public static void main(String[] args) {
    CameraFrames frames = new CameraFrames(4, 2);
    byte[] original = {1, 2, 3, 4, 5, 6, 7, 8, 11, 12, 21, 22};
    check(frames.orient(original, 0) == original);
    check(
        Arrays.equals(
            frames.orient(original, 90), new byte[] {5, 1, 6, 2, 7, 3, 8, 4, 11, 12, 21, 22}));
    check(
        Arrays.equals(
            frames.orient(original, 180), new byte[] {8, 7, 6, 5, 4, 3, 2, 1, 21, 22, 11, 12}));
    check(
        Arrays.equals(
            frames.orient(original, 270), new byte[] {4, 8, 3, 7, 2, 6, 1, 5, 21, 22, 11, 12}));
    check(CameraFrames.rotation(90, 270, false) == 0);
    check(CameraFrames.rotation(270, 90, true) == 180);
    check(CameraFrames.rotation(270, 0, false) == 270);
    check(CameraFrames.quadrant(90, -1) == 90);
    check(CameraFrames.quadrant(0, 310) == 0);
    check(CameraFrames.quadrant(0, 300) == 270);
    check(CameraFrames.quadrant(270, 359) == 0);
    System.out.println("PASS NV21 rotation, chroma order and orientation changes");
  }
}
