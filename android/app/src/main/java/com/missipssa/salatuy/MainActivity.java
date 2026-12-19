package com.missipssa.salatuy;

import android.os.Bundle;
import android.view.Gravity;
import android.view.ViewGroup;
import android.widget.FrameLayout;
import androidx.activity.EdgeToEdge;
import com.getcapacitor.BridgeActivity;
import com.unity3d.ads.IUnityAdsInitializationListener;
import com.unity3d.ads.UnityAds;
import com.unity3d.services.banners.BannerErrorInfo;
import com.unity3d.services.banners.BannerView;
import com.unity3d.services.banners.UnityBannerSize;

public class MainActivity extends BridgeActivity implements IUnityAdsInitializationListener {

    private static final String UNITY_GAME_ID = "800544402";
    private static final String BANNER_PLACEMENT = "BP_Banner_Android";
    private static final boolean TEST_MODE = true; // Set false only when publishing live

    private BannerView bottomBanner;

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        EdgeToEdge.enable(this);

        UnityAds.initialize(getApplicationContext(), UNITY_GAME_ID, TEST_MODE, this);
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
        // Lift slightly above bottom edge/navbar so it doesn't collide with system navigation or Navbar
        params.bottomMargin = dpToPx(56);

        addContentView(bottomBanner, params);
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