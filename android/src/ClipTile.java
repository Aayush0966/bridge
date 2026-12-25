package bridge;

import android.content.Intent;

/** One tap sends the current clipboard. Android only lets a focused window read it. */
public final class ClipTile extends DropTile {
  @Override
  Intent target() {
    return new Intent(this, Clip.class);
  }
}
