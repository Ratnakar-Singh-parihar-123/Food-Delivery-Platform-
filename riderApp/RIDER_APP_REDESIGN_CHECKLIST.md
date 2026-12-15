# FoodMitra Rider App Redesign Checklist

## Design reference

- [x] Inspected the supplied ZIP and Rider app assets.
- [x] Confirmed that usable Google Stitch exports were unavailable. The UI follows the existing FoodMitra orange, cream and white brand; pixel-perfect Stitch matching is not claimed.

## Final polish status

- [x] Home: online/offline and loading/error states; retryable network failure; no fabricated earnings or fallback coordinates.
- [x] Location recovery: GPS-disabled and permission-denied guidance/routes; Rider, Vendor and Customer are represented separately in the delivery flow.
- [x] Orders: existing active/history/detail flows retained; incoming-order countdown cleanup and accept/reject flow retained.
- [x] Earnings: real backend data retained; corrected clipped COD settlement action.
- [x] Profile and Settings: shared logout confirmation; removed fake profile/bank values.
- [x] Documents: preview and unavailable-image states; document routes retained.
- [x] Login and OTP: removed user-facing development OTP disclosure and fixed targeted hook lint issues.
- [x] Support and Report Issue: clear unavailable/backend-dependent messaging; removed unverified contact details and fake success behavior.
- [x] Notifications, support, report issue, document preview and location recovery screens/routes are present.
- [x] Reviewed existing Splash, Welcome, Profile Creation, Document Upload and Pending Approval screens. These were retained; onboarding screens were not fully emulator-verified in this pass.

## Emulator review and screenshots

Screenshots are in [`screenshots/final-polish/`](./screenshots/final-polish/):

- [x] Home, Orders, Earnings and Profile.
- [x] Documents, Document Preview, Bank Details and Settings.
- [x] Support, Report Issue, Notifications and Login.
- [x] Welcome and logout confirmation.
- [x] GPS-disabled Home/recovery and network-error states.
- [x] Emulator location was restored to enabled and both coarse/fine permissions were granted.
- [ ] Incoming Order screenshot and live accept/reject/countdown verification: no genuine incoming order arrived; none was fabricated.
- [ ] Permission-denied recovery was implemented but not independently verified because the emulator permission flow did not reliably reproduce the state.
- [ ] Registration, document submission and approval screens were not traversed end-to-end on the emulator.

## Backend-dependent limitations

- [ ] Notifications feed requires an implemented backend endpoint.
- [ ] Report Issue submission requires a support-ticket endpoint; the UI explicitly does not claim successful submission.
- [ ] Current document image URLs did not render on the emulator; the UI reports unavailable images rather than displaying blank previews.
- [ ] Incoming-order runtime behavior still needs verification against a real backend order.

## Validation

- [x] TypeScript check passed.
- [x] Jest passed: 1 suite, 1 test.
- [x] Targeted ESLint completed with no errors; existing style warnings remain.
- [x] Android debug APK build succeeded; APK installed and app launched on `emulator-5554`.
- [x] `git diff --check` passed.
