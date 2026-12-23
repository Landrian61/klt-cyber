import type { ExpoConfig } from "expo/config";
// Deep import, not the package's `@klt-cyber/shared` barrel: this file is
// evaluated by the Expo CLI directly under plain Node (sucrase + a bare
// `require`, no Metro bundler), which cannot resolve the barrel's chain of
// extensionless TypeScript imports. A leaf .json file is the one artifact
// Node has always been able to `require` natively, so it's the single
// source of truth for these three scheme strings; convex/auth.ts imports
// the same value through the normal barrel instead (its Convex bundler
// resolves TypeScript fine).
import appSchemes from "@klt-cyber/shared/src/constants/appSchemes.json";

// Dynamic config (over static app.json) so android.googleServicesFile can
// resolve to an EAS-hosted file environment variable in cloud builds, where
// the gitignored local file never exists on the build worker. See the
// GOOGLE_SERVICES_JSON env var (file type) uploaded per-environment via
// `eas env:create`, and AGENTS.md (secrets are never committed). Pattern
// per Expo's docs:
// https://docs.expo.dev/eas/environment-variables/faq/

// App variants (https://docs.expo.dev/build-reference/variants/): each EAS
// build profile sets APP_VARIANT so development, preview and production get
// their own name, package id and URL scheme and can be installed side by side
// on one device. Unset means production, so a missing variable can never ship
// a dev-labelled store build. Locally, apps/mobile/.env.local sets
// APP_VARIANT=development so `expo start --android` opens the dev client.
const APP_VARIANT = process.env.APP_VARIANT;
const IS_DEV = APP_VARIANT === "development";
const IS_PREVIEW = APP_VARIANT === "preview";

const idSuffix = IS_DEV ? ".dev" : IS_PREVIEW ? ".preview" : "";
const name = IS_DEV
  ? "KLT Cyber (Dev)"
  : IS_PREVIEW
    ? "KLT Cyber (Preview)"
    : "KLT Cyber Church";
const scheme = IS_DEV
  ? appSchemes.development
  : IS_PREVIEW
    ? appSchemes.preview
    : appSchemes.production;

// Declared separately (not inline in the ExpoConfig-typed literal below) so
// android.navigationBarColor — valid at runtime, absent from
// @expo/config-types — doesn't fail the outer literal's excess-property
// check; a variable reference isn't a "fresh" literal, so only structural
// assignability applies to it.
// One string for every calendar permission prompt the OS might show (spec
// 0010, AC-9 and AC-10). Written once rather than per key so the member reads
// the same promise whether iOS asks for full or write-only access.
const CALENDAR_PERMISSION_COPY =
  "KLT Cyber adds a church event or group activity to your calendar only when you tap Add to calendar, so your phone can remind you.";

// Store review (spec 0034, AC-20): Apple refuses vague permission text, and an
// app must not declare a permission it never uses. The photo picker needs the
// photo library and camera text, written for what the app actually does; the
// picker's default microphone permission (and Android's RECORD_AUDIO) is
// removed because the app never records. `false` deletes a key outright.
const PHOTOS_PERMISSION_COPY =
  "KLT Cyber opens your photos only when you choose a picture to upload, such as your profile photo.";
const CAMERA_PERMISSION_COPY =
  "KLT Cyber uses the camera only when you choose to take a picture to upload, such as your profile photo.";

const android = {
  package: `com.kltcyber.church${idSuffix}`,
  googleServicesFile: process.env.GOOGLE_SERVICES_JSON ?? "./google-services.json",
  adaptiveIcon: {
    backgroundColor: "#C10810",
    foregroundImage: "./assets/images/android-icon-foreground.png",
    backgroundImage: "./assets/images/android-icon-background.png",
    monochromeImage: "./assets/images/android-icon-monochrome.png",
  },
  edgeToEdgeEnabled: true as const,
  predictiveBackGestureEnabled: false,
  navigationBarColor: "#FFFFFF",
};

