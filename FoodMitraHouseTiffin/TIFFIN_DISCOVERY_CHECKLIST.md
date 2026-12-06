# Tiffin House Customer Discovery Checklist

## Workflow and eligibility

- [x] New houses default to pending approval, active, offline, and location
  status `pending`.
- [x] Vendor profile/pin/address changes submit a location for review.
- [x] Saving an unchanged location or address no longer re-submits it; tests
  verify the verified state is preserved.
- [x] Admin location verification and correction transitions are covered by
  backend contract tests. Vendor edits still require review; no approval is
  bypassed.
- [x] Going online requires approved and active status. Offline remains
  available. Online status alone does not establish customer visibility.
- [x] Nearby discovery requires an approved, active, online house, valid
  coordinates, verified (or legacy-missing) location status, applicable service
  area, and at least one available meal priced above zero.
- [x] Discovery pricing is the minimum positive price among available meals.
  Empty or invalid-price meal sets do not create a customer listing or a
  misleading price.
- [x] The Vendor Home dashboard reports discovery blockers. Kitchen Profile
  shows location review status and an admin correction reason when present.
- [x] New meal creation verifies the authenticated parent house is still
  approved and active. Existing orphan meal records were not modified or
  deleted; the customer discovery join excludes them.
- [x] Admin available-meal counts now use the same available-and-positive-price
  eligibility rule as customer discovery.

## Development data and live verification

- [x] Read-only development-data audit found three approved and active houses;
  all were offline. One had two available meals with a minimum price of ₹123
  and a `submitted` location. Three additional meals referenced an orphaned
  house.
- [ ] No genuinely eligible development house was available for an end-to-end
  customer discovery response. Do not approve, verify, activate, or online a
  house just to create a test fixture.
- [ ] Capture raw Home and Work Tiffin API responses once eligible development
  data and authorized credentials are available.
- [ ] Test GPS and manual map-pin selection on an authenticated Android device.
  The profile screen supports GPS and a draggable map marker, but this was not
  verified interactively in this audit.
- [ ] Visually inspect Vendor Home and Kitchen Profile on small and large
  Android devices. The Android build passed, but no authenticated vendor
  session was available for device-level screen QA.
- [x] Tiffin nearby results are not Redis-cached. Restaurant nearby cache keys
  are location/policy-specific and have separate invalidation behavior; this
  does not make Tiffin responses cache-verified.

## Verification

- [x] `node server/tests/houseTiffinContracts.test.js` — passed, including
  discovery readiness, positive-price meal filtering, location-state
  preservation, meal-creation parent guard, and online/offline gates.
- [x] Full backend `npm test` — passed.
- [x] Customer App Jest — 29 suites / 106 tests passed.
- [x] Vendor App Jest — 2 suites / 4 tests passed. The app smoke test mocks
  `react-native-maps`, whose native TurboModule is unavailable in Jest.
- [x] Targeted Customer App ESLint — 0 errors, 5 inline-style warnings.
- [x] Targeted Vendor App ESLint — 0 errors, 12 warnings (existing inline-style
  and alert warnings); the new readiness helper and tests have no reported
  errors.
- [x] Customer and Vendor Android `assembleDebug` builds — passed.
- [x] `git diff --check` — passed.

## Readiness

The code-level blockers and vendor messaging are improved, but customer
discovery is not verified for production. The development dataset had no
eligible online house; raw address-specific responses and interactive GPS/map
verification remain outstanding. No production data was changed and nothing
was deployed.
