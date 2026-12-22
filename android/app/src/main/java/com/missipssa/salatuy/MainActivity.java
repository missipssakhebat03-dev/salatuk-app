package com.missipssa.salatuy;

import android.app.AlarmManager;
import android.app.PendingIntent;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.os.VibrationEffect;
import android.os.Vibrator;
import android.os.VibratorManager;
import android.view.Gravity;
import android.view.View;
import android.view.ViewGroup;
import android.view.WindowManager;
import android.webkit.JavascriptInterface;
import android.webkit.WebView;
import android.widget.FrameLayout;
import androidx.activity.EdgeToEdge;
import androidx.core.graphics.Insets;
import androidx.core.view.ViewCompat;
import androidx.core.view.WindowInsetsCompat;
import com.getcapacitor.BridgeActivity;
import com.unity3d.ads.IUnityAdsInitializationListener;
import com.unity3d.ads.UnityAds;
import com.unity3d.services.banners.BannerErrorInfo;
import com.unity3d.services.banners.BannerView;
import com.unity3d.services.banners.UnityBannerSize;
import java.util.Calendar;
import org.json.JSONArray;
import org.json.JSONObject;

public class MainActivity extends BridgeActivity implements IUnityAdsInitializationListener {

    private static final String UNITY_GAME_ID = "800544402";
    private static final String BANNER_PLACEMENT = "BP_Banner_Android";
    private static final boolean TEST_MODE = true; // Set false only when publishing live

    private static final String ALARM_PREFS = "salatuk_alarm_prefs";
    private static final String KEY_ALARMS_JSON = "alarms_json";
    private static final String BRIDGE_TAG = "SalatukNativeBridgeAttached";
    private static final int FALLBACK_BOTTOM_OFFSET_DP = 68;
    private static final int BANNER_NUDGE_UP_DP = 6; // ~2mm upward shift

    private BannerView bottomBanner;
    private String pendingPrayer = null;
    private String pendingTime = null;
    private boolean hasSlotBounds = false;
    private boolean bannerHiddenByOverlay = false;
    private double lastSlotTopCss = 0.0;
    private double lastSlotHeightCss = 0.0;
    private int cachedNavBottomInset = 0;

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        enableLockScreenWake();
        super.onCreate(savedInstanceState);
        EdgeToEdge.enable(this);

        attachNativeBridge();
        UnityAds.initialize(getApplicationContext(), UNITY_GAME_ID, TEST_MODE, this);
        captureAdhanIntent(getIntent());
        scheduleBridgeAttachment();
    }

    @Override
    public void onStart() {
        super.onStart();
        scheduleBridgeAttachment();
        flushPendingAdhanToWebView();
        applyBannerLayout();
    }

    @Override
    public void onResume() {
        super.onResume();
        attachNativeBridge();
        flushPendingAdhanToWebView();
        applyBannerLayout();
    }

    @Override
    protected void onNewIntent(Intent intent) {
        super.onNewIntent(intent);
        setIntent(intent);
        captureAdhanIntent(intent);
        scheduleBridgeAttachment();
        flushPendingAdhanToWebView();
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
        pendingPrayer = null;
        pendingTime = null;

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

        webView.post(() -> webView.evaluateJavascript(script, null));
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

        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S && !alarmManager.canScheduleExactAlarms()) {
            return;
        }

        try {
            JSONArray items = new JSONArray(jsonPayload);
            long nowMs = System.currentTimeMillis();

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
                    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) {
                        alarmManager.setExactAndAllowWhileIdle(
                                AlarmManager.RTC_WAKEUP,
                                cal.getTimeInMillis(),
                                pendingIntent
                        );
                    } else {
                        alarmManager.setExact(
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

    public class SalatukNativeBridge {
        @JavascriptInterface
        public void syncPrayerAlarms(String alarmsJson) {
            runOnUiThread(() -> scheduleDailyPrayerAlarms(MainActivity.this, alarmsJson));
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
    }

    @Override
    public void onInitializationComplete() {
        runOnUiThread(this::loadBottomBanner);
    }

    @Override
    public void onInitializationFailed(UnityAds.UnityAdsInitializationError error, String message) {
        // Keep app running normally if ad SDK initialization fails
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

        if (hasSlotBounds && getBridge() != null && getBridge().getWebView() != null) {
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
        bottomBanner.requestLayout();
    }

    private void loadBottomBanner() {
        if (bottomBanner != null || isFinishing() || isDestroyed()) {
            return;
        }

        bottomBanner = new BannerView(this, BANNER_PLACEMENT, new UnityBannerSize(320, 50));
        bottomBanner.setListener(new BannerView.IListener() {
            @Override
            public void onBannerLoaded(BannerView bannerAdView) {
                bannerAdView.post(MainActivity.this::applyBannerLayout);
            }

            @Override
            public void onBannerShown(BannerView bannerAdView) {
                bannerAdView.post(MainActivity.this::applyBannerLayout);
            }

            @Override
            public void onBannerClick(BannerView bannerAdView) {
                // Banner clicked
            }

            @Override
            public void onBannerFailedToLoad(BannerView bannerAdView, BannerErrorInfo errorInfo) {
                // No fill or load error
            }

            @Override
            public void onBannerLeftApplication(BannerView bannerAdView) {
                // User opened external ad destination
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

        bottomBanner.load();
    }

    private int dpToPx(int dp) {
        float density = getResources().getDisplayMetrics().density;
        return Math.round(dp * density);
    }

    @Override
    public void onDestroy() {
        if (bottomBanner != null) {
            bottomBanner.setListener(null);
            bottomBanner.destroy();
            bottomBanner = null;
        }
        super.onDestroy();
    }
}