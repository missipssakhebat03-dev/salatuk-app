package com.missipssa.salatuy;

import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.os.Build;

public class BootRescheduleReceiver extends BroadcastReceiver {

    private static final String ACTION_QUICKBOOT_POWERON = "android.intent.action.QUICKBOOT_POWERON";

    @Override
    public void onReceive(Context context, Intent intent) {
        if (context == null || intent == null) return;

        String action = intent.getAction();
        boolean isBootAction = Intent.ACTION_BOOT_COMPLETED.equals(action)
                || ACTION_QUICKBOOT_POWERON.equals(action)
                || Intent.ACTION_MY_PACKAGE_REPLACED.equals(action)
                || (Build.VERSION.SDK_INT >= Build.VERSION_CODES.N
                        && Intent.ACTION_LOCKED_BOOT_COMPLETED.equals(action));
        if (!isBootAction) {
            return;
        }

        try {
            Context appContext = context.getApplicationContext();
            String savedJson = MainActivity.getPersistedAlarmsJson(appContext);
            if (savedJson != null && !savedJson.trim().isEmpty()) {
                MainActivity.scheduleDailyPrayerAlarms(appContext, savedJson);
            }
        } catch (Exception ignored) {
            // Avoid crashing during device startup if alarm scheduling is restricted
        }
    }
}