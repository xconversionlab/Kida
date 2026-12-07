# Kida Google Play release gate

The Customer and Captain apps are **separate packages**:
- Customer: `com.xconversionlab.kida`
- Captain: `com.xconversionlab.kida.captain`

The current native projects are Capacitor shells that load the deployed Kida server. A successful Android build alone does not prove the server, dispatch, mapping, payment, or emergency flow is production-ready.

## Android App Bundle workflow

Run **Actions → Build Kida signed Google Play bundles → Run workflow** with `customer` or `captain`. The workflow creates a signed `.aab` artifact after the repository owner configures these Actions secrets:

- `KIDA_PLAY_KEYSTORE_BASE64` — base64 of a properly protected Android upload signing keystore
- `KIDA_PLAY_STORE_PASSWORD` — keystore password
- `KIDA_PLAY_KEY_ALIAS` — upload-key alias
- `KIDA_PLAY_KEY_PASSWORD` — key password

The keystore must be secured and backed up privately. **Never commit signing keys or passwords.** Keep distinct Play Store listings for the two package names. Enable Play App Signing. Never upload a debug APK as a release.

## Must pass before production-track submission

- Android target API is compliant with the current Play target requirement; verify generated Gradle properties and final bundle.
- Use a stable **production** HTTPS domain and release configuration, not the temporary Vercel preview branch URL currently embedded in the APK wrappers.
- Replace public demonstration tile/geocoding/routing servers with commercial-permitted providers, and conduct on-device road-routing and GPS tests.
- Verify account creation, sign-in, deletion request, data retention, privacy-policy URLs, Data safety declarations and permission rationale against actual behavior.
- Verify full customer booking → eligible Captain offer → acceptance → trip PIN → tracked trip → completion → Operations history against the actual production database.
- Fully implement and test payment capture, driver ledger, reconciliation, refunds and payouts before collecting money.
- Confirm jurisdiction-specific commercial transport approvals, insurance, operational safety response, incident escalation, document verification and support staffing.
- Verify Captain foreground/background location needs and policy declarations; do not request background location unless justified and implemented in a compliant native foreground service.
- Conduct device and accessibility testing, crash monitoring, security assessment, load tests and Play closed/internal testing as applicable.

**Status:** The signing workflow is prepared; do not mark either application production-ready until the above gates are verified and signed bundles build successfully.
