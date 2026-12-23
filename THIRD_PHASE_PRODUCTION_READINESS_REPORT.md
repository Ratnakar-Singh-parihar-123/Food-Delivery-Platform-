# Third-Phase Production Readiness Report

## Executive Status

The repository has additional third-phase fixes, but production deployment is **not yet complete**.

Verified in this session:

- Backend syntax and focused OTP/document tests pass.
- Rider Jest tests pass.
- Web panel production build passes.
- Release APK builds, installs and launches on the available emulator.
- Production storage abstraction supports local disk and S3 configuration.
- Rider documents are no longer exposed by the generic public `/uploads` static route.
- Rider and Admin document file reads require authentication.
- Admin rider mutations and vendor document reads now require explicit permissions.

Not verified:

- Live Twilio OTP delivery.
- Live S3 credentials and signed document downloads.
- Render persistent disk after restart or redeployment.
- Complete browser workflows for Rider, Admin and Vendor.
- Production APK signing with a release keystore.
- Live Firebase configuration.

## Live Render Health

The live backend returned HTTP 200 and MongoDB connected:

```json
{
  "success": true,
  "environment": "development",
  "dependencies": {
    "mongodb": "connected",
    "redis": "disabled"
  }
}
```

This means `NODE_ENV=production` is not currently effective on the live service.

## Security Findings

| # | Severity | File | Lines | Vulnerability | Confidence |
|---|----------|------|-------|---------------|------------|
| 1 | HIGH | server/app.js; server/middleware/upload.js | 268-279; 87-103 | Rider KYC files were publicly accessible through `/uploads` | 9/10 |
| 2 | HIGH | server/routes/adminRiderRoutes.js; server/routes/riderRoutes.js | 27-47; 72 | Restricted admin roles could mutate rider state without rider permissions | 10/10 |
| 3 | HIGH | server/routes/adminVendorRoutes.js | 46-53 | Restricted admin roles could download private vendor KYC documents | 9/10 |

All three findings were addressed with route authentication/authorization or private document serving.

Additional security risks:

- The repository's server environment file contains deployment credentials and secret values. All JWT, Twilio and database credentials present in that file must be rotated before deployment.
- `npm audit --omit=dev` reports 30 production dependency vulnerabilities: 5 critical, 15 high and 10 moderate.
- The live Render service reports development mode.

## Root Causes

1. Rider documents were stored under public `/uploads` prefixes and served directly by `express.static`.
2. Admin rider mutation routes used `protectAdmin` only, so role permissions were not enforced.
3. Vendor KYC download routes used `protectAdmin` only.
4. Generic upload middleware used ephemeral disk storage and did not configure production persistence.
5. The live Render environment was not using `NODE_ENV=production`.
6. Production local/S3 upload settings were not guarded consistently against silent fallback.
7. The APK used the Android debug signing configuration.

## Files Changed

- `server/app.js`
- `server/controllers/adminRiderController.js`
- `server/controllers/riderController.js`
- `server/middleware/adminAuth.js`
- `server/middleware/upload.js`
- `server/models/RiderDocument.js`
- `server/routes/adminRiderRoutes.js`
- `server/routes/adminVendorRoutes.js`
- `server/routes/riderRoutes.js`
- `server/services/uploadStorage.js`
- `server/package.json`
- `server/package-lock.json`
- `server/tests/riderDocumentVerification.test.js`
- `server/tests/uploadStorage.test.js`
- `server/tests/vendorSecondPhase.test.js`
- `server/tests/developmentOtp.test.js`
- `server/tests/riderLoginOtp.test.js`
- `web-panel/adminPanel/pages/AdminRiders.jsx`
- `web-panel/src/api/adminApi.js`
- `riderApp/src/screen/Profile/RiderDocumentsScreen.jsx`
- `riderApp/src/utils/developmentOtp.js`
- `server/utils/developmentOtp.js`

## Implemented Fixes

### Render and Environment

- Render environment variables take precedence over the repository `.env`.
- Production storage configuration rejects missing disk/S3 settings.
- Production HTTP upload URL bases are rejected.
- S3 private uploads use `private, no-store` cache control.
- Local and S3 drivers are selected through `UPLOAD_STORAGE_DRIVER`.
- OTP fallback remains disabled unless all development conditions and the allowlist are satisfied.

### Private Document Storage

- `/uploads/documents`, `/uploads/riders/documents`, `/uploads/private`, and legacy vendor document URLs are blocked by static routing.
- Rider document reads require rider authentication and ownership.
- Admin document reads require `riders:read`.
- Rider and Admin document responses use `Cache-Control: private, no-store`.
- S3 document reads create short-lived signed URLs.
- Rider document re-upload clears previous database status and retains verification history.
- Old files are deleted only after the replacement database record has been saved.

### Admin Authorization

- Rider list/detail/stat routes require `riders:read`.
- Rider approve/reject/block/unblock/status routes require `riders:manage`.
- Rider document verification/rejection routes require `riders:manage`.
- Vendor private registration documents require `vendors:documents:read`.
- The rider `/admin/status` route now requires `riders:manage`.

### OTP

