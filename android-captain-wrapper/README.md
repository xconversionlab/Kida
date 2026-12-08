# Kida Captain Android app

This wrapper produces a separate Android installation for the Captain workspace.

- Android application ID: `com.xconversionlab.kida.captain`
- Display name: `Kida Captain`
- Native runtime: Capacitor 8
- Launch route: `/captain`
- Backend: same Kida database and authenticated booking APIs used by the customer application

## Runtime

The app loads the deployed Captain route from the Kida web application, so an internet connection is required. Customer, Captain and Operations accounts have distinct email identities, using the shared Better Auth identity provider and server-enforced portal assignment. A Captain must register with an email dedicated to the Captain app and be approved by Operations before accepting rides.

Location permission is needed while online. Location is tracked while the app is active and location permission is granted; guaranteed background tracking after the app is closed is not included. The customer booking flow, Captain approval, GPS and real payment settlement must be tested with approved accounts before live operations.

## Build

GitHub Actions workflow `.github/workflows/build-kida-captain-apk.yml` builds a debug-signed APK and uploads it as `kida-captain-debug-apk`.

The debug APK is for internal/client testing and sideloading. Play Store release requires a separately managed signing key and production operational integrations.

## Download the latest test APK

1. Open the repository's **Actions** tab.
2. Select **Build Kida Captain APK**.
3. Open the newest successful run for `feature/captain-app`.
4. Download the `kida-captain-debug-apk` artifact and extract `app-debug.apk`.
5. Transfer the APK to an Android device and install it. Android may ask you to allow installation from that source.

The workflow builds a debug-signed internal testing APK. It is not a Play Store release build.
