# Testing and known issues

Verification status below reflects the latest local checks available for this task. Passing unit/build checks are not equivalent to provider, database, E2E, or device verification.

## Passed

| Command/check | Result |
|---|---|
| `cd server && npm test` | Passed the configured backend suite, including order lifecycle, payment/webhook signatures, checkout/commission calculations, tenant/security checks, gallery schema/moderation, bookings, and feature subscriptions. |
| `cd server && node tests/vendorSettlement.test.js` | Passed mocked Route account assessment, unverified-account hold, payment-bound transfer amount/source/recipient checks, provider failure, partial/full reversal, and duplicate-confirmation idempotency checks. Included in `npm test`. |
| `cd server && node tests/webhookLifecycle.test.js` | Passed signed duplicate webhook delivery handling; a processed event did not reapply payment state. Included in `npm test`. |
| `cd server && node tests/eventSettlement.test.js` | Passed event-settlement paise/refund/snapshot unit checks. |
| Backend `node --check` on settlement/payment controllers and services | Passed. |
| `cd customerApp && npm test -- --runInBand` | 19 suites and 59 tests passed. |
| `cd customerApp && node_modules/.bin/expo export --platform all --output-dir /tmp/foodmitra-customer-export` | Android and iOS Metro bundles exported. Temporary output was removed after inspection. |
| `cd customerApp && npm run lint` | Completed with 0 errors and 57 warnings. |
| `cd web-panel && npm run build` | Passed; Vite reports a large JavaScript chunk warning. |
| Targeted gallery lint: `cd web-panel && npx eslint src/utils/helpers.js vendorPanel/components/VendorGalleryEditor.jsx adminPanel/pages/AdminGalleryReview.jsx` | Passed. |
| Gallery static image check | A locally stored image loaded through the helper-built `/uploads/vendors/gallery/...` URL in a browser (800×478). This verifies local static serving and URL construction, not authenticated Admin moderation. |
| Replica-set YAML parsing | Parsed successfully using Ruby YAML. Docker Compose did not run. |

## Failed

- `cd web-panel && npm run lint` reports **341 errors and 13 warnings** across the full web panel. The three gallery-fix files and targeted finance files passed their scoped lint checks; this full-project failure was not broadly cleaned up in the gallery/docs task.
- `git diff --check` reports trailing whitespace in `customerApp/android/settings.gradle` lines 1 and 11. That unrelated existing workspace change was not modified.

## Blocked / not run

- **Replica-set integration:** `cd server && node tests/eventSettlement.integration.test.js` stopped at its environment guard because `MONGODB_REPLICA_URI` is unset. `docker` is not installed; `mongod` and `mongosh` are absent. Concurrency, duplicate transfer confirmation, rollback, and transaction assertions have therefore not been run against MongoDB here.
- **Razorpay provider flows:** local signature and mocked settlement tests passed. No Razorpay API call, payment, refund, or bank transfer was made. Successful/failed provider test payments and merchant Route activation remain unverified; keep `RAZORPAY_ROUTE_ENABLED=false` until provider confirmation.
- **Gallery E2E:** the existing gallery test covers two mocked file uploads and schema validation; moderation tests cover approved-only visibility. Five-image upload through authenticated Vendor UI, Admin review/approve/reject, Customer API visibility, and cross-vendor denial were not exercised end-to-end.
- **Financial reconciliation:** unit calculations and override/fallback checks passed; database-backed Admin report filters and totals were not reconciled against actual ledger records.
- **Device verification:** the Android emulator was offline and no iOS simulator was booted. No real device/emulator layout, navigation, payment UI, or image-loading review was performed.
- Rider and House Tiffin app test suites were not run during this verification.

## Gallery image root cause and fix

The Admin gallery component used the shared `buildImageUrl` helper. In local configuration, `VITE_STATIC_BASE` was absent while `VITE_API_BASE_URL` pointed at the local API. The old helper nevertheless defaulted to the production API origin, so locally uploaded relative paths were requested from the wrong server. The helper now derives the static origin from `API_BASE_URL` (or a configured static origin), strips any API path, and avoids a production loopback static URL. Vendor gallery previews now use the same helper.

The Admin review card now presents a loading state, a broken/missing-image fallback, and a link to open the full-size image. A local gallery file was successfully loaded in the browser through the corrected helper URL. The local Admin route redirected to login; no Admin credentials were submitted. A browser request from `127.0.0.1:5173` was rejected by the backend CORS allowlist, which permits `localhost:5173`; that hostname mismatch was not treated as an application image failure. **The authenticated Admin review workflow and deployed image URL remain unverified.**

## Remaining known issues / limitations

- Local Multer upload files need durable production storage. The production hosting disk/persistence arrangement was not verified.
- The full web-panel lint backlog remains.
- Bundle output is over Vite's default 500 kB chunk warning threshold.
- Paid table reservations are not implemented; current reservations use zero fee and `not_required` payment.
- General event cancellation/refund workflow is not present; only the late-payment refund path is implemented.
- House Tiffin OTP behavior and some Admin placeholder routes need separate implementation/verification; see source comments and `web-panel/src/App.jsx`.
- Rider payout records may be requested and Admin-approved, but actual bank payout processing is explicitly unavailable (HTTP 503) until a provider integration is configured.

## Manual release checklist

- [ ] Start the replica set and run the integration test against a disposable test DB.
- [ ] Authenticate as two Vendors and verify gallery ownership isolation.
- [ ] Upload five valid gallery images; reject invalid MIME and oversized files.
- [ ] Review/approve/reject images as Admin and verify customer-visible gallery output.
- [ ] Run payment order/signature/webhook tests using Razorpay test credentials only.
- [ ] Reconcile food/event commission, payable, refund, and settlement totals against MongoDB ledger records.
- [ ] Test API/static URLs in staging with persistent upload storage.
- [ ] Boot Android and iOS devices/simulators and verify navigation, overflow, loading/error states, images, booking and payment flows.
- [ ] Resolve web lint findings and review bundle splitting/performance.
- [ ] Complete staging smoke tests and deployment/rollback checks before production.
