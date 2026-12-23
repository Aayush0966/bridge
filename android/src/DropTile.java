package bridge;

import android.app.PendingIntent;
import android.content.Intent;
import android.os.Build;
import android.service.quicksettings.TileService;

/** Opens the foreground file picker flow. No background clipboard or storage reads. */
public final class DropTile extends TileService {
  static final String ACTION = "dev.lowkeybuilds.bridge.DROP";

  @Override
  @SuppressWarnings("deprecation")
  public void onClick() {
    super.onClick();
    if (isLocked()) unlockAndRun(this::open);
    else open();
  }

  private void open() {
    Intent intent =
        new Intent(this, Home.class)
            .setAction(ACTION)
            .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_SINGLE_TOP);
    if (Build.VERSION.SDK_INT >= 34)
      startActivityAndCollapse(
          PendingIntent.getActivity(this, 5, intent, PendingIntent.FLAG_IMMUTABLE));
    else startActivityAndCollapse(intent);
  }
}
