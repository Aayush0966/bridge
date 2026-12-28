package bridge;

import android.service.notification.*;
import java.util.Arrays;

public final class Alerts extends NotificationListenerService {
  @Override
  public void onNotificationPosted(StatusBarNotification n) {
    Hub h = Hub.instance;
    if (h == null
        || !h.peer.online
        || !h.peer.allowed("alerts")
        || n.isOngoing()
        || n.getPackageName().equals(getPackageName())) return;
    String[] allowed = h.getSharedPreferences("device", 0).getString("apps", "").split("[,\\s]+");
    // Intentionally send only the package name, never message or OTP contents.
    if (Arrays.asList(allowed).contains(n.getPackageName()))
      h.peer.send(Wire.json("t", "alert", "app", n.getPackageName()));
  }
}
