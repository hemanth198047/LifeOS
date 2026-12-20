# Livoriyo mobile

Expo (React Native) app. **Independent**: all data lives in a local SQLite database and the app works with no server. **Optional sync** with your Livoriyo server keeps the phone and the web app in step (Settings and sync).

## Run
```
cd mobile
npm install
npx expo start          # scan the QR code with Expo Go, or press a for an Android emulator
```
Note: native modules (SQLite, SecureStore, notifications) are in Expo Go for SDK 58. For an installable build use EAS: `npx eas build -p android --profile preview` (APK).

## Connect to the server
Settings and sync > enter the server address (https recommended), sign in or create an account. Existing phone data is uploaded into your personal workspace. On a home network you can use `http://<computer-ip>:8080`; from an Android emulator the host machine is `http://10.0.2.2:8080`.

## What is on the phone
Today, Tasks, Notes (plain text; rich notes read-only), Habits (daily check-off, streaks), Goals (the "why"), Inbox, People (who), Places (where), the Story section (Who, What, When, Where, Why, How links) and local reminders. Other modules stay on the web.

## Layout
- `src/core`: platform-free store, outbox, sync and story logic (tested in Node).
- `src/platform`: Expo adapters (SQLite, SecureStore, notifications, session).
- `src/screens`, `src/components`: UI (react-native-paper, React Navigation).
- `test/sync.test.ts`: start the backend on :8080, then `npx tsx test/sync.test.ts`.

Sync rules: see ADR-023 in `docs/state/DECISIONS.md`. Conflicts: the server wins and the phone's rejected edit is listed under Recent sync activity.


## Feature parity (B11b)
Open **More** for every web module: Plan (calendar, planner, projects, vision, routines, reviews), Work (tasks all views, notes folders/links/history, full habits and goals, focus, time), Life (family, finance, learning, career, travel, documents, people hub, journal, wellbeing), Insight (analytics, progress, templates, story, life areas), AI & system (assistant, AI settings, automations, reminders, search, data/admin). These need sign-in and a connection; tasks, notes, goals, habits, inbox, people and places also work offline and sync. Not yet run on a device.
