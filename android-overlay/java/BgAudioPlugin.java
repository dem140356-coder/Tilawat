package app.tilawat.hifz;

import android.content.Context;
import android.content.Intent;
import android.net.Uri;
import android.os.Build;
import android.os.PowerManager;
import android.provider.Settings;

import androidx.core.content.ContextCompat;

import com.getcapacitor.JSObject;
import com.getcapacitor.PermissionState;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import com.getcapacitor.annotation.Permission;
import com.getcapacitor.annotation.PermissionCallback;

/**
 * JS <-> native bridge for background playback.
 * JS: Capacitor.Plugins.BgAudio.update({title,text,playing,skip}) / stop() /
 *     requestNotif() / batteryExempt({ask}) and listener "action".
 */
@CapacitorPlugin(
    name = "BgAudio",
    permissions = {
        @Permission(alias = "notifications", strings = { "android.permission.POST_NOTIFICATIONS" })
    }
)
public class BgAudioPlugin extends Plugin {

    private static BgAudioPlugin instance;

    @Override
    public void load() {
        instance = this;
    }

    /** Called by the service when a notification / headset / lock-screen button is pressed. */
    static void emit(String action) {
        BgAudioPlugin p = instance;
        if (p == null) return;
        try {
            JSObject o = new JSObject();
            o.put("action", action);
            p.notifyListeners("action", o);
        } catch (Throwable ignored) {
        }
    }

    @PluginMethod
    public void update(PluginCall call) {
        try {
            Context c = getContext();
            Intent i = new Intent(c, BgAudioService.class);
            i.setAction(BgAudioService.ACT_UPDATE);
            i.putExtra("title", call.getString("title", "Tilawat"));
            i.putExtra("text", call.getString("text", ""));
            boolean playing = !Boolean.FALSE.equals(call.getBoolean("playing", true));
            boolean skip = !Boolean.FALSE.equals(call.getBoolean("skip", true));
            i.putExtra("playing", playing);
            i.putExtra("skip", skip);
            ContextCompat.startForegroundService(c, i);
            call.resolve();
        } catch (Throwable t) {
            call.reject("start failed: " + t.getMessage());
        }
    }

    @PluginMethod
    public void stop(PluginCall call) {
        try {
            Context c = getContext();
            c.stopService(new Intent(c, BgAudioService.class));
        } catch (Throwable ignored) {
        }
        call.resolve();
    }

    @PluginMethod
    public void requestNotif(PluginCall call) {
        if (Build.VERSION.SDK_INT < 33 || getPermissionState("notifications") == PermissionState.GRANTED) {
            JSObject o = new JSObject();
            o.put("granted", true);
            call.resolve(o);
            return;
        }
        requestPermissionForAlias("notifications", call, "notifResult");
    }

    @PermissionCallback
    private void notifResult(PluginCall call) {
        JSObject o = new JSObject();
        o.put("granted", getPermissionState("notifications") == PermissionState.GRANTED);
        call.resolve(o);
    }

    @PluginMethod
    public void batteryExempt(PluginCall call) {
        Context c = getContext();
        boolean ignoring = false;
        try {
            PowerManager pm = (PowerManager) c.getSystemService(Context.POWER_SERVICE);
            ignoring = pm != null && pm.isIgnoringBatteryOptimizations(c.getPackageName());
            if (!ignoring && Boolean.TRUE.equals(call.getBoolean("ask", false))) {
                try {
                    Intent i = new Intent(Settings.ACTION_REQUEST_IGNORE_BATTERY_OPTIMIZATIONS,
                        Uri.parse("package:" + c.getPackageName()));
                    i.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
                    c.startActivity(i);
                } catch (Throwable t) {
                    Intent i = new Intent(Settings.ACTION_IGNORE_BATTERY_OPTIMIZATION_SETTINGS);
                    i.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
                    c.startActivity(i);
                }
            }
        } catch (Throwable ignored) {
        }
        JSObject o = new JSObject();
        o.put("ignoring", ignoring);
        call.resolve(o);
    }
}
