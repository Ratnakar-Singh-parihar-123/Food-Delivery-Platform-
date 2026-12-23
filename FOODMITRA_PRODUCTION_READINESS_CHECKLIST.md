# FoodMitra Production Readiness Checklist

## Release status

**NO-GO for production.** Automated code suites pass, but multiple deployment
and external-integration gates remain open.

## Backend and Render

- [ ] **FAIL:** Set Render `NODE_ENV=production`. The live health endpoint
  currently reports `development`.
- [ ] Use root directory `server` and start command `npm start`; verify the
  menu-import worker also starts.
- [ ] Use a production-capable Render plan. Render Free is documented as not
  for production and cannot attach a persistent disk.
- [ ] Set `MONGODB_URI`, all role JWT secrets, `CLIENT_URL`, and
  `TRUST_PROXY_HOPS=1`.
- [ ] Keep `SHOW_TEST_OTP=false`,
  `RIDER_DEV_OTP_FALLBACK_ENABLED=false`, and
  `RIDER_DEV_OTP_PHONES` empty.
- [ ] Verify post-deploy health returns `environment: "production"`.
- [ ] Verify logs do not contain OTPs, tokens, private keys, or payment secrets.

## Uploads and privacy

- [ ] Configure `PUBLIC_UPLOAD_STORAGE_DRIVER=imagekit` and
  `PRIVATE_UPLOAD_STORAGE_DRIVER=supabase`.
- [ ] Configure ImageKit credentials and a private Supabase bucket; confirm
  startup reports the bucket is private.
- [ ] Run migration dry-run, review all inventory/errors, apply in batches,
  compare checksums, and test after an API restart.
- [ ] Verify unauthenticated, customer, unrelated rider/vendor, and
  restricted-admin access to each private document route.
- [ ] **NOT COMPLETE:** Implement and test Tiffin House KYC multipart upload
  and re-upload. Current KYC submission accepts document URL strings.
- [ ] Keep old local source files until rollback and persistence checks pass.
- [ ] Do not use a Render ephemeral filesystem for uploads. A mounted disk at
  `/var/data` is only relevant for migrating old local files; current
  production storage rejects local drivers.

## Web and mobile clients

- [ ] Set web `VITE_API_BASE_URL`, `VITE_API_ORIGIN`, and `VITE_STATIC_BASE` to
  the deployed HTTPS backend.
- [ ] Set customer `API_BASE_URL`, `SOCKET_URL`, and restricted client Maps key.
- [ ] Set Rider `EXPO_PUBLIC_API_BASE_URL`; keep both public OTP flags false.
- [ ] Provide a production release keystore through protected build
  environment variables and build/test signed release APKs. Both apps now
  fail closed rather than using the debug key when release signing is missing.
  Previously generated release APKs remain debug-signed and must not be
  distributed.
- [ ] Install on a network-enabled emulator/device and test API, OTP, images,
  maps, payments, and persisted sessions with staging credentials.
- [ ] Verify Firebase project configuration and push delivery on real devices.

## Integrations and business workflows

- [ ] Verify Twilio/email OTP, expiry, resend/attempt limits, and production
  rate limits using provider credentials.
- [ ] Verify Razorpay test/live payment and webhook signatures, refunds, and
  idempotency.
- [ ] Verify Google Maps directions/geocoding and key restrictions.
- [ ] Execute customer → vendor → rider → customer delivery in a staging
  environment.
- [ ] Execute rider and vendor KYC submission, individual review, rejection,
  re-upload, approval, activation, and login.
- [ ] Execute online and COD orders, COD reconciliation, commissions,
  settlements, and payout workflows.
- [ ] Verify notifications, support, audit logs, and role permissions with
  accounts for each role.

## Tests and builds actually performed

- Backend full regression suite: PASS.
- Upload storage/private-document regression suite: PASS.
- Environment configuration tests: PASS.
- Customer app: 38 suites, 183 tests PASS.
- Rider app: 2 suites, 4 tests PASS.
- Web panel: 4 tests PASS; production build PASS with large-bundle warning.
- Customer and Rider `assembleRelease` without signing variables: expected
  configuration failure; both report the missing required signing variables.
- Customer and Rider `assembleDebug`: PASS after the signing changes.
- Production release signing: NOT TESTED; no production keystore or signing
  credentials were available.
- Emulator install/launch: PASS for both APKs; emulator network unavailable,
  so API functionality is NOT TESTED.
- Fresh `npm run dev`: BLOCKED by `EADDRINUSE` on port 9000. Firebase,
  MongoDB, and the menu-import worker initialized before the bind failure.
- Live Render health: FAIL (`environment: "development"`).
- Live provider uploads and full cross-app flows: NOT TESTED.

## Exact local APK build/install commands

Debug APKs can be built and installed with:

```bash
cd customerApp/android && ./gradlew assembleDebug
cd riderApp/android && ./gradlew assembleDebug
adb install -r customerApp/android/app/build/outputs/apk/debug/app-debug.apk
adb install -r riderApp/android/app/build/outputs/apk/debug/app-debug.apk
```

For production builds, securely configure all four variables in the build
environment (do not commit them), then run:

```bash
cd customerApp/android && ./gradlew assembleRelease
cd riderApp/android && ./gradlew assembleRelease
```

Required variables: `FOODMITRA_ANDROID_KEYSTORE_FILE`,
`FOODMITRA_ANDROID_KEYSTORE_PASSWORD`, `FOODMITRA_ANDROID_KEY_ALIAS`, and
`FOODMITRA_ANDROID_KEY_PASSWORD`. The keystore file must exist at the supplied
path. Release signing has not been verified because no production keystore was
available.

The emulator was launched using:

```bash
adb shell monkey -p com.customerapp 1
adb shell monkey -p com.riderapp 1
```

Do not label or distribute debug APKs as production-signed.

## Free-tier decision

Render Free, Supabase Free, and other free tiers have sleep, pause, quota, and
support limitations. Free-tier hosting is suitable only for development or a
demo, not a production food delivery platform with payments, OTP, persistent
KYC, and time-sensitive orders. See
[FOODMITRA_FREE_TIER_USAGE_AND_LIMITS.md](./FOODMITRA_FREE_TIER_USAGE_AND_LIMITS.md).
