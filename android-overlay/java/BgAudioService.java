package app.tilawat.hifz;

import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.app.Service;
import android.content.Context;
import android.content.Intent;
import android.content.pm.ServiceInfo;
import android.net.wifi.WifiManager;
import android.os.Build;
import android.os.IBinder;
import android.os.PowerManager;
import android.support.v4.media.MediaMetadataCompat;
import android.support.v4.media.session.MediaSessionCompat;
import android.support.v4.media.session.PlaybackStateCompat;

import androidx.annotation.Nullable;
import androidx.core.app.NotificationCompat;

/**
 * Foreground "mediaPlayback" service. Its only job is to keep the process (and the WebView
 * that plays the audio) alive while the screen is off or the app is in the background, hold
 * CPU/Wi-Fi locks, and show a media notification with lock-screen / Bluetooth controls.
 * The actual audio is still played by the web app; button presses are sent back to JS.
 */
public class BgAudioService extends Service {

    static final String ACT_UPDATE = "app.tilawat.hifz.UPDATE";
    static final String ACT_TOGGLE = "app.tilawat.hifz.TOGGLE";
    static final String ACT_NEXT = "app.tilawat.hifz.NEXT";
    static final String ACT_PREV = "app.tilawat.hifz.PREV";
    static final String ACT_STOP = "app.tilawat.hifz.STOP";

    private static final String CHANNEL = "tilawat_playback";
    private static final int NOTIF_ID = 7101;

    static volatile boolean running = false;

    private MediaSessionCompat session;
    private PowerManager.WakeLock wakeLock;
    private WifiManager.WifiLock wifiLock;
    private boolean foregroundStarted = false;

    private String title = "Tilawat";
    private String text = "";
    private boolean playing = true;
    private boolean skip = true;

    @Override
    public void onCreate() {
        super.onCreate();
        running = true;
        createChannel();
        session = new MediaSessionCompat(this, "TilawatBg");
        session.setCallback(new MediaSessionCompat.Callback() {
            @Override public void onPlay() { BgAudioPlugin.emit("play"); }
            @Override public void onPause() { BgAudioPlugin.emit("pause"); }
            @Override public void onSkipToNext() { BgAudioPlugin.emit("next"); }
            @Override public void onSkipToPrevious() { BgAudioPlugin.emit("prev"); }
            @Override public void onStop() { BgAudioPlugin.emit("stop"); }
        });
        session.setActive(true);
    }

    @Override
    public int onStartCommand(Intent intent, int flags, int startId) {
        String a = intent != null ? intent.getAction() : null;
        if (a == null || ACT_UPDATE.equals(a)) {
            if (intent != null) {
                title = nz(intent.getStringExtra("title"), "Tilawat");
                text = nz(intent.getStringExtra("text"), "");
                playing = intent.getBooleanExtra("playing", true);
                skip = intent.getBooleanExtra("skip", true);
            }
            refresh();
        } else if (ACT_TOGGLE.equals(a)) {
            BgAudioPlugin.emit("toggle");
            ensureForeground();
        } else if (ACT_NEXT.equals(a)) {
            BgAudioPlugin.emit("next");
            ensureForeground();
        } else if (ACT_PREV.equals(a)) {
            BgAudioPlugin.emit("prev");
            ensureForeground();
        } else if (ACT_STOP.equals(a)) {
            BgAudioPlugin.emit("stop");
            stopSelf();
        }
        return START_NOT_STICKY;
    }

    private static String nz(String s, String d) {
        return s == null ? d : s;
    }

    private void ensureForeground() {
        if (!foregroundStarted) refresh();
    }

    private void refresh() {
        Notification n = buildNotification();
        if (!foregroundStarted) {
            if (Build.VERSION.SDK_INT >= 29) {
                startForeground(NOTIF_ID, n, ServiceInfo.FOREGROUND_SERVICE_TYPE_MEDIA_PLAYBACK);
            } else {
                startForeground(NOTIF_ID, n);
            }
            foregroundStarted = true;
        } else {
            NotificationManager nm = (NotificationManager) getSystemService(Context.NOTIFICATION_SERVICE);
            if (nm != null) nm.notify(NOTIF_ID, n);
        }
        updateSession();
        updateLocks();
    }

    private PendingIntent act(String action, int code) {
        Intent i = new Intent(this, BgAudioService.class).setAction(action);
        int f = PendingIntent.FLAG_UPDATE_CURRENT | (Build.VERSION.SDK_INT >= 23 ? PendingIntent.FLAG_IMMUTABLE : 0);
        return PendingIntent.getService(this, code, i, f);
    }

