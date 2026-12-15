# Bakery and celebration booking flow

## Bakery products

Vendor creates/updates/deletes BakeryProduct records through `GET/POST/PUT/DELETE /api/2026/vendors/bakery`.

## Celebration/event packages

Vendor configures event packages in `Vendor.eventBooking.packages` and event route configuration. Customer:

1. Fetches vendor options.
2. Creates an event booking.
3. Receives/approves quote where supported.
4. Creates Razorpay order.
5. Verifies provider payment.
6. Admin/Vendor tracks status and settlement.

Routes are under `/api/2026/event-bookings`. Cancellation/refund is only implemented for provider-lifecycle/hold-expiry paths; no general customer cancellation endpoint is documented in the route set.
