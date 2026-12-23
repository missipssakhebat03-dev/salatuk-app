package com.missipssa.salatuy;

import android.Manifest;
import android.app.AlarmManager;
import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.content.pm.PackageManager;
import android.location.LocationManager;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.os.Handler;
import android.os.Looper;
import android.os.VibrationEffect;
import android.os.Vibrator;
import android.os.VibratorManager;
import android.provider.Settings;
import android.util.Log;
import android.view.Gravity;
import android.view.View;
import android.view.ViewGroup;
import android.view.WindowManager;
import android.webkit.JavascriptInterface;
import android.webkit.WebView;
import android.widget.FrameLayout;
import androidx.activity.EdgeToEdge;
import androidx.annotation.NonNull;
import androidx.core.app.ActivityCompat;
import androidx.core.app.NotificationCompat;
import androidx.core.app.NotificationManagerCompat;
import androidx.core.content.ContextCompat;
import androidx.core.graphics.Insets;
import androidx.core.view.ViewCompat;
import androidx.core.view.WindowInsetsCompat;
import com.getcapacitor.BridgeActivity;
import com.google.android.gms.ads.AdError;
import com.google.android.gms.ads.AdListener;
import com.google.android.gms.ads.AdRequest;
import com.google.android.gms.ads.AdSize;
import com.google.android.gms.ads.AdView;
import com.google.android.gms.ads.FullScreenContentCallback;
import com.google.android.gms.ads.LoadAdError;
import com.google.android.gms.ads.MobileAds;
import com.google.android.gms.ads.rewarded.RewardedAd;
import com.google.android.gms.ads.rewarded.RewardedAdLoadCallback;
import java.util.ArrayList;
import java.util.Calendar;
import java.util.List;
import java.util.Locale;
import org.json.JSONArray;
import org.json.JSONObject;

public class MainActivity extends BridgeActivity {

    private static final String TAG = "SalatukAdMob";
    // Your AdMob App ID: ca-app-pub-4996325273016793~9019111325 (also put in AndroidManifest.xml)
    // Official Google AdMob Android Banner test ad unit ID below; replace with your real Banner Ad Unit ID (".../") for release
    private static final String ADMOB_BANNER_AD_UNIT_ID = "ca-app-pub-3940256099942544/6300978111";
    // Official Google AdMob Android Rewarded test ad unit ID below; replace with your real Rewarded Ad Unit ID for release
    private static final String ADMOB_REWARDED_AD_UNIT_ID = "ca-app-pub-3940256099942544/5224354917";

    private static final String ALARM_PREFS = "salatuk_alarm_prefs";
    private static final String KEY_ALARMS_JSON = "alarms_json";
    private static final String PREFS_NAME = "salatuk_native_prefs";
    private static final String KEY_PROMPTED_LOCATION_SETTINGS = "prompted_location_settings";
    private static final String KEY_PROMPTED_EXACT_ALARM_SETTINGS = "prompted_exact_alarm_settings";
    private static final String KEY_PROMPTED_FULL_SCREEN_INTENT = "prompted_full_screen_intent";
    private static final String KEY_LAST_TRIGGERED_PRAYER_STAMP = "last_triggered_prayer_stamp";
    private static final long MISSED_ADHAN_GRACE_WINDOW_MS = 20L * 60L * 1000L; // 20 minutes
    private static final String BRIDGE_TAG = "SalatukNativeBridgeAttached";
    private static final int FALLBACK_BOTTOM_OFFSET_DP = 88;
    private static final int BANNER_NUDGE_UP_DP = 20; // move banner higher above navbar
    private static final int MAX_ALARM_SLOTS = 12;

    private static final int REQ_STARTUP_PERMISSIONS = 3001;
    private static final String COUNTDOWN_CHANNEL_ID = "salatuk_countdown_channel";
    private static final int COUNTDOWN_NOTIFICATION_ID = 4049;

    private AdView bottomBanner;
    private RewardedAd rewardedAd;
    private boolean isLoadingRewardedAd = false;
    private String pendingPrayer = null;
    private String pendingTime = null;
    private boolean hasSlotBounds = false;
    private boolean bannerHiddenByOverlay = false;
    private double lastSlotTopCss = 0.0;
    private double lastSlotHeightCss = 0.0;
    private int cachedNavBottomInset = 0;

    private final Handler countdownHandler = new Handler(Looper.getMainLooper());
    private long lastWebViewCountdownMs = 0L;
    private final Runnable nativeCountdownTicker = new Runnable() {
        @Override
        public void run() {
            if (!isFinishing() && !isDestroyed()) {
                // Only drive countdown from persisted alarms if WebView hasn't pushed an update in the last 2.5s
                if (System.currentTimeMillis() - lastWebViewCountdownMs > 2500L) {
                    updateCountdownFromPersistedAlarms();
                }
            }
            countdownHandler.postDelayed(this, 1000L);
        }
    };

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        enableLockScreenWake();
        super.onCreate(savedInstanceState);
        EdgeToEdge.enable(this);

