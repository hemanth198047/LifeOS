# One-command phone release

From the repo folder, any OS (needs Node 20+, git, internet):

- Windows: `scripts\release-mobile.cmd`  (or `node scripts/release-mobile.mjs`)
- macOS/Linux/Git Bash: `./scripts/release-mobile.sh`

What it does: pulls main (keeps your local edits safe), installs the phone packages, runs the TypeScript check, signs in to Expo (first time only: prompt, or set `EXPO_TOKEN`), builds the Android APK on Expo, downloads it to `dist/`, commits any changes and pushes to main. The push starts CI and, when CI passes, the server deploys itself.

Options: `--ota` publish a JS-only over-the-air update instead of a new APK (use when no native package changed), `--skip-build` only pull, check and push, `--install` install the APK on a USB-connected phone via adb.

A new APK is needed when native packages change (for example speech recognition, expo-updates). Otherwise `--ota` is enough; phones pick it up on next open.
