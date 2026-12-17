package com.njconsultants.bms;

import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.content.Context;
import android.content.Intent;
import android.media.AudioAttributes;
import android.net.Uri;

/** Android system notifications (status bar, lock screen, sound), one channel per kind. */
final class Notifier {
    static final int MONITOR_ID = 1;
    private static final int PUMP_ID = 2;
    private static final int LINK_ID = 3;
    private static final int TEST_ID = 4;
    private static final String ALARMS = "alarms";
    private static final String WARNINGS = "warnings";
    private static final String REMINDERS = "reminders2";  // "2": has its own sound
    private static final String MONITOR = "monitor";

    private final Context context;
    private final NotificationManager manager;

    Notifier(Context context) {
        this.context = context;
        manager = context.getSystemService(NotificationManager.class);
        channel(ALARMS, "Equipment alarms", NotificationManager.IMPORTANCE_HIGH);
        channel(WARNINGS, "Connection warnings", NotificationManager.IMPORTANCE_DEFAULT);
        channel(REMINDERS, "Maintenance reminders", NotificationManager.IMPORTANCE_DEFAULT);
        manager.deleteNotificationChannel("reminders");
        channel(MONITOR, "Monitoring status", NotificationManager.IMPORTANCE_LOW);
    }

    private void channel(String id, String name, int importance) {
        NotificationChannel channel = new NotificationChannel(id, name, importance);
        if (id.equals(ALARMS)) {
            channel.enableVibration(true);
            channel.setVibrationPattern(new long[]{0, 400, 200, 400});
        }
        if (id.equals(REMINDERS)) {  // a soft bell, so it is not mistaken for an alarm
            channel.setSound(Uri.parse("android.resource://" + context.getPackageName() + "/" + R.raw.reminder),
                    new AudioAttributes.Builder().setUsage(AudioAttributes.USAGE_NOTIFICATION)
                            .setContentType(AudioAttributes.CONTENT_TYPE_SONIFICATION).build());
        }
        manager.createNotificationChannel(channel);
    }

    private Notification.Builder builder(String channel, String title, String text, String screen) {
        Intent open = new Intent(context, MainActivity.class)
                .putExtra("screen", screen)
                .addFlags(Intent.FLAG_ACTIVITY_SINGLE_TOP | Intent.FLAG_ACTIVITY_CLEAR_TOP);
        PendingIntent tap = PendingIntent.getActivity(context, screen.hashCode(), open,
                PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
        return new Notification.Builder(context, channel)
                .setSmallIcon(R.drawable.ic_stat)
                .setContentTitle(title)
                .setContentText(text)
                .setStyle(new Notification.BigTextStyle().bigText(text))
                .setContentIntent(tap)
                .setColor(0xFF5E8F00);
    }

    void pumpTrip(boolean active) {
        if (active) {
            manager.notify(PUMP_ID, builder(ALARMS, "Water pump tripped",
                    "The motor can start the moment the trip switch is reset. Switch the pump command off and isolate the power before touching the motor.", "alarms")
                    .setCategory(Notification.CATEGORY_ALARM)
                    .setVisibility(Notification.VISIBILITY_PUBLIC)
                    .setAutoCancel(true).build());
        } else {
            manager.notify(PUMP_ID, builder(WARNINGS, "Water pump back to normal",
                    "The trip alarm has cleared. The pump may be running now.", "alarms").setAutoCancel(true).build());
        }
    }

    /** An alarm worked out by the phone: id 3 = overhead tank, 4 = water sump. */
    void alarm(int id, String title, String text, boolean active) {
        if (active) {
            manager.notify(id, builder(ALARMS, title, text, "alarms")
                    .setCategory(Notification.CATEGORY_ALARM).setVisibility(Notification.VISIBILITY_PUBLIC).setAutoCancel(true).build());
        } else {
            manager.notify(id, builder(WARNINGS, title + " cleared", text, "alarms").setAutoCancel(true).build());
        }
    }

    void link(String title, String text) {
        manager.notify(LINK_ID, builder(WARNINGS, title, text.trim(), "home").setAutoCancel(true).build());
    }

    void clearLink() {
        manager.cancel(LINK_ID);
    }

    void reminder(int id, String title, String when) {
        manager.notify(id, builder(REMINDERS, "Maintenance due: " + title, when, "schedule")
                .setAutoCancel(true).build());
    }

    void test() {
        manager.notify(TEST_ID, builder(ALARMS, "Test alarm", "This is how an equipment alarm arrives.", "alarms")
                .setAutoCancel(true).build());
    }

    /** The quiet, permanent notification Android requires while monitoring in the background. */
    Notification monitoring(String text) {
        // The button opens the app, which asks first: one careless tap must not silence the alarms.
        Intent off = new Intent(context, MainActivity.class).putExtra("screen", "shutdown")
                .addFlags(Intent.FLAG_ACTIVITY_SINGLE_TOP | Intent.FLAG_ACTIVITY_CLEAR_TOP);
        PendingIntent ask = PendingIntent.getActivity(context, "shutdown".hashCode(), off,
                PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
        return builder(MONITOR, "NJ BMS is watching the building", text, "home")
                .addAction(new Notification.Action.Builder(null, "Shut down", ask).build())
                .setOngoing(true).setOnlyAlertOnce(true).setShowWhen(false).build();
    }

    void updateMonitoring(String text) {
        manager.notify(MONITOR_ID, monitoring(text));
    }

    boolean enabled() {
        return manager.areNotificationsEnabled()
                && manager.getNotificationChannel(ALARMS).getImportance() != NotificationManager.IMPORTANCE_NONE;
    }
}
