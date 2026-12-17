package com.njconsultants.bms;

import android.app.Notification;
import android.app.Service;
import android.content.Context;
import android.content.Intent;
import android.content.pm.ServiceInfo;
import android.os.Build;
import android.os.IBinder;
import android.os.PowerManager;

/** Keeps Monitor running when the app is not on screen, so alarms still arrive. */
public class MonitorService extends Service {

    private PowerManager.WakeLock awake;  // without it the phone's sleep stops the checks

    /** Start or stop the service to match the options. */
    static void apply(Context context) {
        Store store = new Store(context);
        Intent intent = new Intent(context, MonitorService.class);
        if (store.backgroundAlerts() && store.hasConnection() && !store.shutDown()) {
            context.startForegroundService(intent);
        } else {
            context.stopService(intent);
        }
    }

    @Override
    public int onStartCommand(Intent intent, int flags, int startId) {
        Notification notification = new Notifier(this).monitoring("Starting…");
        if (Build.VERSION.SDK_INT >= 34) {
            startForeground(Notifier.MONITOR_ID, notification, ServiceInfo.FOREGROUND_SERVICE_TYPE_SPECIAL_USE);
        } else {
            startForeground(Notifier.MONITOR_ID, notification);
        }
        if (awake == null) {
            awake = getSystemService(PowerManager.class).newWakeLock(PowerManager.PARTIAL_WAKE_LOCK, "njbms:alarms");
            awake.acquire();
        }
        Monitor.get(this).setServiceOn(true);
        return START_STICKY;
    }

    @Override
    public void onDestroy() {
        Monitor.get(this).setServiceOn(false);
        if (awake != null) {
            awake.release();
            awake = null;
        }
        super.onDestroy();
    }

    @Override
    public IBinder onBind(Intent intent) {
        return null;
    }
}
