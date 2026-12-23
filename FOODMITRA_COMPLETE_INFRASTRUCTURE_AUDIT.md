# FoodMitra Complete Infrastructure Audit

## Result

**NOT production-ready.** Local unit/regression suites and the web build pass,
but live Render reports a development environment, provider migrations were
not run, the current Android release APKs use the Android debug certificate,
and full live customer/vendor/rider/admin workflows were not exercised.

## Coverage and status

| Area | Status | Evidence / limitation |
|---|---|---|
| Backend regression coverage | PASS | `npm --prefix server test` passed after adding upload and Tiffin House document regressions |
| Local/private/public upload storage code | PASS | Focused local, ImageKit/Supabase mock, R2 compatibility, permissions, path traversal, upload/delete tests pass |
| Legacy local and R2 source reads for migration | FIXED | Cloud-configured migration reader now handles `/uploads/...` sources and raw private R2 keys; mock regression tests pass |
| Vendor gallery upload cleanup | FIXED | Storage cleanup referenced an unimported `createUploadStorage`; the missing import is fixed and its test passes |
| Tiffin House admin KYC access | FIXED | Admin list responses now return document availability only; protected preview endpoint requires `vendors:documents:read`; private cache headers and role checks are tested |
| Tiffin House new KYC uploads | NOT TESTED | Existing `/kyc` accepts document strings in JSON; no Tiffin House client upload form/API call was found. New submissions are not verified to pass through private storage |
| Customer application tests | PASS | 38 suites, 183 tests passed |
| Rider application tests | PASS | 2 suites, 4 tests passed, including environment-flag inlining |
| Admin/Vendor web panel tests/build | PASS | 4 web tests passed; Vite production build passed with a large-chunk warning |
| Customer/Rider Android release signing | FAIL-CLOSED, NOT VERIFIED | Release variants no longer select the debug signing config; both builds reject missing signing variables. Real release signing remains unverified without a production keystore |
| Customer/Rider Android debug builds | PASS | Both `assembleDebug` tasks succeeded after signing changes |
| APK install/launch | PASS, NETWORK BLOCKED | Both APKs installed and processes launched on the attached emulator; emulator network reported not connected |
| Local `npm run dev` startup | BLOCKED | Firebase, MongoDB, and menu-import worker initialized; API bind failed with `EADDRINUSE` because port 9000 was already occupied |
| Existing local health endpoint | PASS | Returned `environment: "development"` and MongoDB `connected` |
| Live Render health | FAIL | Live endpoint returned `environment: "development"`; dashboard settings could not be changed here |
| Live ImageKit/Supabase/R2 | NOT TESTED | No provider dashboard/credentials available for real upload, restart persistence, or deletion tests |
| Full live order/KYC/payment/COD/settlement workflows | NOT TESTED | No authenticated staging credentials or connected emulator network |

## Findings and root causes

1. **Production environment is not active on the deployed Render API.** The
   live health endpoint reports `development`. The health handler reflects
   `process.env.NODE_ENV`; `loadEnvironment.js` defaults an unset value to
   development, while `npm start`'s supervisor sets production. Render's actual
   start command/environment could not be inspected. Set `NODE_ENV=production`
   and use `npm start` under the `server` root, then verify after redeploy.
2. **Free-tier hosting is not a production deployment.** Render says Free
   instances are not for production, spin down after inactivity, and have
   ephemeral storage. Supabase Free can pause after inactivity. Free-only
   hosting is therefore a demo constraint, not a production guarantee.
3. **Release signing was unsafe and is now fail-closed.** Both Gradle release
   variants previously selected the Android debug signing config. They now
   require a configured keystore and credentials and reject a missing keystore
   file. `assembleRelease` without credentials fails with a clear configuration
   error for both apps; `assembleDebug` still succeeds. Previously generated
   release APKs remain debug-signed and must not be distributed. A correctly
   signed production artifact has not been built or verified.
4. **Tiffin House KYC submission contract is incomplete.** Existing KYC
   submission stores body strings rather than performing a private multipart
   upload. The admin read path is now protected, but a full client-side private
   upload/re-upload workflow still needs implementation and verification.
5. **No live persistence claim.** Provider calls were simulated in tests only.
   The migration utility was not run against production data, and no restart
   test against ImageKit/Supabase was possible.

## Deployment configuration

Use the exact variables in
[FOODMITRA_ENV_VARIABLE_REFERENCE.md](./FOODMITRA_ENV_VARIABLE_REFERENCE.md).
Recommended production storage is ImageKit public assets plus a private
Supabase bucket. Set Render's `NODE_ENV=production`, `TRUST_PROXY_HOPS=1`,
the five JWT secrets, MongoDB URI, exact CORS origins, and backend-only
provider credentials. Keep all development OTP flags disabled. Render Free
must remain a preview target only.

For static Admin/Vendor hosting, use the build configuration in
[FOODMITRA_FRONTEND_FREE_HOSTING.md](./FOODMITRA_FRONTEND_FREE_HOSTING.md).
For legacy objects, follow
[FOODMITRA_R2_MIGRATION_AND_ROLLBACK.md](./FOODMITRA_R2_MIGRATION_AND_ROLLBACK.md).

## Exact local verification

```bash
npm --prefix server test
npm --prefix server run test:upload-storage
npm --prefix server run test:environment
npm --prefix customerApp test -- --runInBand
npm --prefix riderApp test -- --runInBand
npm --prefix web-panel test
npm --prefix web-panel run build
```

Before the fail-closed signing change, both Android APKs were built with
`./gradlew assembleRelease`, installed with `adb install -r`, and launched with
`adb shell monkey`; signature inspection identified the debug certificate.
After the change, `assembleRelease` without signing variables correctly fails
for both apps, while `assembleDebug` succeeds for both. Production signing is
NOT TESTED because no production keystore was available. Network/API behavior
was not verified from the emulator.

Release builds require `FOODMITRA_ANDROID_KEYSTORE_FILE`,
`FOODMITRA_ANDROID_KEYSTORE_PASSWORD`, `FOODMITRA_ANDROID_KEY_ALIAS`, and
`FOODMITRA_ANDROID_KEY_PASSWORD` in a protected build environment. The
keystore path must resolve to an existing file. With those configured, build
using `cd customerApp/android && ./gradlew assembleRelease` and
`cd riderApp/android && ./gradlew assembleRelease`.

## Production-readiness assessment

**FAIL / BLOCKED.** The repository has verified code-level storage behavior,
but live production configuration, durable provider persistence, production
APK signing, Tiffin House upload integration, and cross-application live
workflows remain unresolved. Do not mark the ecosystem production-ready until
the blockers in
[FOODMITRA_PRODUCTION_READINESS_CHECKLIST.md](./FOODMITRA_PRODUCTION_READINESS_CHECKLIST.md)
are closed.
