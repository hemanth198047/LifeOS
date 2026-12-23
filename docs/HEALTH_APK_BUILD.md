# New phone app (1.1.0) with health device features

Merged to `main` on 2026-12-23 at the owner's request, before the APK was tried. Over-the-air updates now go to version 1.1.0 only, so the old 1.0.0 app gets none until 1.1.0 is installed.

## Build (on your computer, in the LifeOS folder)
    git checkout main
    git pull
    cd mobile
    npm ci
    npx eas build -p android --profile preview

Open the link EAS prints, download the APK on the phone and install it over the current app. Sign in if asked. Keep the old APK link from your Expo account in case you need to go back (uninstall first).

Expo's free plan listed 15 Android builds a month, low queue priority, 45 minute limit (expo.dev/pricing, checked 2026-12-23). A failed build may also count; check the usage page.

## Try
1. App opens, sign in, Health opens.
2. Food tile → Search → search, then Scan a barcode.
3. Profile and emergency card → Copy from Health Connect (allow access). Check Insights → Trends.
4. Profile and emergency card → Lock the Health screen; leave the app and come back.
5. Profile and emergency card → Doctor summary as PDF.

If the app crashes or the build fails, send the build log or crash text. None of this native code has been compiled or run yet.
