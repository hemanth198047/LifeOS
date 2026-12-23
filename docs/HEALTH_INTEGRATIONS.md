# Health integrations
One external data source is used: **Open Food Facts** (approved by the owner, 2026-12-23). The server sends only the search words or barcode, and only when the user asks; no user identifier. Data is ODbL, public user entries, and is shown with attribution. Limits are held below the published 10 searches and 15 product reads a minute. `FOOD_LOOKUP_ENABLED=false` turns it off. The build environment cannot reach the service, so it was tested against a stand-in. Open Food Facts also asks API users to fill in a usage form (not done).

**Android Health Connect** (branch `health-native`, app 1.1.0, untested): read-only steps, distance, sleep, weight and resting heart rate for 30 days, only when the user presses copy; needs Play health-data declaration before store release.

No other integration is connected and none are simulated.

| Integration | Needs |
|---|---|
| Android Health Connect | New APK with a native module; Play health-data declaration |
| Apple HealthKit | iOS build and Apple developer account (paid) |
| Fitbit, Oura, WHOOP, Polar, Withings, Strava, Garmin | Vendor developer registration or approval; terms to be checked |
| Bluetooth devices, GPS, step sensor, barcode, camera OCR | New APK; hardware |
| Google Fit | Being retired by Google; prefer Health Connect (check current status before work) |
| ABDM / ABHA, FHIR | Official approval and regulatory assessment |
