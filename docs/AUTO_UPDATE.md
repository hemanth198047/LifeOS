# Updates that reach people without redeploying by hand

| Where | How it updates | Your effort |
|---|---|---|
| Server (backend + website) | Workflow `deploy` after CI passes (docs/AUTO_DEPLOY.md) | one-time setup, then none |
| Web app / installed web app | Banner "A new version of Livoriyo is ready" with Later / Update. Checks `/version.json` every 5 minutes and when the tab comes to the front. Never reloads by itself. | none (built in) |
| Phone app, JavaScript changes (most changes) | EAS Update: the phone downloads the new version when the app opens; a bar offers "Update" / "Restart now". Settings has "Check for updates". | one-time setup below |
| Phone app, native changes (new phone feature or library) | Needs a new APK, because native code cannot be sent over the air | build and share a new APK, raise `version` in `mobile/app.json` |

## Phone over-the-air updates: one-time setup

Do this on your computer, in the `mobile` folder.

1. Log in to your Expo account (the same one used for the APK build): `npx eas-cli login`
2. Link the app (skip if you already ran `eas init`): `npx eas-cli init`
3. Turn updates on for the project: `npx eas-cli update:configure`. This adds an updates address and a project id to `mobile/app.json`. Commit and push that change (`git add mobile/app.json && git commit -m "EAS updates" && git push`).
4. Build **one new APK** that contains the update code: `npx eas-cli build -p android --profile preview`. Install it on the phones. (Phones with an older APK cannot receive over-the-air updates; they need this one reinstall.)
5. Let GitHub publish updates for you: on expo.dev open Account settings, then Access tokens, create a token, and add it in GitHub (Settings, Secrets and variables, Actions) as the repository secret `EXPO_TOKEN`.

From then on, every push to `main` that passes the tests publishes the phone app, and phones pick it up the next time they open the app. To publish by hand: `cd mobile && npx eas-cli update --branch production --message "what changed"`.

## Rules to know
- Over-the-air updates work only between builds with the same `version` in `mobile/app.json` (the runtime version follows it). When you add a new native library or permission, raise the version, build a new APK, and install it.
- Android will not let an app install a new APK silently; the person must confirm. That is an Android rule.
- Over-the-air updates are not available in development or in Expo Go; the bar and the "Check for updates" button then say so.
- Until `EXPO_TOKEN` exists, workflow `mobile-update` does nothing and shows a notice.
