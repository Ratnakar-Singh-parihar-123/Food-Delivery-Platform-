# Final production audit report

Audit date: 2026-12-10

## Verdict

**NOT READY**

The repository contains substantial implemented functionality and the automated suites/builds pass, but production/sandbox evidence is incomplete. The release is not approved until secrets are rotated, live provider verification is complete, MongoDB replica/backup recovery is validated, and mobile physical-device checks are performed.

## Evidence summary

| Area | Evidence |
|---|---|
| Backend suite | Passed after audit fixes |
| Web build/test | Passed |
| Vendor Jest | 7 suites, 18 tests passed |
| Customer Jest | 32 suites, 155 tests passed |
| Rider Jest | 2 suites, 3 tests passed |
| Android debug builds | Customer, Vendor and Rider assembled successfully |
| iOS | Xcode is available, but no `.xcodeproj` or `.xcworkspace` exists in the app directories |
| Provider sandbox | Not verified with live Razorpay credentials or real test payments |
| Physical cash | Not verified with people/accounts |
| MongoDB replica | Integration test is blocked by missing replica URI/environment |

## Findings

### Critical

**C1 — Local secret material existed in tracked/untracked environment files.**

- Confirmed real-looking MongoDB, JWT, Razorpay, webhook, Twilio and Firebase private-key values existed in the local `server/.env`.
- `server/.env` is ignored/untracked.
- `customerApp/.env` and `web-panel/.env` were tracked and have been removed from the Git index.
- `customerApp/android/app/google-services.json` was tracked and has been removed from the Git index.
- No secret values are included in this report.
- Operator action: rotate every credential exposed in local/provider systems, then remove/replace the local environment file values.

Affected: `server/.env`, `customerApp/.env`, `web-panel/.env`, `customerApp/android/app/google-services.json`, repository ignore rules.

### High

**H1 — Registration fee callback verification now fetches provider state.**

- Callback verification validates HMAC, provider payment status, order ID, paise amount and INR currency.
- Captured and failed payment webhook handling was added.
- Live provider capture is still pending external sandbox evidence.

Affected: `server/services/registrationFeeService.js`, `server/controllers/webhookController.js`.

**H2 — Provider and replica-set verification is incomplete.**

- Razorpay Route, transfer, refund and webhook provider behavior is not live-verified.
- MongoDB replica integration is blocked until `MONGODB_REPLICA_URI` and a replica-set MongoDB instance are available.

**H3 — Physical-device and iOS verification is incomplete.**

- Android debug builds passed.
- iOS has no native project/workspace in the inspected app directories.
- Push notifications, permissions, OTP, slow network and app restart require physical/simulator evidence.

### Medium

**M1 — QR management uses a URL rather than a server-uploaded Admin QR asset.**

- The registration fee configuration stores `qrImageUrl` and UPI details.
- A server upload endpoint for a QR file is not implemented.

Affected: `server/models/RegistrationFeeConfiguration.js`, `web-panel/adminPanel/pages/Payments/AdminRegistrationFees.jsx`.

**M2 — Health endpoint was shallow.**

- MongoDB and Redis readiness have now been added to health and `/ready`.

Affected: `server/app.js`.

**M3 — Redis startup is non-blocking.**

- Redis failure falls back to cache bypass behavior.
- Readiness now reports Redis status when configured.

Affected: `server/services/redisCache.js`.

### Low

**L1 — Web bundle chunk size warning remains.**

- The web build emits one large JavaScript chunk warning.

**L2 — Flutter/Expo/EAS signing files are not verified.**

- Signing and store credentials must be checked outside source control.

## Fixes completed

- Registration fee provider verification now requires captured status and exact amount/currency/order.
- Registration fee captured/failed webhook handling was added.
- Vendor COD short/excess discrepancies are reported in remittance summaries.
- Admin COD confirmation accepts physical receipt in paise.
- Vendor COD reconciliation endpoint and UI were added.
- Vendor and Admin event cancellation paths were added.
- Webhook lifecycle test fixture now mocks registration fee updates.
- MongoDB/Redis readiness endpoints were added.
- Tracked environment/provider configuration files were removed from the Git index.
- Sensitive environment files remain locally available for development and are ignored.

## Reproduction commands

```bash
cd server && npm test
cd web-panel && npm test && npm run build
cd vendorApp && npm test -- --runInBand
cd customerApp && npm test -- --runInBand
cd riderApp && npm test -- --runInBand
cd customerApp/android && ./gradlew assembleDebug
cd vendorApp/android && ./gradlew assembleDebug
cd riderApp/android && ./gradlew assembleDebug
```
