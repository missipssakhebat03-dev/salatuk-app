package com.missipssa.salatuy;

import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;

public class BootRescheduleReceiver extends BroadcastReceiver {

    @Override
    public void onReceive(Context context, Intent intent) {
        if (context == null || intent == null) return;

        String action = intent.getAction();
        if (!Intent.ACTION_BOOT_COMPLETED.equals(action)) {
            return;
        }

        Context appContext = context.getApplicationContext();
        String savedJson = MainActivity.getPersistedAlarmsJson(appContext);
        if (savedJson != null && !savedJson.trim().isEmpty()) {
            MainActivity.scheduleDailyPrayerAlarms(appContext, savedJson);
        }
    }
}