        createCountdownNotificationChannel();
        requestNotificationAndLocationPermissionsOnEntry();

        attachNativeBridge();
        MobileAds.initialize(this, initializationStatus -> {
            Log.d(TAG, "AdMob initialized");
            runOnUiThread(() -> {
                loadBottomBanner();
                loadRewardedAd();
            });
        });
        captureAdhanIntent(getIntent());
        scheduleBridgeAttachment();
    }

    @Override
    public void onStart() {
        super.onStart();
        scheduleBridgeAttachment();
        checkAndTriggerMissedPrayerAdhan(this);
        flushPendingAdhanToWebView();
        applyBannerLayout();
        countdownHandler.removeCallbacks(nativeCountdownTicker);
        countdownHandler.post(nativeCountdownTicker);
    }

    @Override
    public void onResume() {
        super.onResume();
        if (bottomBanner != null) {
            bottomBanner.resume();
        }
        attachNativeBridge();
        flushPendingAdhanToWebView();
        applyBannerLayout();
        if (hasLocationPermission() && isDeviceLocationEnabled()) {
            notifyWebViewLocationReady();
        }
        String savedJson = getPersistedAlarmsJson(this);
        if (savedJson != null && !savedJson.trim().isEmpty()) {
            scheduleDailyPrayerAlarms(this, savedJson);
        }
        updateCountdownFromPersistedAlarms();
    }

    @Override
    public void onPause() {
        countdownHandler.removeCallbacks(nativeCountdownTicker);
        if (bottomBanner != null) {
            bottomBanner.pause();
        }
        super.onPause();
    }

    @Override
    protected void onNewIntent(Intent intent) {
        super.onNewIntent(intent);
        setIntent(intent);
        captureAdhanIntent(intent);
        scheduleBridgeAttachment();
        flushPendingAdhanToWebView();
    }

    private boolean hasLocationPermission() {
        boolean hasFine = ContextCompat.checkSelfPermission(this, Manifest.permission.ACCESS_FINE_LOCATION)
                == PackageManager.PERMISSION_GRANTED;
        boolean hasCoarse = ContextCompat.checkSelfPermission(this, Manifest.permission.ACCESS_COARSE_LOCATION)
                == PackageManager.PERMISSION_GRANTED;
        return hasFine || hasCoarse;
    }

    private boolean isDeviceLocationEnabled() {
        LocationManager lm = (LocationManager) getSystemService(Context.LOCATION_SERVICE);
        if (lm == null) return true;
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.P) {
            return lm.isLocationEnabled();
        }
        boolean gps = false;
        boolean net = false;
        try {
            gps = lm.isProviderEnabled(LocationManager.GPS_PROVIDER);
        } catch (Exception ignored) {
        }
        try {
            net = lm.isProviderEnabled(LocationManager.NETWORK_PROVIDER);
        } catch (Exception ignored) {
        }
        return gps || net;
    }

    private void openLocationSettingsIfDisabledOnce() {
        if (isDeviceLocationEnabled()) return;
        SharedPreferences prefs = getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE);
        if (prefs.getBoolean(KEY_PROMPTED_LOCATION_SETTINGS, false)) return;
        prefs.edit().putBoolean(KEY_PROMPTED_LOCATION_SETTINGS, true).apply();
        try {
            startActivity(new Intent(Settings.ACTION_LOCATION_SOURCE_SETTINGS));
        } catch (Exception ignored) {
        }
    }

    private boolean canScheduleExactPrayerAlarms() {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.S) {
            return true;
        }
        AlarmManager alarmManager = (AlarmManager) getSystemService(Context.ALARM_SERVICE);
        return alarmManager != null && alarmManager.canScheduleExactAlarms();
    }

    private void requestExactAlarmPermissionIfNeeded(boolean forcePrompt) {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.S) return;
        if (canScheduleExactPrayerAlarms()) return;

        SharedPreferences prefs = getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE);
        if (!forcePrompt && prefs.getBoolean(KEY_PROMPTED_EXACT_ALARM_SETTINGS, false)) {
            return;
        }
        prefs.edit().putBoolean(KEY_PROMPTED_EXACT_ALARM_SETTINGS, true).apply();

        try {
            Intent intent = new Intent(Settings.ACTION_REQUEST_SCHEDULE_EXACT_ALARM);
            intent.setData(Uri.parse("package:" + getPackageName()));
            intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
            startActivity(intent);
        } catch (Exception ignored) {
        }
    }

    private boolean canUseFullScreenPrayerAlerts() {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.UPSIDE_DOWN_CAKE) {
            return true;
        }
        NotificationManager nm = (NotificationManager) getSystemService(Context.NOTIFICATION_SERVICE);
        return nm != null && nm.canUseFullScreenIntent();
    }

    private void requestFullScreenIntentPermissionIfNeeded(boolean forcePrompt) {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.UPSIDE_DOWN_CAKE) return;
        if (canUseFullScreenPrayerAlerts()) return;

        SharedPreferences prefs = getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE);
        if (!forcePrompt && prefs.getBoolean(KEY_PROMPTED_FULL_SCREEN_INTENT, false)) {
            return;
        }

        try {
            Intent intent = new Intent(Settings.ACTION_MANAGE_APP_USE_FULL_SCREEN_INTENT);
            intent.setData(Uri.fromParts("package", getPackageName(), null));
            intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
            startActivity(intent);
            prefs.edit().putBoolean(KEY_PROMPTED_FULL_SCREEN_INTENT, true).apply();
        } catch (Exception ignored) {
            try {
                Intent fallback = new Intent(Settings.ACTION_APP_NOTIFICATION_SETTINGS);
                fallback.putExtra(Settings.EXTRA_APP_PACKAGE, getPackageName());
                fallback.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
                startActivity(fallback);
                prefs.edit().putBoolean(KEY_PROMPTED_FULL_SCREEN_INTENT, true).apply();
            } catch (Exception ignoredFallback) {
            }
        }
    }

    private void notifyWebViewLocationReady() {
        if (getBridge() == null || getBridge().getWebView() == null) return;
        WebView webView = getBridge().getWebView();
        String script = "(function() {"
                + "window.dispatchEvent(new CustomEvent('salatuk:locationReady'));"
                + "})();";
        webView.post(() -> webView.evaluateJavascript(script, null));
    }

    /**
     * Requests POST_NOTIFICATIONS (Android 13+) and runtime location permission on app entry,
     * then opens exact alarm and full-screen intent settings if disabled.
     */
    private void requestNotificationAndLocationPermissionsOnEntry() {
        List<String> needed = new ArrayList<>();

        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
            if (ContextCompat.checkSelfPermission(this, Manifest.permission.POST_NOTIFICATIONS)
                    != PackageManager.PERMISSION_GRANTED) {
                needed.add(Manifest.permission.POST_NOTIFICATIONS);
            }
        }

        if (!hasLocationPermission()) {
            needed.add(Manifest.permission.ACCESS_FINE_LOCATION);
            needed.add(Manifest.permission.ACCESS_COARSE_LOCATION);
        }

        if (!needed.isEmpty()) {
            ActivityCompat.requestPermissions(
                    this,
                    needed.toArray(new String[0]),
                    REQ_STARTUP_PERMISSIONS
            );
        } else {
            openLocationSettingsIfDisabledOnce();
            requestExactAlarmPermissionIfNeeded(false);
            requestFullScreenIntentPermissionIfNeeded(false);
            updateCountdownFromPersistedAlarms();
        }
    }

    @Override
    public void onRequestPermissionsResult(int requestCode, String[] permissions, int[] grantResults) {
        super.onRequestPermissionsResult(requestCode, permissions, grantResults);
        if (requestCode == REQ_STARTUP_PERMISSIONS) {
            boolean notifGranted = Build.VERSION.SDK_INT < Build.VERSION_CODES.TIRAMISU
                    || ContextCompat.checkSelfPermission(this, Manifest.permission.POST_NOTIFICATIONS)
                    == PackageManager.PERMISSION_GRANTED;
            if (notifGranted) {
                updateCountdownFromPersistedAlarms();
            }
            if (hasLocationPermission()) {
                openLocationSettingsIfDisabledOnce();
                notifyWebViewLocationReady();
            }
            requestExactAlarmPermissionIfNeeded(false);
            requestFullScreenIntentPermissionIfNeeded(false);
        }
    }

    private void createCountdownNotificationChannel() {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            NotificationManager manager = (NotificationManager) getSystemService(Context.NOTIFICATION_SERVICE);
            if (manager == null) return;

            NotificationChannel channel = new NotificationChannel(
                    COUNTDOWN_CHANNEL_ID,
                    "الوقت المتبقي للصلاة",
                    NotificationManager.IMPORTANCE_LOW
            );
            channel.setDescription("إشعار ثابت يوضح الوقت المتبقي حتى الصلاة القادمة والأذان");
            channel.setShowBadge(false);
            channel.setLockscreenVisibility(Notification.VISIBILITY_PUBLIC);
            manager.createNotificationChannel(channel);
        }
    }

    private void updateCountdownFromPersistedAlarms() {
        String json = getPersistedAlarmsJson(this);
        if (json == null || json.trim().isEmpty()) {
            showOrUpdateCountdownNotification("الصلاة القادمة", "--:--:--");
            return;
        }

        try {
            JSONArray items = new JSONArray(json);
            long nowMs = System.currentTimeMillis();
            Calendar nowCal = Calendar.getInstance();
            nowCal.setTimeInMillis(nowMs);
            int nowSec = nowCal.get(Calendar.HOUR_OF_DAY) * 3600
                    + nowCal.get(Calendar.MINUTE) * 60
                    + nowCal.get(Calendar.SECOND);
            int daySec = 24 * 3600;

            String bestName = null;
            int bestDiffSec = Integer.MAX_VALUE;
            String fajrName = null;
            int fajrSec = -1;

            for (int i = 0; i < items.length(); i++) {
                JSONObject item = items.optJSONObject(i);
                if (item == null) continue;
                String key = item.optString("key", "").trim();
                String timeStr = item.optString("time", "").trim();
                if (key.isEmpty() || timeStr.isEmpty() || "--:--".equals(timeStr)) continue;

                String cleanTime = timeStr.split(" ")[0].trim();
                String[] parts = cleanTime.split(":");
                if (parts.length < 2) continue;

                int hour = Integer.parseInt(parts[0].trim());
                int minute = Integer.parseInt(parts[1].trim());
                int secOfDay = hour * 3600 + minute * 60;

                if ("Fajr".equals(key)) {
                    fajrName = arabicPrayerName(key);
                    fajrSec = secOfDay;
                }

                int diff = secOfDay - nowSec;
                if (diff > 0 && diff < bestDiffSec) {
                    bestDiffSec = diff;
                    bestName = arabicPrayerName(key);
                }
            }

            if (bestName == null && fajrSec >= 0) {
                bestName = fajrName != null ? fajrName : "الفجر";
                bestDiffSec = Math.max(0, (fajrSec + daySec) - nowSec);
            }

            if (bestName != null && bestDiffSec != Integer.MAX_VALUE) {
                int h = bestDiffSec / 3600;
                int m = (bestDiffSec % 3600) / 60;
                int s = bestDiffSec % 60;
                String formatted = String.format(Locale.US, "%02d:%02d:%02d", h, m, s);
                showOrUpdateCountdownNotification(bestName, formatted);
            } else {
                showOrUpdateCountdownNotification("الصلاة القادمة", "--:--:--");
            }
        } catch (Exception ignored) {
            showOrUpdateCountdownNotification("الصلاة القادمة", "--:--:--");
        }
    }

    private static String arabicPrayerName(String key) {
        switch (key) {
            case "Fajr":
                return "الفجر";
            case "Dhuhr":
                return "الظهر";
            case "Asr":
                return "العصر";
            case "Maghrib":
                return "المغرب";
            case "Isha":
                return "العشاء";
            default:
                return key;
        }
    }

    private void showOrUpdateCountdownNotification(String nextPrayerName, String timeRemainingText) {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
            if (ContextCompat.checkSelfPermission(this, Manifest.permission.POST_NOTIFICATIONS)
                    != PackageManager.PERMISSION_GRANTED) {
                return;
            }
        }

        createCountdownNotificationChannel();

        String safePrayer = (nextPrayerName == null || nextPrayerName.trim().isEmpty())
                ? "الصلاة القادمة"
                : nextPrayerName.trim();
        String safeTimeLeft = (timeRemainingText == null || timeRemainingText.trim().isEmpty())
                ? "--:--:--"
                : timeRemainingText.trim();

        Intent openIntent = new Intent(this, MainActivity.class);
        openIntent.addFlags(
                Intent.FLAG_ACTIVITY_NEW_TASK
                        | Intent.FLAG_ACTIVITY_SINGLE_TOP
                        | Intent.FLAG_ACTIVITY_CLEAR_TOP
        );

        int flags = PendingIntent.FLAG_UPDATE_CURRENT;
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) {
            flags |= PendingIntent.FLAG_IMMUTABLE;
        }
        PendingIntent openPendingIntent = PendingIntent.getActivity(this, 3099, openIntent, flags);

        Notification notification = new NotificationCompat.Builder(this, COUNTDOWN_CHANNEL_ID)
                .setSmallIcon(android.R.drawable.ic_lock_idle_alarm)
                .setContentTitle("المتبقي لصلاة " + safePrayer + " • " + safeTimeLeft)
                .setContentText("الوقت المتبقي للأذان: " + safeTimeLeft)
                .setSubText(safeTimeLeft)
                .setContentIntent(openPendingIntent)
                .setOngoing(true)
                .setOnlyAlertOnce(true)
                .setAutoCancel(false)
                .setPriority(NotificationCompat.PRIORITY_LOW)
                .setVisibility(NotificationCompat.VISIBILITY_PUBLIC)
                .build();

        try {
            NotificationManagerCompat.from(this).notify(COUNTDOWN_NOTIFICATION_ID, notification);
        } catch (SecurityException ignored) {
        }
    }

    public static void checkAndTriggerMissedPrayerAdhan(Context context) {
        if (context == null) return;
        String json = getPersistedAlarmsJson(context);
        if (json == null || json.trim().isEmpty()) return;

        try {
            JSONArray items = new JSONArray(json);
            long nowMs = System.currentTimeMillis();
            Calendar nowCal = Calendar.getInstance();
            nowCal.setTimeInMillis(nowMs);

            String todayStamp = String.format(
                    Locale.US,
                    "%04d-%02d-%02d",
                    nowCal.get(Calendar.YEAR),
                    nowCal.get(Calendar.MONTH) + 1,
                    nowCal.get(Calendar.DAY_OF_MONTH)
            );

            SharedPreferences prefs = context.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE);
            String lastStamp = prefs.getString(KEY_LAST_TRIGGERED_PRAYER_STAMP, "");

            for (int i = 0; i < items.length(); i++) {
                JSONObject item = items.optJSONObject(i);
                if (item == null) continue;

                String key = item.optString("key", "").trim();
                String timeStr = item.optString("time", "").trim();
                if (key.isEmpty() || timeStr.isEmpty() || "--:--".equals(timeStr)) continue;

                String cleanTime = timeStr.split(" ")[0].trim();
                String[] parts = cleanTime.split(":");
                if (parts.length < 2) continue;

                int hour = Integer.parseInt(parts[0].trim());
                int minute = Integer.parseInt(parts[1].trim());

                Calendar prayerCal = Calendar.getInstance();
                prayerCal.setTimeInMillis(nowMs);
                prayerCal.set(Calendar.HOUR_OF_DAY, hour);
                prayerCal.set(Calendar.MINUTE, minute);
                prayerCal.set(Calendar.SECOND, 0);
                prayerCal.set(Calendar.MILLISECOND, 0);

                long prayerMs = prayerCal.getTimeInMillis();
                long elapsedMs = nowMs - prayerMs;
                String triggerId = todayStamp + ":" + key;

                if (elapsedMs >= 0L && elapsedMs <= MISSED_ADHAN_GRACE_WINDOW_MS && !triggerId.equals(lastStamp)) {
                    prefs.edit().putString(KEY_LAST_TRIGGERED_PRAYER_STAMP, triggerId).apply();

                    Intent serviceIntent = new Intent(context, AdhanPlaybackService.class);
                    serviceIntent.putExtra("adhan", key);
                    serviceIntent.putExtra("time", timeStr);
                    ContextCompat.startForegroundService(context, serviceIntent);
                    break;
                }
            }
        } catch (Exception ignored) {
        }
    }

    private void enableLockScreenWake() {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O_MR1) {
            setShowWhenLocked(true);
            setTurnScreenOn(true);
        } else {
            getWindow().addFlags(
                    WindowManager.LayoutParams.FLAG_SHOW_WHEN_LOCKED
                            | WindowManager.LayoutParams.FLAG_TURN_SCREEN_ON
            );
        }
        getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
    }

    private void scheduleBridgeAttachment() {
        getWindow().getDecorView().post(() -> {
            attachNativeBridge();
            flushPendingAdhanToWebView();
        });
    }

    private void attachNativeBridge() {
        if (getBridge() == null || getBridge().getWebView() == null) {
            return;
        }
        WebView webView = getBridge().getWebView();
        if (BRIDGE_TAG.equals(webView.getTag())) {
            return;
        }
        webView.addJavascriptInterface(new SalatukNativeBridge(), "SalatukNative");
        webView.setTag(BRIDGE_TAG);
    }

    private void captureAdhanIntent(Intent intent) {
        if (intent == null) return;

        String prayer = intent.getStringExtra("adhan");
        String time = intent.getStringExtra("time");

        Uri data = intent.getData();
        if ((prayer == null || prayer.trim().isEmpty()) && data != null) {
            prayer = data.getQueryParameter("adhan");
            if (time == null || time.trim().isEmpty()) {
                time = data.getQueryParameter("time");
            }
        }

        if (prayer != null && !prayer.trim().isEmpty()) {
            pendingPrayer = prayer.trim();
            pendingTime = time != null ? time.trim() : "";
        }
    }

    private void flushPendingAdhanToWebView() {
        if (pendingPrayer == null || pendingPrayer.isEmpty()) return;
        if (getBridge() == null || getBridge().getWebView() == null) return;

        final String prayerVal = pendingPrayer;
        final String timeVal = pendingTime != null ? pendingTime : "";

        WebView webView = getBridge().getWebView();
        String jsEscapedPrayer = JSONObject.quote(prayerVal);
        String jsEscapedTime = JSONObject.quote(timeVal);

        String script = "(function() {"
                + "window.dispatchEvent(new CustomEvent('salatuk:openAdhan', {"
                + "  detail: { prayerKey: " + jsEscapedPrayer + ", time: " + jsEscapedTime + " }"
                + "}));"
                + "try {"
                + "  const url = new URL(window.location.href);"
                + "  url.searchParams.delete('adhan');"
                + "  url.searchParams.delete('time');"
                + "  window.history.replaceState({}, '', url.toString());"
                + "} catch (e) {}"
                + "})();";

        webView.post(() -> {
            webView.evaluateJavascript(script, null);
            pendingPrayer = null;
            pendingTime = null;
        });
    }

    private void stopNativeAdhanService() {
        try {
            Intent stopIntent = new Intent(getApplicationContext(), AdhanPlaybackService.class);
            stopIntent.setAction(AdhanPlaybackService.ACTION_STOP_ADHAN);
            getApplicationContext().startService(stopIntent);
        } catch (Exception ignored) {
        }
    }

    private void triggerNativeVibration(int milliseconds) {
        int safeMs = Math.max(15, Math.min(250, milliseconds));
        try {
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
                VibratorManager vm = (VibratorManager) getSystemService(Context.VIBRATOR_MANAGER_SERVICE);
                if (vm != null && vm.getDefaultVibrator() != null) {
                    vm.getDefaultVibrator().vibrate(
                            VibrationEffect.createOneShot(safeMs, VibrationEffect.DEFAULT_AMPLITUDE)
                    );
                    return;
                }
            }
            @SuppressWarnings("deprecation")
            Vibrator vib = (Vibrator) getSystemService(Context.VIBRATOR_SERVICE);
            if (vib != null && vib.hasVibrator()) {
                if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
                    vib.vibrate(VibrationEffect.createOneShot(safeMs, VibrationEffect.DEFAULT_AMPLITUDE));
                } else {
                    @SuppressWarnings("deprecation")
                    long ignored = safeMs;
                    vib.vibrate(safeMs);
                }
            }
        } catch (Exception ignored) {
        }
    }

    private static int prayerBaseRequestCode(String key) {
        switch (key) {
            case "Fajr":
                return 1100;
            case "Dhuhr":
                return 1200;
            case "Asr":
                return 1300;
            case "Maghrib":
                return 1400;
            case "Isha":
                return 1500;
            default:
                return 1900;
        }
    }

    private static void cancelPrayerAlarmSlots(Context context, AlarmManager alarmManager, String key) {
        int base = prayerBaseRequestCode(key);
        int flags = PendingIntent.FLAG_NO_CREATE;
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) {
            flags |= PendingIntent.FLAG_IMMUTABLE;
        }
        for (int i = 0; i < MAX_ALARM_SLOTS; i++) {
            Intent intent = new Intent(context, AdhanAlarmReceiver.class);
            PendingIntent existing = PendingIntent.getBroadcast(context, base + i, intent, flags);
            if (existing != null) {
                alarmManager.cancel(existing);
                existing.cancel();
            }
        }
    }

    public static void persistAlarmsJson(Context context, String jsonPayload) {
        if (context == null || jsonPayload == null) return;
        SharedPreferences prefs = context.getSharedPreferences(ALARM_PREFS, Context.MODE_PRIVATE);
        prefs.edit().putString(KEY_ALARMS_JSON, jsonPayload).apply();
    }

    public static String getPersistedAlarmsJson(Context context) {
        if (context == null) return null;
        SharedPreferences prefs = context.getSharedPreferences(ALARM_PREFS, Context.MODE_PRIVATE);
        return prefs.getString(KEY_ALARMS_JSON, null);
    }

    public static void scheduleDailyPrayerAlarms(Context context, String jsonPayload) {
        if (context == null || jsonPayload == null || jsonPayload.trim().isEmpty()) return;

        persistAlarmsJson(context, jsonPayload);

        AlarmManager alarmManager = (AlarmManager) context.getSystemService(Context.ALARM_SERVICE);
        if (alarmManager == null) return;

        boolean canExact = Build.VERSION.SDK_INT < Build.VERSION_CODES.S
                || alarmManager.canScheduleExactAlarms();

        try {
            JSONArray items = new JSONArray(jsonPayload);
            long nowMs = System.currentTimeMillis();

            String[] trackedKeys = new String[] {"Fajr", "Dhuhr", "Asr", "Maghrib", "Isha"};
            for (String k : trackedKeys) {
                cancelPrayerAlarmSlots(context, alarmManager, k);
            }

            for (int i = 0; i < items.length(); i++) {
                JSONObject item = items.optJSONObject(i);
                if (item == null) continue;

                String key = item.optString("key", "").trim();
                String timeStr = item.optString("time", "").trim();
                if (key.isEmpty() || timeStr.isEmpty() || "--:--".equals(timeStr)) continue;

                String cleanTime = timeStr.split(" ")[0].trim();
                String[] parts = cleanTime.split(":");
                if (parts.length < 2) continue;

                int hour = Integer.parseInt(parts[0].trim());
                int minute = Integer.parseInt(parts[1].trim());

                Calendar cal = Calendar.getInstance();
                cal.setTimeInMillis(nowMs);
                cal.set(Calendar.HOUR_OF_DAY, hour);
                cal.set(Calendar.MINUTE, minute);
                cal.set(Calendar.SECOND, 0);
                cal.set(Calendar.MILLISECOND, 0);

                if (cal.getTimeInMillis() <= nowMs) {
                    cal.add(Calendar.DAY_OF_YEAR, 1);
                }

                Intent alarmIntent = new Intent(context, AdhanAlarmReceiver.class);
                alarmIntent.putExtra("adhan", key);
                alarmIntent.putExtra("time", timeStr);

                int requestCode = prayerBaseRequestCode(key) + i;
                int flags = PendingIntent.FLAG_UPDATE_CURRENT;
                if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) {
                    flags |= PendingIntent.FLAG_IMMUTABLE;
                }

                PendingIntent pendingIntent = PendingIntent.getBroadcast(
                        context,
                        requestCode,
                        alarmIntent,
                        flags
                );

                try {
                    if (canExact && Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) {
                        alarmManager.setExactAndAllowWhileIdle(
                                AlarmManager.RTC_WAKEUP,
                                cal.getTimeInMillis(),
                                pendingIntent
                        );
                    } else if (canExact) {
                        alarmManager.setExact(
                                AlarmManager.RTC_WAKEUP,
                                cal.getTimeInMillis(),
                                pendingIntent
                        );
                    } else if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) {
                        alarmManager.setAndAllowWhileIdle(
                                AlarmManager.RTC_WAKEUP,
                                cal.getTimeInMillis(),
                                pendingIntent
                        );
                    }
                } catch (SecurityException ignored) {
                    // Exact alarm permission not granted by user
                }
            }
        } catch (Exception ignored) {
            // تجاهل أخطاء جدولة المنبهات
        }
    }

    private void loadRewardedAd() {
        if (isFinishing() || isDestroyed() || isLoadingRewardedAd || rewardedAd != null) {
            return;
        }
        isLoadingRewardedAd = true;
        AdRequest adRequest = new AdRequest.Builder().build();
        RewardedAd.load(
                this,
                ADMOB_REWARDED_AD_UNIT_ID,
                adRequest,
                new RewardedAdLoadCallback() {
                    @Override
                    public void onAdLoaded(@NonNull RewardedAd ad) {
                        isLoadingRewardedAd = false;
                        rewardedAd = ad;
                        dispatchRewardedEvent("loaded", false);
                    }

                    @Override
                    public void onAdFailedToLoad(@NonNull LoadAdError error) {
                        isLoadingRewardedAd = false;
                        rewardedAd = null;
                        dispatchRewardedEvent("failed", false);
                    }
                }
        );
    }

    private void showRewardedAdFromBridge() {
        if (isFinishing() || isDestroyed()) return;
        if (rewardedAd == null) {
            loadRewardedAd();
            dispatchRewardedEvent("unavailable", false);
            return;
        }

        final boolean[] earnedReward = new boolean[] { false };
        RewardedAd adToShow = rewardedAd;
        rewardedAd = null;

        adToShow.setFullScreenContentCallback(new FullScreenContentCallback() {
            @Override
            public void onAdDismissedFullScreenContent() {
                dispatchRewardedEvent("closed", earnedReward[0]);
                loadRewardedAd();
            }

            @Override
            public void onAdFailedToShowFullScreenContent(@NonNull AdError adError) {
                dispatchRewardedEvent("failed", false);
                loadRewardedAd();
            }
        });

        adToShow.show(this, rewardItem -> earnedReward[0] = true);
    }

    private void dispatchRewardedEvent(String status, boolean rewarded) {
        if (getBridge() == null || getBridge().getWebView() == null) return;
        WebView webView = getBridge().getWebView();
        String jsStatus = JSONObject.quote(status);
        String script = "(function() {"
                + "window.dispatchEvent(new CustomEvent('salatuk:rewardedAd', {"
                + "  detail: { status: " + jsStatus + ", rewarded: " + rewarded + " }"
                + "}));"
                + "})();";
        webView.post(() -> webView.evaluateJavascript(script, null));
    }

    public class SalatukNativeBridge {
        @JavascriptInterface
        public void syncPrayerAlarms(String alarmsJson) {
            runOnUiThread(() -> {
                requestExactAlarmPermissionIfNeeded(false);
                scheduleDailyPrayerAlarms(MainActivity.this, alarmsJson);
                updateCountdownFromPersistedAlarms();
            });
        }

        @JavascriptInterface
        public void requestExactAlarmPermission() {
            runOnUiThread(() -> requestExactAlarmPermissionIfNeeded(true));
        }

        @JavascriptInterface
        public void requestFullScreenIntentPermission() {
            runOnUiThread(() -> requestFullScreenIntentPermissionIfNeeded(true));
        }

        @JavascriptInterface
        public void stopAdhan() {
            runOnUiThread(MainActivity.this::stopNativeAdhanService);
        }

        @JavascriptInterface
        public void vibrate(int milliseconds) {
            runOnUiThread(() -> triggerNativeVibration(milliseconds));
        }

        @JavascriptInterface
        public void setBannerSlotBounds(double topCss, double heightCss, double widthCss) {
            if (heightCss <= 0 || widthCss <= 0) return;
            runOnUiThread(() -> {
                hasSlotBounds = true;
                lastSlotTopCss = topCss;
                lastSlotHeightCss = heightCss;
                applyBannerLayout();
            });
        }

        @JavascriptInterface
        public void setBannerVisible(boolean visible) {
            runOnUiThread(() -> {
                bannerHiddenByOverlay = !visible;
                if (bottomBanner != null) {
                    bottomBanner.setVisibility(visible ? View.VISIBLE : View.GONE);
                    if (visible) {
                        applyBannerLayout();
                    }
                }
            });
        }

        @JavascriptInterface
        public void updateSalatCountdown(String nextPrayerName, String timeLeftText) {
            runOnUiThread(() -> {
                lastWebViewCountdownMs = System.currentTimeMillis();
                showOrUpdateCountdownNotification(nextPrayerName, timeLeftText);
            });
        }

        @JavascriptInterface
        public void loadRewardedAd() {
            runOnUiThread(MainActivity.this::loadRewardedAd);
        }

        @JavascriptInterface
        public void showRewardedAd() {
            runOnUiThread(MainActivity.this::showRewardedAdFromBridge);
        }
    }

    private void applyBannerLayout() {
        if (bottomBanner == null || isFinishing() || isDestroyed()) {
            return;
        }

        bottomBanner.setVisibility(bannerHiddenByOverlay ? View.GONE : View.VISIBLE);

        FrameLayout.LayoutParams lp = (FrameLayout.LayoutParams) bottomBanner.getLayoutParams();
        if (lp == null) {
            lp = new FrameLayout.LayoutParams(
                    ViewGroup.LayoutParams.WRAP_CONTENT,
                    ViewGroup.LayoutParams.WRAP_CONTENT
            );
        }

        if (hasSlotBounds && getBridge() != null && getBridge().getWebView() != null && !bannerHiddenByOverlay) {
            WebView webView = getBridge().getWebView();
            float density = getResources().getDisplayMetrics().density;

            int[] webLoc = new int[2];
            webView.getLocationOnScreen(webLoc);

            int slotTopPx = webLoc[1] + Math.round((float) (lastSlotTopCss * density));
            int slotHeightPx = Math.max(dpToPx(44), Math.round((float) (lastSlotHeightCss * density)));
            int bannerHeightPx = bottomBanner.getHeight() > 0 ? bottomBanner.getHeight() : dpToPx(50);

            int centeredTopPx = slotTopPx + Math.max(0, (slotHeightPx - bannerHeightPx) / 2) - dpToPx(BANNER_NUDGE_UP_DP);
            lp.gravity = Gravity.TOP | Gravity.CENTER_HORIZONTAL;
            lp.topMargin = Math.max(0, centeredTopPx);
            lp.bottomMargin = 0;
        } else {
            lp.gravity = Gravity.BOTTOM | Gravity.CENTER_HORIZONTAL;
            lp.topMargin = 0;
            lp.bottomMargin = dpToPx(FALLBACK_BOTTOM_OFFSET_DP) + cachedNavBottomInset;
        }

        bottomBanner.setLayoutParams(lp);
        bottomBanner.bringToFront();
        bottomBanner.requestLayout();
    }

    private void loadBottomBanner() {
        if (bottomBanner != null || isFinishing() || isDestroyed()) {
            return;
        }

        bottomBanner = new AdView(this);
        bottomBanner.setAdUnitId(ADMOB_BANNER_AD_UNIT_ID);
        bottomBanner.setAdSize(AdSize.BANNER);
        bottomBanner.setAdListener(new AdListener() {
            @Override
            public void onAdLoaded() {
                Log.d(TAG, "Banner ad loaded");
                bottomBanner.post(MainActivity.this::applyBannerLayout);
            }

            @Override
            public void onAdImpression() {
                Log.d(TAG, "Banner ad impression recorded");
                bottomBanner.post(MainActivity.this::applyBannerLayout);
            }

            @Override
            public void onAdClicked() {
                // Banner clicked
            }

            @Override
            public void onAdFailedToLoad(@NonNull LoadAdError loadAdError) {
                Log.e(TAG, "Banner failed to load: " + loadAdError.getCode() + " | " + loadAdError.getMessage());
            }
        });

        FrameLayout.LayoutParams params = new FrameLayout.LayoutParams(
                ViewGroup.LayoutParams.WRAP_CONTENT,
                ViewGroup.LayoutParams.WRAP_CONTENT,
                Gravity.BOTTOM | Gravity.CENTER_HORIZONTAL
        );
        params.bottomMargin = dpToPx(FALLBACK_BOTTOM_OFFSET_DP);

        addContentView(bottomBanner, params);

        ViewCompat.setOnApplyWindowInsetsListener(bottomBanner, (v, insets) -> {
            Insets navInsets = insets.getInsets(WindowInsetsCompat.Type.navigationBars());
            cachedNavBottomInset = navInsets.bottom;
            applyBannerLayout();
            return insets;
        });
        ViewCompat.requestApplyInsets(bottomBanner);

        AdRequest adRequest = new AdRequest.Builder().build();
        bottomBanner.loadAd(adRequest);
    }

    private int dpToPx(int dp) {
        float density = getResources().getDisplayMetrics().density;
        return Math.round(dp * density);
    }

    @Override
    public void onDestroy() {
        countdownHandler.removeCallbacks(nativeCountdownTicker);
        rewardedAd = null;
        if (bottomBanner != null) {
            bottomBanner.destroy();
            bottomBanner = null;
        }
        super.onDestroy();
    }
}