package com.missipssa.salatuy;

import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.os.PowerManager;
import androidx.core.content.ContextCompat;

public class AdhanAlarmReceiver extends BroadcastReceiver {

    @Override
    public void onReceive(Context context, Intent intent) {
        if (context == null) return;

        Context appContext = context.getApplicationContext();
        String prayerKey = intent != null ? intent.getStringExtra("adhan") : null;
        String prayerTime = intent != null ? intent.getStringExtra("time") : null;

        if (prayerKey == null || prayerKey.trim().isEmpty()) {
            prayerKey = "Prayer";
        } else {
            prayerKey = prayerKey.trim();
        }
        String cleanTime = prayerTime != null ? prayerTime.trim() : "";

        PowerManager pm = (PowerManager) appContext.getSystemService(Context.POWER_SERVICE);
        PowerManager.WakeLock wakeLock = null;
        if (pm != null) {
            wakeLock = pm.newWakeLock(
                    PowerManager.PARTIAL_WAKE_LOCK,
                    "salatuy:AdhanAlarmReceiverWakeLock"
            );
            wakeLock.setReferenceCounted(false);
            wakeLock.acquire(5_000L);
        }

        try {
            // 1. Start foreground playback service (which posts full-screen intent to open MainActivity)
            try {
                Intent serviceIntent = new Intent(appContext, AdhanPlaybackService.class);
                serviceIntent.putExtra("adhan", prayerKey);
                serviceIntent.putExtra("time", cleanTime);
                ContextCompat.startForegroundService(appContext, serviceIntent);
            } catch (Exception ignored) {
                // Service start failure should not block daily alarm rescheduling
            }

            // 2. Reschedule persisted daily prayer alarms for future days
            String savedJson = MainActivity.getPersistedAlarmsJson(appContext);
            if (savedJson != null && !savedJson.isEmpty()) {
                MainActivity.scheduleDailyPrayerAlarms(appContext, savedJson);
            }
        } finally {
            if (wakeLock != null && wakeLock.isHeld()) {
                try {
                    wakeLock.release();
                } catch (Exception ignored) {
                }
            }
        }
    }
}