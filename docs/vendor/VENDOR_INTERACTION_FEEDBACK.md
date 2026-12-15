# Vendor App Interaction and Feedback

## Confirmed behavior

- Order accept, reject, and status actions call the vendor order API and reload order details only after the request succeeds.
- Menu add/edit/delete operations remain server-backed and show native error feedback on API rejection.
- Gallery, menu images, and smart-menu imports validate file type/size and report server/upload failures.
- Booking settings, event quotes, room updates, and schedule changes show success only after server operations resolve.
- Registration fee verification requires a provider order and backend verification; cancellation does not claim payment success.
- Subscription and feature access similarly rely on backend verification.
- Service-area submission remains pending for Admin review and reports request status/history.
- Store availability updates and location operations preserve backend/API error handling.

## Loading and state handling

Shared `StateView` and `Skeleton` components cover unavailable data and loading. Screens also use refresh controls and explicit retry actions where appropriate.

## Remaining interaction verification

The following need live devices/backends:

- Native Razorpay cancellation and success callbacks.
- Firebase push delivery and notification routing.
- Live Socket.IO order refresh.
- Gallery/menu/image replacement and re-upload behavior.
- Android hardware back and keyboard-safe form interaction.
- Physical offline/online transitions.
- Real COD, settlement, and payout status transitions.
