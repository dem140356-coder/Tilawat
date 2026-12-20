# Tilawat aur Hifz - Android APK (GitHub Actions se)

## APK banane ke qadam
1. github.com par naya repository banayein (Private ya Public, dono theek).
2. Is zip ko extract karke **saari files** repo mein upload karein (`.github` folder bhi).
   - Agar `.github` folder upload na ho: repo mein *Add file -> Create new file* dabayein, naam likhein
     `.github/workflows/build-apk.yml` aur `github-workflow-copy/build-apk.yml` ka poora text paste kar dein.
3. Repo ke **Actions** tab mein jayein -> **Build Android APK** -> **Run workflow**
   (ya main branch par push karte hi khud chal jata hai).
4. 8-12 minute baad run khatam hoga. Run kholein -> neeche **Artifacts** -> `Tilawat-Hifz-APK` download karein.
   Zip ke andar `Tilawat-Hifz.apk` hai. Phone par install karein (Unknown sources ki ijazat dein).
5. Tag lagayein (jaise `v1.0`) to APK GitHub **Releases** mein bhi lag jati hai.

## Pehli baar app kholne ke baad
- **Pragati (Settings) tab -> "Background mein tilawat"**: *Battery restriction -> Theek karein* dabayein aur
  notification ki ijazat dein. Xiaomi/Oppo/Vivo/Samsung par Auto-start bhi chalu karein.
- Offline ke liye Settings mein Quran text aur apne qari ki audio download kar lein.

## Is APK mein kya naya hai
- Background aur screen-off tilawat: native foreground service (media notification, lock-screen, Bluetooth/headset buttons).
- Notification se Roko/Chalao, Agli/Pichli ayat, Band.
- Neend ka timer aur ayat ke darmiyan ka gap background mein bhi sahi waqt par chalte hain.
- Audio/text downloads CORS ke baghair (native HTTP) - offline mode APK mein theek chalta hai.
- Backup / naat / ayat image "Share" sheet se save hoti hain (WebView mein seedhi download nahi chalti).
- Android Back button: sheet band, phir Aaj tab, phir app minimize (audio chalta rehta hai).
- Mic permission (tuner / qiraat check), fonts APK mein bundle (internet ke baghair bhi Arabic sahi).

## Note
- Yeh debug-signed APK hai, seedha install ho jati hai. Play Store ke liye alag release signing chahiye.
- App ka asal code `www/index.html` hai. Native hissa `android-overlay/` mein hai.