    private Notification buildNotification() {
        Intent launch = getPackageManager().getLaunchIntentForPackage(getPackageName());
        PendingIntent open = null;
        if (launch != null) {
            launch.addFlags(Intent.FLAG_ACTIVITY_SINGLE_TOP | Intent.FLAG_ACTIVITY_CLEAR_TOP);
            int f = PendingIntent.FLAG_UPDATE_CURRENT | (Build.VERSION.SDK_INT >= 23 ? PendingIntent.FLAG_IMMUTABLE : 0);
            open = PendingIntent.getActivity(this, 0, launch, f);
        }

        NotificationCompat.Builder b = new NotificationCompat.Builder(this, CHANNEL)
            .setSmallIcon(android.R.drawable.ic_media_play)
            .setContentTitle(title)
            .setContentText(text)
            .setContentIntent(open)
            .setOnlyAlertOnce(true)
            .setShowWhen(false)
            .setOngoing(playing)
            .setPriority(NotificationCompat.PRIORITY_LOW)
            .setCategory(NotificationCompat.CATEGORY_TRANSPORT)
            .setVisibility(NotificationCompat.VISIBILITY_PUBLIC);

        int idx = 0;
        int[] compact = new int[3];
        int n = 0;
        if (skip) {
            b.addAction(android.R.drawable.ic_media_previous, "Pichli", act(ACT_PREV, 1));
            compact[n++] = idx++;
        }
        b.addAction(playing ? android.R.drawable.ic_media_pause : android.R.drawable.ic_media_play,
            playing ? "Roko" : "Chalao", act(ACT_TOGGLE, 2));
        compact[n++] = idx++;
        if (skip) {
            b.addAction(android.R.drawable.ic_media_next, "Agli", act(ACT_NEXT, 3));
            compact[n++] = idx++;
        }
        b.addAction(android.R.drawable.ic_menu_close_clear_cancel, "Band", act(ACT_STOP, 4));

        int[] show = new int[n];
        System.arraycopy(compact, 0, show, 0, n);
        b.setStyle(new androidx.media.app.NotificationCompat.MediaStyle()
            .setMediaSession(session.getSessionToken())
            .setShowActionsInCompactView(show));
        return b.build();
    }

    private void updateSession() {
        try {
            session.setMetadata(new MediaMetadataCompat.Builder()
                .putString(MediaMetadataCompat.METADATA_KEY_TITLE, title)
                .putString(MediaMetadataCompat.METADATA_KEY_ARTIST, text)
                .build());
            long actions = PlaybackStateCompat.ACTION_PLAY | PlaybackStateCompat.ACTION_PAUSE
                | PlaybackStateCompat.ACTION_PLAY_PAUSE | PlaybackStateCompat.ACTION_STOP;
            if (skip) actions |= PlaybackStateCompat.ACTION_SKIP_TO_NEXT | PlaybackStateCompat.ACTION_SKIP_TO_PREVIOUS;
            session.setPlaybackState(new PlaybackStateCompat.Builder()
                .setActions(actions)
                .setState(playing ? PlaybackStateCompat.STATE_PLAYING : PlaybackStateCompat.STATE_PAUSED,
                    PlaybackStateCompat.PLAYBACK_POSITION_UNKNOWN, 1f)
                .build());
        } catch (Throwable ignored) {
        }
    }

    @SuppressWarnings("deprecation")
    private void updateLocks() {
        try {
            if (playing) {
                if (wakeLock == null) {
                    PowerManager pm = (PowerManager) getSystemService(Context.POWER_SERVICE);
                    wakeLock = pm.newWakeLock(PowerManager.PARTIAL_WAKE_LOCK, "tilawat:playback");
                    wakeLock.setReferenceCounted(false);
                }
                if (!wakeLock.isHeld()) wakeLock.acquire(6L * 60L * 60L * 1000L);
                if (wifiLock == null) {
                    WifiManager wm = (WifiManager) getApplicationContext().getSystemService(Context.WIFI_SERVICE);
                    if (wm != null) {
                        int mode = Build.VERSION.SDK_INT >= 29
                            ? WifiManager.WIFI_MODE_FULL_LOW_LATENCY
                            : WifiManager.WIFI_MODE_FULL_HIGH_PERF;
                        wifiLock = wm.createWifiLock(mode, "tilawat:wifi");
                        wifiLock.setReferenceCounted(false);
                    }
                }
                if (wifiLock != null && !wifiLock.isHeld()) wifiLock.acquire();
            } else {
                releaseLocks();
            }
        } catch (Throwable ignored) {
        }
    }

    private void releaseLocks() {
        try {
            if (wakeLock != null && wakeLock.isHeld()) wakeLock.release();
        } catch (Throwable ignored) {
        }
        try {
            if (wifiLock != null && wifiLock.isHeld()) wifiLock.release();
        } catch (Throwable ignored) {
        }
    }

    private void createChannel() {
        if (Build.VERSION.SDK_INT >= 26) {
            NotificationChannel ch = new NotificationChannel(CHANNEL, "Tilawat playback", NotificationManager.IMPORTANCE_LOW);
            ch.setDescription("Background tilawat controls");
            ch.setShowBadge(false);
            ch.setLockscreenVisibility(Notification.VISIBILITY_PUBLIC);
            NotificationManager nm = (NotificationManager) getSystemService(Context.NOTIFICATION_SERVICE);
            if (nm != null) nm.createNotificationChannel(ch);
        }
    }

    @Override
    public void onTaskRemoved(Intent rootIntent) {
        // App swiped away from recents: the WebView is going away, so stop the service too.
        stopSelf();
        super.onTaskRemoved(rootIntent);
    }

    @Override
    public void onDestroy() {
        running = false;
        releaseLocks();
        try {
            if (session != null) {
                session.setActive(false);
                session.release();
            }
        } catch (Throwable ignored) {
        }
        if (Build.VERSION.SDK_INT >= 24) {
            stopForeground(Service.STOP_FOREGROUND_REMOVE);
        } else {
            stopForeground(true);
        }
        super.onDestroy();
    }

    @Nullable
    @Override
    public IBinder onBind(Intent intent) {
        return null;
    }
}
