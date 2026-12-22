package com.missipssa.salatuy;

import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.app.Service;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.content.pm.ServiceInfo;
import android.content.res.AssetFileDescriptor;
import android.media.AudioAttributes;
import android.media.MediaPlayer;
import android.media.RingtoneManager;
import android.net.Uri;
import android.os.Build;
import android.os.IBinder;
import androidx.annotation.Nullable;
import androidx.core.app.NotificationCompat;
import androidx.core.app.ServiceCompat;
import org.json.JSONObject;

public class AdhanPlaybackService extends Service {

    public static final String ACTION_STOP_ADHAN = "com.missipssa.salatuy.ACTION_STOP_ADHAN";
    private static final String CHANNEL_ID = "salatuk_adhan_channel";
    private static final int NOTIFICATION_ID = 4041;
    private static final String CAP_STORAGE_PREFS = "CapacitorStorage";
    private static final String PENDING_ADHAN_KEY = "salatuk_pending_adhan_v1";

    private MediaPlayer mediaPlayer;

    @Override
    public void onCreate() {
        super.onCreate();
        createNotificationChannel();
    }

    @Override
    public int onStartCommand(Intent intent, int flags, int startId) {
        if (intent != null && (ACTION_STOP_ADHAN.equals(intent.getAction()) || intent.getBooleanExtra("stop_adhan", false))) {
            clearPendingAdhan();
            stopAdhanAndService();
            return START_NOT_STICKY;
        }

        String prayerKey = intent != null ? intent.getStringExtra("adhan") : null;
        String prayerTime = intent != null ? intent.getStringExtra("time") : null;
        if (prayerKey == null || prayerKey.trim().isEmpty()) {
            stopAdhanAndService();
            return START_NOT_STICKY;
        }

        String cleanKey = prayerKey.trim();
        String cleanTime = prayerTime != null ? prayerTime.trim() : "";

        persistPendingAdhan(cleanKey, cleanTime);

        Notification notification = buildNotification(cleanKey, cleanTime);

        try {
            int fgType = Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q
                    ? ServiceInfo.FOREGROUND_SERVICE_TYPE_MEDIA_PLAYBACK
                    : ServiceCompat.FOREGROUND_SERVICE_TYPE_NONE;
            ServiceCompat.startForeground(this, NOTIFICATION_ID, notification, fgType);
        } catch (Exception e) {
            stopAdhanAndService();
            return START_NOT_STICKY;
        }

        tryLaunchMainActivity(cleanKey, cleanTime);
        startAdhanPlayback();
        return START_STICKY;
    }

    private void tryLaunchMainActivity(String prayerKey, String prayerTime) {
        try {
            Intent launchIntent = buildOpenMainActivityIntent(prayerKey, prayerTime);
            startActivity(launchIntent);
        } catch (Exception ignored) {
            // Android may restrict direct background startActivity on some OS versions;
            // the high-priority full-screen notification remains active as fallback.
        }
    }

    private Intent buildOpenMainActivityIntent(String prayerKey, String prayerTime) {
        Intent openIntent = new Intent(getApplicationContext(), MainActivity.class);
        openIntent.addFlags(
                Intent.FLAG_ACTIVITY_NEW_TASK
                        | Intent.FLAG_ACTIVITY_SINGLE_TOP
                        | Intent.FLAG_ACTIVITY_CLEAR_TOP
        );
        openIntent.putExtra("adhan", prayerKey);
        if (!prayerTime.isEmpty()) {
            openIntent.putExtra("time", prayerTime);
        }
        return openIntent;
    }

    private void persistPendingAdhan(String prayerKey, String prayerTime) {
        try {
            JSONObject obj = new JSONObject();
            obj.put("key", prayerKey);
            obj.put("time", prayerTime);
            obj.put("timestamp", System.currentTimeMillis());

            SharedPreferences capPrefs = getSharedPreferences(CAP_STORAGE_PREFS, Context.MODE_PRIVATE);
            capPrefs.edit().putString(PENDING_ADHAN_KEY, obj.toString()).apply();
        } catch (Exception ignored) {
        }
    }

    private void clearPendingAdhan() {
        try {
            SharedPreferences capPrefs = getSharedPreferences(CAP_STORAGE_PREFS, Context.MODE_PRIVATE);
            capPrefs.edit().remove(PENDING_ADHAN_KEY).apply();
        } catch (Exception ignored) {
        }
    }

    @Override
    public void onTaskRemoved(Intent rootIntent) {
        super.onTaskRemoved(rootIntent);
        // Keep foreground adhan playback running even if user swipes app out of Recent Apps
    }

