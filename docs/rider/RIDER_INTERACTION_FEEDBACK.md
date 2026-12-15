# Rider App Interaction and Feedback

## Server-backed behavior

- Authentication routing uses stored rider session state and rider approval/profile/document status.
- Order actions call existing Rider order APIs and reload state after accepted server operations.
- Earnings and payout screens consume existing backend Rider financial endpoints.
- COD and remittance surfaces remain tied to backend ledger/status rules.
- Document upload and profile mutations use existing Rider API functions and report API failures.
- Registration fee and online/offline behavior are not replaced by local fake success states.

## Feedback and states

- Loading, unavailable, retry, permission, and empty states are implemented across the app.
- Authentication and network failures use explicit navigation or retry actions where available.
- Maps do not fabricate rider coordinates when GPS fails.
- Screenshots exist for GPS-disabled and permission-denied recovery states, but permission behavior was not re-run in this session.

## Phase 11 lifecycle fixes

Stable callbacks and effect dependencies were added for:

- Rider authentication startup.
- Welcome and logo animations.
- Rejected application animation.
- Document upload image-picker availability.
- Profile creation data loading.
- Track-map marker fitting and current-location lookup.
