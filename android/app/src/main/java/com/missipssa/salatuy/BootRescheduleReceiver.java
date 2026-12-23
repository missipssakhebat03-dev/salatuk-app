package com.missipssa.salatuy;

import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.os.Build;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;

public class BootRescheduleReceiver extends BroadcastReceiver {

    private static final String ACTION_QUICKBOOT_POWERON = "android.intent.action.QUICKBOOT_POWERON";
    private static final ExecutorService EXECUTOR = Executors.newSingleThreadExecutor();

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

        final Context appContext = context.getApplicationContext();
        final PendingResult pendingResult = goAsync();

        EXECUTOR.execute(() -> {
            try {
                String savedJson = MainActivity.getPersistedAlarmsJson(appContext);
                if (savedJson != null && !savedJson.trim().isEmpty()) {
                    MainActivity.scheduleDailyPrayerAlarms(appContext, savedJson);
                    MainActivity.checkAndTriggerMissedPrayerAdhan(appContext);
                }
            } catch (Exception ignored) {
                // Avoid crashing during device startup if alarm scheduling is restricted
            } finally {
                try {
                    pendingResult.finish();
                } catch (Exception ignored) {
                }
            }
        });
    }
}