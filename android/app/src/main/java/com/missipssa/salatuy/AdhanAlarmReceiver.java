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
            wakeLock.acquire(10_000L);
        }

        try {
            // 1. Start foreground playback service so Adhan plays reliably even if app is closed
            try {
                Intent serviceIntent = new Intent(appContext, AdhanPlaybackService.class);
                serviceIntent.putExtra("adhan", prayerKey);
                serviceIntent.putExtra("time", cleanTime);
                ContextCompat.startForegroundService(appContext, serviceIntent);
            } catch (Exception ignored) {
                // Keep proceeding to launch MainActivity
            }

            // 2. Launch / bring MainActivity to front with Adhan extras
            try {
                Intent launchIntent = new Intent(appContext, MainActivity.class);
                launchIntent.addFlags(
                        Intent.FLAG_ACTIVITY_NEW_TASK
                                | Intent.FLAG_ACTIVITY_SINGLE_TOP
                                | Intent.FLAG_ACTIVITY_CLEAR_TOP
                );
                launchIntent.putExtra("adhan", prayerKey);
                launchIntent.putExtra("time", cleanTime);
                appContext.startActivity(launchIntent);
            } catch (Exception ignored) {
                // Background launch may be restricted on some Android versions
            }

            // 3. Reschedule persisted daily prayer alarms for future days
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