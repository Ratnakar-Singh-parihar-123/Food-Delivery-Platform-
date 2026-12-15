# Admin Known Limitations

## External verification required

- Real Admin login/session expiry and role behavior.
- Live browser responsive and accessibility QA.
- Razorpay sandbox capture/refund/settlement behavior.
- Firebase notification delivery.
- Google Maps and live rider location.
- Socket.IO live order and notification events.
- MongoDB production topology, backup restoration, and historical totals.
- Live COD collection and Admin handover.
- Live registration-fee, settlement, payout, and refund state.

## Code limitations

- Full web-panel ESLint currently reports 315 errors and 13 warnings.
- Unsupported routes remain explicit placeholders rather than backend-connected modules.
- Unsupported dashboard metrics are omitted because no corresponding backend contract was confirmed.
- No Docker deployment assets were found.
- Tracked `server/.env` requires credential remediation before production use.

## Screenshots and device evidence

No new browser screenshots or physical-device visual session were performed in Phase 12. The production build and automated tests are not evidence of visual or live-integration correctness.
