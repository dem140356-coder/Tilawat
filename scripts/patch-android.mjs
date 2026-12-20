// Runs after `npx cap add android`: installs the native background-audio service,
// permissions, icons/splash and the androidx.media dependency.
import fs from "node:fs";
import path from "node:path";

const MAIN = "android/app/src/main";
const PKG_DIR = path.join(MAIN, "java", "app", "tilawat", "hifz");
if (!fs.existsSync(MAIN)) { console.error("android/ folder not found. Run `npx cap add android` first."); process.exit(1); }

const copyDir = (src, dst) => {
  fs.mkdirSync(dst, { recursive: true });
  for (const e of fs.readdirSync(src, { withFileTypes: true })) {
    const s = path.join(src, e.name), d = path.join(dst, e.name);
    e.isDirectory() ? copyDir(s, d) : fs.copyFileSync(s, d);
  }
};

// 1) Java sources
fs.mkdirSync(PKG_DIR, { recursive: true });
for (const f of fs.readdirSync("android-overlay/java")) fs.copyFileSync(path.join("android-overlay/java", f), path.join(PKG_DIR, f));

// 2) default Capacitor splash images -> remove (we ship drawable/splash.xml instead)
const walk = (dir, fn) => { for (const e of fs.readdirSync(dir, { withFileTypes: true })) { const p = path.join(dir, e.name); e.isDirectory() ? walk(p, fn) : fn(p); } };
walk(path.join(MAIN, "res"), (p) => { if (/[\\/]drawable[^\\/]*[\\/]splash\.png$/.test(p)) fs.unlinkSync(p); });

// 3) resources (icons, splash, colours)
copyDir("android-overlay/res", path.join(MAIN, "res"));

// 4) manifest
const mf = path.join(MAIN, "AndroidManifest.xml");
let m = fs.readFileSync(mf, "utf8");
if (!m.includes("BgAudioService")) {
  m = m.replace("</application>", `    <service android:name=".BgAudioService" android:exported="false" android:foregroundServiceType="mediaPlayback" />\n    </application>`);
  const perms = [
    "FOREGROUND_SERVICE", "FOREGROUND_SERVICE_MEDIA_PLAYBACK", "POST_NOTIFICATIONS", "WAKE_LOCK",
    "ACCESS_NETWORK_STATE", "ACCESS_WIFI_STATE", "RECORD_AUDIO", "MODIFY_AUDIO_SETTINGS", "REQUEST_IGNORE_BATTERY_OPTIMIZATIONS",
  ];
  const add = perms.filter((p) => !m.includes(`android.permission.${p}"`)).map((p) => `    <uses-permission android:name="android.permission.${p}" />`).join("\n");
  m = m.replace("</manifest>", add + "\n</manifest>");
  fs.writeFileSync(mf, m);
}

// 5) gradle: androidx.media + versionCode from CI run number
const gf = "android/app/build.gradle";
let g = fs.readFileSync(gf, "utf8");
if (!g.includes("androidx.media:media")) g = g.replace(/dependencies\s*\{/, `dependencies {\n    implementation "androidx.media:media:1.7.0"`);
const run = parseInt(process.env.GITHUB_RUN_NUMBER || "1", 10) || 1;
g = g.replace(/versionCode\s+\d+/, `versionCode ${run}`).replace(/versionName\s+"[^"]*"/, `versionName "1.0.${run}"`);
fs.writeFileSync(gf, g);

console.log("Android project patched (service, permissions, icons, gradle).");
