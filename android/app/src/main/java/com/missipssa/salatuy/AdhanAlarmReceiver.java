package com.missipssa.salatuy;

import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.os.PowerManager;

public class AdhanAlarmReceiver extends BroadcastReceiver {

    @Override
    public void onReceive(Context context, Intent intent) {
        if (context == null) return;

        String prayerKey = intent != null ? intent.getStringExtra("adhan") : null;
        String prayerTime = intent != null ? intent.getStringExtra("time") : null;
        if (prayerKey == null || prayerKey.trim().isEmpty()) {
            prayerKey = "Prayer";
        }

        PowerManager pm = (PowerManager) context.getSystemService(Context.POWER_SERVICE);
        PowerManager.WakeLock wakeLock = null;
        if (pm != null) {
            wakeLock = pm.newWakeLock(
                    PowerManager.PARTIAL_WAKE_LOCK | PowerManager.ACQUIRE_CAUSES_WAKEUP,
                    "salatuy:AdhanWakeLock"
            );
            wakeLock.acquire(5000L);
        }

        try {
            Intent launchIntent = new Intent(context, MainActivity.class);
            launchIntent.addFlags(
                    Intent.FLAG_ACTIVITY_NEW_TASK
                            | Intent.FLAG_ACTIVITY_SINGLE_TOP
                            | Intent.FLAG_ACTIVITY_CLEAR_TOP
            );
            launchIntent.putExtra("adhan", prayerKey);
            if (prayerTime != null) {
                launchIntent.putExtra("time", prayerTime);
            }
            context.startActivity(launchIntent);
        } finally {
            if (wakeLock != null && wakeLock.isHeld()) {
                wakeLock.release();
            }
        }
    }
}