export default (): ExpoConfig => {
  const config: ExpoConfig = {
    name,
    slug: "klt-cyber",
    version: "1.0.0",
    orientation: "portrait",
    icon: "./assets/images/icon.png",
    scheme,
    userInterfaceStyle: "light",
    newArchEnabled: true,
    // TEMPORARY for the development profile only: `fingerprint` policy
    // (still used for preview/production, see AGENTS.md) fails EAS builds
    // since GOOGLE_SERVICES_JSON became an EAS-managed env var on 2026-09-24
    // — the CLI's local fingerprint precomputation (no access to that
    // dashboard var) and the remote build worker's (resolves it to an
    // absolute eas-environment-secrets path) permanently disagree. A static
    // string sidesteps it for local dev-client use, where OTA compatibility
    // matching doesn't apply anyway (Metro serves JS live). Revisit properly
    // (exclude the file from fingerprint tracking) as separate, unrelated work.
    runtimeVersion: IS_DEV ? "development" : { policy: "fingerprint" },
    updates: {
      url: "https://u.expo.dev/6f0edc13-211f-441d-a389-8f8996676df4",
    },
    ios: {
      bundleIdentifier: `com.kltcyber.church${idSuffix}`,
      supportsTablet: true,
      infoPlist: {
        // iOS 17 split calendar access into full and write-only, and
        // expo-calendar's own config plugin only writes the usage and
        // full-access keys (see node_modules/expo-calendar/plugin). The app
        // only ever writes an entry the member asked for, so the write-only
        // prompt is the one iOS should be able to show — without this key it
        // would have nothing to display and the request would fail.
        NSCalendarsWriteOnlyAccessUsageDescription: CALENDAR_PERMISSION_COPY,
        // Reign Radio keeps playing with the screen locked (spec 0019, AC-2).
        // Set here rather than through the expo-audio plugin: the installed
        // expo-audio 1.1.1 adds this mode only with `enableBackgroundRecording`,
        // which would also add a microphone foreground service this app must
        // not declare. Android needs nothing extra: expo-audio's own manifest
        // already declares its media playback foreground service.
        UIBackgroundModes: ["audio"],
      },
    },
    android,
    web: {
      output: "static",
      favicon: "./assets/images/favicon.png",
    },
    plugins: [
      "expo-router",
      [
        "expo-splash-screen",
        {
          image: "./assets/images/logo-circle.png",
          imageWidth: 128,
          resizeMode: "contain",
          backgroundColor: "#0C2154",
        },
      ],
      "@react-native-community/datetimepicker",
      // Face ID is never used: nothing is stored with requireAuthentication,
      // so no Face ID prompt text is declared (spec 0034, AC-20).
      ["expo-secure-store", { faceIDPermission: false }],
      "expo-notifications",
      // Reminders are never touched, only calendar events (spec 0034, AC-20).
      [
        "expo-calendar",
        { calendarPermission: CALENDAR_PERMISSION_COPY, remindersPermission: false },
      ],
      [
        "expo-image-picker",
        {
          photosPermission: PHOTOS_PERMISSION_COPY,
          cameraPermission: CAMERA_PERMISSION_COPY,
          microphonePermission: false,
        },
      ],
      // The Library's in-app audio player (spec 0015, AC-20). A NATIVE
      // module, so it does not reach a device over the air: adding it here
      // means every tester needs a fresh build from the manual "Build
      // (preview APK)" workflow before free audio can be played at all.
      // Feature 20 (Radio core) reuses the same dependency, so the native
      // build is paid for once.
      //
      // No microphone permission is configured deliberately: this app only
      // ever plays audio, it never records, and asking for a permission
      // nothing uses is how an app gets refused on review. expo-audio still
      // adds the microphone by default, so both are switched off here (spec
      // 0034, AC-20).
      ["expo-audio", { microphonePermission: false, recordAudioAndroid: false }],
      [
        "@sentry/react-native/expo",
        {
          // EU data residency org — sentry-cli needs the region host, not the
          // generic sentry.io one, for uploads to route correctly.
          url: "https://de.sentry.io/",
          organization: "klt-cyber",
          project: "klt-cyber-mobile",
        },
      ],
    ],
    experiments: {
      typedRoutes: true,
      reactCompiler: true,
    },
    extra: {
      router: {},
      eas: {
        projectId: "6f0edc13-211f-441d-a389-8f8996676df4",
      },
    },
    owner: "landrian12",
  };

  return config;
};
