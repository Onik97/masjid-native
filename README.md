# masjid-native

Today's prayer times for the mosques you follow, one row per mosque for the
prayer you pick, plus optional reminders before iqamah. Add any mosque on
Masjidbox by searching its name, or find one on a map near you.

Times come from Masjidbox's API, and Suleymaniye's from its own website
([docs/masjidbox-api.md](docs/masjidbox-api.md)). They're cached on the phone, and
refresh when the app comes back to the foreground. Expo + React Native; Android
first, nothing Android-only, so iOS can follow.

## Install

Android: add `https://github.com/Onik97/masjid-native` in
[Obtainium](https://github.com/ImranR98/Obtainium). It installs the APK from the
latest release and offers each new one. Or download the APK from
[Releases](https://github.com/Onik97/masjid-native/releases) and open it.

## Code layout

```
src/app/                 routes only (expo-router): index, add (search), nearby (map), settings
src/features/masjidbox/  Masjidbox v1 client: Zod schemas, timetables, search, nearby
src/features/suleymaniye/ Suleymaniye's times from its own website
src/features/prayers/    pure prayer-time logic, the timetable query, home screen components
src/features/mosques/    the followed-mosques store (Zustand, persisted)
src/features/reminders/  reminder plan (pure), settings store, Android alarm scheduling
src/features/nearby/     the phone's position and the Masjidbox mosques around it
src/lib/                 query client + persister, on-device storage, small hooks
src/components/platform/ native Android controls (@expo/ui Compose) with cross-platform fallbacks
src/components/ui/       React Native Reusables components
```

- Server data (timetables) lives in TanStack Query, persisted to on-device storage
  so the app opens with times even offline.
- Local state (followed mosques, reminder settings) lives in persisted Zustand
  stores, validated with Zod when read back.
- `prayers/times.ts` and `reminders/plan.ts` are pure, and `bun test` covers them.

Builds need the Masjidbox key in `.env.local` (gitignored):
`EXPO_PUBLIC_MASJIDBOX_KEY=mbx_pk_live_…`.

```sh
bun install
bun run android      # build and install a debug build on a device/emulator
bun start            # Metro, for an installed debug build
bun test             # prayer-time, reminder, timetable and migration logic
bun run typecheck
```

Release APK for sideloading:

```sh
bunx expo prebuild --platform android --clean
cd android && ./gradlew assembleRelease
# android/app/build/outputs/apk/release/app-release.apk
```

## Updates over the air

Installed apps check the self-hosted update server on launch, download a newer
JavaScript bundle in the background, and switch to it on the next launch.

- JavaScript or asset change: `bun run update` publishes it to the `production`
  branch. Needs `EOO_TOKEN` in `.env.local` (gitignored), a publish token from the
  server's dashboard.
- Native change (a new native package, anything in `app.json`): bump `version` in
  `app.json` and ship a new APK. The runtime version follows the app version, so an
  update never reaches a build whose native code it doesn't match.
- Updates are code-signed: the app only accepts bundles signed for
  `certs/certificate.pem`, the certificate from the server's dashboard.
- Keep `eoas` in the `update` script on the server's version.

## Reminders

Local notifications, scheduled on the phone: silent pop-ups (they vibrate, no sound)
for the iqamahs chosen in Settings, today and tomorrow only. They are rebuilt whenever
the app opens, and a background task (`src/features/reminders/background.ts`, defined
from the `index.ts` entry so it runs with no screen mounted) refetches the times every
few hours, so a mosque changing its timetable reaches the alarms without the app being
opened. Android fixes a notification channel's sound once created: changing how
reminders sound means a new channel id.

On Android each reminder is one notification with a live countdown to the
iqamah, drawn by the system with no app code running. A second alarm at the
iqamah swaps it to "Starting now", where it stays until dismissed. That part is
native (`modules/iqamah-countdown`, an Expo local module), so changing it needs a
new APK. Elsewhere reminders fall back to plain `expo-notifications`.

## Mosques near you

Add → "Mosques near you" asks for approximate location (precise location is
blocked in `app.json`), asks Masjidbox for the mosques around it, and shows them
on a map (MapLibre, OpenFreeMap tiles, no key) and as a list; tap one to add it.
The position follows the phone while the screen is open, in steps of up to 10
minutes, since Android refreshes approximate location that often. Lookups are
cached on the phone for a week per ~1 km area.
