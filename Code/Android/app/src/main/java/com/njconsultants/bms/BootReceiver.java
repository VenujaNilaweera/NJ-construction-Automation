package com.njconsultants.bms;

import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;

/** Starts background alerts again after the phone restarts or the app is updated. */
public class BootReceiver extends BroadcastReceiver {
    @Override
    public void onReceive(Context context, Intent intent) {
        String action = intent.getAction();
        if (Intent.ACTION_BOOT_COMPLETED.equals(action) || Intent.ACTION_MY_PACKAGE_REPLACED.equals(action)) {
            try {
                MonitorService.apply(context);
            } catch (RuntimeException ignored) {
                // the system refused to start it now; opening the app starts it
            }
        }
    }
}