- Production never exposes OTP fallback.
- Fallback requires `NODE_ENV=development`.
- Fallback requires `RIDER_DEV_OTP_FALLBACK_ENABLED=true`.
- Fallback requires `SHOW_TEST_OTP=true`.
- Fallback requires an explicit allowlisted rider phone.
- OTP values remain stored only as HMAC hashes.
- Expiry, resend cooldown, send limits and verification attempt limits remain enforced.

## Storage Configuration

### Render Persistent Disk

```env
NODE_ENV=production
UPLOAD_STORAGE_DRIVER=local
UPLOAD_STORAGE_DIR=/var/data/foodmitra/uploads
PUBLIC_UPLOAD_URL_BASE=https://food-delivery-platform-ypx6.onrender.com
RIDER_DEV_OTP_FALLBACK_ENABLED=false
RIDER_DEV_OTP_PHONES=
TRUST_PROXY_HOPS=1
```

Render disk mount:

```text
Mount path: /var/data/foodmitra
Size: at least 10 GB
```

The upload directory is:

```text
/var/data/foodmitra/uploads
```

### S3-Compatible Storage

```env
NODE_ENV=production
UPLOAD_STORAGE_DRIVER=s3
UPLOAD_S3_BUCKET=
UPLOAD_S3_REGION=
UPLOAD_S3_ENDPOINT=
UPLOAD_S3_FORCE_PATH_STYLE=false
UPLOAD_S3_ACCESS_KEY_ID=
UPLOAD_S3_SECRET_ACCESS_KEY=
PUBLIC_UPLOAD_URL_BASE=https://cdn.foodmitra.example
RIDER_DEV_OTP_FALLBACK_ENABLED=false
RIDER_DEV_OTP_PHONES=
TRUST_PROXY_HOPS=1
```

If instance credentials or the AWS credential provider chain are used, omit the access key and secret key variables.

## Required Render Configuration

Set these in the Render service:

```env
NODE_ENV=production
MONGODB_URI=
JWT_ADMIN_SECRET=
JWT_VENDOR_SECRET=
JWT_CUSTOMER_SECRET=
JWT_RIDER_SECRET=
JWT_HOUSE_TIFFIN_SECRET=
CLIENT_URL=
TWILIO_ACCOUNT_SID=
TWILIO_AUTH_TOKEN=
TWILIO_PHONE_NUMBER=
RIDER_DEV_OTP_FALLBACK_ENABLED=false
RIDER_DEV_OTP_PHONES=
TRUST_PROXY_HOPS=1
UPLOAD_STORAGE_DRIVER=
UPLOAD_STORAGE_DIR=
PUBLIC_UPLOAD_URL_BASE=
```

`UPLOAD_STORAGE_DRIVER` must be `local` or `s3`. Without it, production startup rejects upload configuration.

Twilio API keys in the repository environment must be rotated if they were ever used outside this environment.

## Tests

| Test | Status |
|---|---|
| Development OTP gate and expiry | PASS |
| Rider OTP persistence, cooldown and attempt limits | PASS |
| Rider document verification, rejection and re-verification | PASS |
| Local persistent upload save/delete | PASS |
| Production storage configuration guards | PASS |
| Vendor cross-vendor ownership check | PASS |
| Admin rider permission checks | PASS |
| Rider App Jest suite | PASS |
| Web panel Vite production build | PASS |
| Backend syntax checks | PASS |
| Release APK build | PASS |
| Release APK installation and launch | PASS |
| Live production backend health | PASS |
| Live Render environment | FAIL — service reports `development` |
| Live Twilio delivery | BLOCKED — live credentials/delivery not available |
| S3 signed document download | BLOCKED — no credentials/bucket |
| Persistent disk restart/redeployment | BLOCKED — no disk mounted/configured |
| Complete Admin browser workflow | NOT TESTED |
| Complete Vendor browser workflow | NOT TESTED |
| Live Rider registration/document workflow | BLOCKED |
| Production APK signing | BLOCKED — debug keystore remains configured |
| Live Firebase integration | NOT TESTED |
| Full customer regression suite | NOT TESTED |

## APK Status

The release APK was built successfully and installed on `emulator-5554`.

APK:

```text
riderApp/android/app/build/outputs/apk/release/app-release.apk
```

Current release signing:

```text
FAIL: Android debug signing remains configured in build.gradle
```

Build command:

```bash
cd riderApp/android
./gradlew clean assembleRelease
```

Installation command:

```bash
adb install -r riderApp/android/app/build/outputs/apk/release/app-release.apk
```

Launch command:

```bash
adb shell monkey -p com.riderapp -c android.intent.category.LAUNCHER 1
```

Rider `.env` uses:

```env
EXPO_PUBLIC_API_BASE_URL=https://food-delivery-platform-ypx6.onrender.com/api/2026
```

Release OTP fallback is not enabled by a public fallback variable.

## Remaining Deployment Requirements

1. Set `NODE_ENV=production` on Render.
2. Rotate all exposed JWT, database and Twilio credentials.
3. Configure Render persistent disk or S3.
4. Set valid Twilio credentials and test live SMS delivery.
5. Configure and verify Firebase.
6. Create a release signing keystore and update `android/app/build.gradle`.
7. Run live Admin and Vendor browser integration tests.
8. Run live Rider registration through login approval.
9. Verify uploads and private documents after restart and redeployment.
10. Remediate or document the 30 production dependency vulnerabilities reported by npm audit.
