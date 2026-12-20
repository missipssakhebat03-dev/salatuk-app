package com.missipssa.salatuy;

import android.app.AlarmManager;
import android.app.PendingIntent;
import android.content.Context;
import android.content.Intent;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.view.Gravity;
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
    private static final boolean TEST_MODE = false; // Set false only when publishing live

    private BannerView bottomBanner;
    private boolean bridgeAttached = false;

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        enableLockScreenWake();
        super.onCreate(savedInstanceState);
        EdgeToEdge.enable(this);

        UnityAds.initialize(getApplicationContext(), UNITY_GAME_ID, TEST_MODE, this);
        attachNativeBridge();
        handleAdhanIntent(getIntent());
    }

    @Override
    protected void onNewIntent(Intent intent) {
        super.onNewIntent(intent);
        setIntent(intent);
        attachNativeBridge();
        handleAdhanIntent(intent);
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

    private void attachNativeBridge() {
        if (bridgeAttached || getBridge() == null || getBridge().getWebView() == null) {
            return;
        }
        getBridge().getWebView().addJavascriptInterface(new SalatukNativeBridge(), "SalatukNative");
        bridgeAttached = true;
    }

    private void handleAdhanIntent(Intent intent) {
        if (intent == null) return;

        String prayer = intent.getStringExtra("adhan");
        String time = intent.getStringExtra("time");

        Uri data = intent.getData();
        if ((prayer == null || prayer.isEmpty()) && data != null) {
            prayer = data.getQueryParameter("adhan");
            if (time == null || time.isEmpty()) {
                time = data.getQueryParameter("time");
            }
        }

        if (prayer == null || prayer.trim().isEmpty()) return;

        final String safePrayer = Uri.encode(prayer.trim());
        final String safeTime = Uri.encode(time != null ? time.trim() : "");

        runOnUiThread(() -> {
            attachNativeBridge();
            if (getBridge() == null) return;
            WebView webView = getBridge().getWebView();
            if (webView == null) return;

            String currentUrl = webView.getUrl();
            String baseUrl = (currentUrl != null && !currentUrl.isEmpty())
                    ? currentUrl.split("\\?")[0]
                    : "https://localhost/";
            String targetUrl = baseUrl + "?adhan=" + safePrayer
                    + (safeTime.isEmpty() ? "" : "&time=" + safeTime);
            webView.loadUrl(targetUrl);
        });
    }

    private void scheduleDailyPrayerAlarms(String jsonPayload) {
        AlarmManager alarmManager = (AlarmManager) getSystemService(Context.ALARM_SERVICE);
        if (alarmManager == null || jsonPayload == null) return;

        try {
            JSONArray items = new JSONArray(jsonPayload);
            long nowMs = System.currentTimeMillis();

            for (int i = 0; i < items.length(); i++) {
                JSONObject item = items.optJSONObject(i);
                if (item == null) continue;

                String key = item.optString("key", "");
                String timeStr = item.optString("time", "");
                if (key.isEmpty() || timeStr.isEmpty()) continue;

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

                Intent alarmIntent = new Intent(this, AdhanAlarmReceiver.class);
                alarmIntent.putExtra("adhan", key);
                alarmIntent.putExtra("time", timeStr);

                int requestCode = 1000 + Math.abs(key.hashCode() % 900);
                int flags = PendingIntent.FLAG_UPDATE_CURRENT;
                if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) {
                    flags |= PendingIntent.FLAG_IMMUTABLE;
                }

                PendingIntent pendingIntent = PendingIntent.getBroadcast(
                        this,
                        requestCode,
                        alarmIntent,
                        flags
                );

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
            }
        } catch (Exception ignored) {
            // تجاهل أخطاء جدولة المنبهات
        }
    }

    public class SalatukNativeBridge {
        @JavascriptInterface
        public void syncPrayerAlarms(String alarmsJson) {
            runOnUiThread(() -> scheduleDailyPrayerAlarms(alarmsJson));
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

    private void loadBottomBanner() {
        if (bottomBanner != null || isFinishing() || isDestroyed()) {
            return;
        }

        bottomBanner = new BannerView(this, BANNER_PLACEMENT, new UnityBannerSize(320, 50));
        bottomBanner.setListener(new BannerView.IListener() {
            @Override
            public void onBannerLoaded(BannerView bannerAdView) {
                // Banner loaded
            }

            @Override
            public void onBannerShown(BannerView bannerAdView) {
                // Banner visible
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
        // Sits above the React bottom Navbar (~58dp) plus system navigation insets
        int baseBottomMargin = dpToPx(64);
        params.bottomMargin = baseBottomMargin;

        addContentView(bottomBanner, params);

        ViewCompat.setOnApplyWindowInsetsListener(bottomBanner, (v, insets) -> {
            Insets navInsets = insets.getInsets(WindowInsetsCompat.Type.navigationBars());
            FrameLayout.LayoutParams lp = (FrameLayout.LayoutParams) v.getLayoutParams();
            lp.gravity = Gravity.BOTTOM | Gravity.CENTER_HORIZONTAL;
            lp.bottomMargin = baseBottomMargin + navInsets.bottom;
            lp.leftMargin = navInsets.left;
            lp.rightMargin = navInsets.right;
            v.setLayoutParams(lp);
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
            bottomBanner.destroy();
            bottomBanner = null;
        }
        super.onDestroy();
    }
}