package bridge;

import android.content.*;

/** Reconnect after a reboot or an update, unless Bridge was turned off by hand. */
public final class Wake extends BroadcastReceiver {
  @Override
  public void onReceive(Context context, Intent intent) {
    if (context.getSharedPreferences("device", 0).getBoolean("on", false))
      context.startForegroundService(new Intent(context, Hub.class));
  }
}