    private void startAdhanPlayback() {
        releasePlayer();

        AudioAttributes attrs = new AudioAttributes.Builder()
                .setUsage(AudioAttributes.USAGE_ALARM)
                .setContentType(AudioAttributes.CONTENT_TYPE_MUSIC)
                .build();

        try {
            MediaPlayer mp = new MediaPlayer();
            mp.setAudioAttributes(attrs);

            boolean prepared = trySetDataSourceFromAssetsOrRaw(mp);
            if (!prepared) {
                Uri fallbackUri = RingtoneManager.getDefaultUri(RingtoneManager.TYPE_ALARM);
                if (fallbackUri == null) {
                    fallbackUri = RingtoneManager.getDefaultUri(RingtoneManager.TYPE_NOTIFICATION);
                }
                if (fallbackUri != null) {
                    mp.setDataSource(getApplicationContext(), fallbackUri);
                    prepared = true;
                }
            }

            if (!prepared) {
                stopAdhanAndService();
                return;
            }

            mp.setOnCompletionListener(player -> {
                clearPendingAdhan();
                stopAdhanAndService();
            });
            mp.setOnErrorListener((player, what, extra) -> {
                stopAdhanAndService();
                return true;
            });

            mp.prepare();
            mp.start();
            mediaPlayer = mp;
        } catch (Exception e) {
            stopAdhanAndService();
        }
    }

    private boolean trySetDataSourceFromAssetsOrRaw(MediaPlayer mp) {
        try {
            int rawId = getResources().getIdentifier("adhan", "raw", getPackageName());
            if (rawId != 0) {
                AssetFileDescriptor afd = getResources().openRawResourceFd(rawId);
                if (afd != null) {
                    mp.setDataSource(afd.getFileDescriptor(), afd.getStartOffset(), afd.getLength());
                    afd.close();
                    return true;
                }
            }
        } catch (Exception ignored) {
        }

        String[] assetPaths = new String[] {
                "public/audio/adhan.mp3",
                "audio/adhan.mp3"
        };
        for (String path : assetPaths) {
            try {
                AssetFileDescriptor afd = getAssets().openFd(path);
                mp.setDataSource(afd.getFileDescriptor(), afd.getStartOffset(), afd.getLength());
                afd.close();
                return true;
            } catch (Exception ignored) {
            }
        }

        return false;
    }

    private Notification buildNotification(String prayerKey, String prayerTime) {
        Intent openIntent = buildOpenMainActivityIntent(prayerKey, prayerTime);

        int pendingFlags = PendingIntent.FLAG_UPDATE_CURRENT;
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) {
            pendingFlags |= PendingIntent.FLAG_IMMUTABLE;
        }

        PendingIntent openPendingIntent = PendingIntent.getActivity(
                this,
                2001,
                openIntent,
                pendingFlags
        );

        Intent stopIntent = new Intent(this, AdhanPlaybackService.class);
        stopIntent.setAction(ACTION_STOP_ADHAN);
        PendingIntent stopPendingIntent = PendingIntent.getService(
                this,
                2002,
                stopIntent,
                pendingFlags
        );

        String title = "حان وقت صلاة " + prayerKey;
        String text = prayerTime.isEmpty()
                ? "اضغط لفتح شاشة الأذان"
                : "الساعة " + prayerTime + " • اضغط لفتح شاشة الأذان";

        return new NotificationCompat.Builder(this, CHANNEL_ID)
                .setSmallIcon(android.R.drawable.ic_lock_idle_alarm)
                .setContentTitle(title)
                .setContentText(text)
                .setContentIntent(openPendingIntent)
                .setFullScreenIntent(openPendingIntent, true)
                .addAction(android.R.drawable.ic_menu_close_clear_cancel, "إيقاف", stopPendingIntent)
                .setCategory(NotificationCompat.CATEGORY_ALARM)
                .setPriority(NotificationCompat.PRIORITY_HIGH)
                .setVisibility(NotificationCompat.VISIBILITY_PUBLIC)
                .setOngoing(true)
                .setAutoCancel(false)
                .build();
    }

    private void createNotificationChannel() {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            NotificationManager manager = (NotificationManager) getSystemService(Context.NOTIFICATION_SERVICE);
            if (manager == null) return;

            NotificationChannel channel = new NotificationChannel(
                    CHANNEL_ID,
                    "تنبيهات الأذان",
                    NotificationManager.IMPORTANCE_HIGH
            );
            channel.setDescription("تشغيل الأذان في المقدمة عند حلول وقت الصلاة");
            channel.setLockscreenVisibility(Notification.VISIBILITY_PUBLIC);
            manager.createNotificationChannel(channel);
        }
    }

    private void stopAdhanAndService() {
        releasePlayer();
        try {
            ServiceCompat.stopForeground(this, ServiceCompat.STOP_FOREGROUND_REMOVE);
        } catch (Exception ignored) {
        }
        stopSelf();
    }

    private void releasePlayer() {
        if (mediaPlayer != null) {
            try {
                if (mediaPlayer.isPlaying()) {
                    mediaPlayer.stop();
                }
            } catch (Exception ignored) {
            }
            try {
                mediaPlayer.reset();
                mediaPlayer.release();
            } catch (Exception ignored) {
            }
            mediaPlayer = null;
        }
    }

    @Override
    public void onDestroy() {
        releasePlayer();
        super.onDestroy();
    }

    @Nullable
    @Override
    public IBinder onBind(Intent intent) {
        return null;
    }
}