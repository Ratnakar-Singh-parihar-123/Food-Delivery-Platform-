# Table bookings and hotel room reservations

This document describes the table and room reservation flows added alongside the existing Event Booking system. Event Booking retains its existing routes, payment flow, and settlement model; room advances use a separate room-reservation settlement record and do not replace event settlements.

## Restaurant table bookings

Customer discovery and booking requests use `/api/2026/table-bookings`:

| Method and path | Access | Purpose |
| --- | --- | --- |
| `GET /vendors/:vendorId/options?dateKey=YYYY-MM-DD&guests=N` | Public | Read the vendor schedule, slot capacity, and available tables |
| `POST /` | Customer | Request a table booking with `vendorId`, `dateKey`, `slotId`, `guests`, and optional `tableId`, `tableType`, and `specialRequests` |
| `GET /mine` | Customer | List the caller's bookings |
| `PATCH /:bookingId/cancel` | Customer | Cancel an eligible booking |
| `GET /vendor/schedule` | Approved vendor | Read the caller's schedule and table configuration |
| `PATCH /vendor/schedule` | Approved vendor | Update the caller's own schedule and tables |
| `GET /vendor/bookings` | Approved vendor | List the caller's bookings |
| `PATCH /vendor/bookings/:bookingId/status` | Approved vendor | Confirm, reject, or complete an eligible booking |
| `GET /admin` | Admin with `features:manage` | Review bookings and optional vendor/status/date filters |
| `PATCH /admin/vendors/:vendorId/feature` | Admin with `features:manage` | Control the vendor's booking feature |

Vendor table configuration is stored in the existing vendor table-booking settings: identifier, seating capacity, type, section, booking duration, minimum guests, minimum spend, and availability. A booking stores a table snapshot so later table edits do not rewrite its history. Minimum spend is informational; this flow does not charge it.

The original slot capacity remains in force. When individual tables are configured, customers select a table; the server checks the table's capacity and overlapping time interval. Booking creation, slot reservation, and table-lock writes run in a MongoDB transaction. A unique active-booking index and a per-table/date lock serialize competing bookings. This requires MongoDB transactions (a replica set or compatible cluster).

Table booking payments are not enabled. The existing booking fee is zero and nonzero paid table reservations are rejected rather than charged.

## Hotel room reservations

Room APIs are mounted at `/api/2026/room-reservations`:

| Method and path | Access | Purpose |
| --- | --- | --- |
| `GET /vendors/:vendorId/availability?checkInDate=YYYY-MM-DD&checkOutDate=YYYY-MM-DD&guests=N&numberOfRooms=N` | Public | Return available room types, rates, capacity and payment options |
| `POST /` | Customer | Create a room reservation; optional `Idempotency-Key` header |
| `GET /mine?page=N&limit=N` | Customer | List the caller's reservations |
| `PATCH /:reservationId/cancel` | Customer | Cancel an eligible reservation |
| `POST /:reservationId/payment-order` | Customer | Create/reuse a Razorpay order for a configured advance |
| `POST /:reservationId/verify-payment` | Customer | Verify the signed checkout and fetch authoritative provider payment status |
| `GET /vendor/rooms` | Approved hotel vendor | List the caller's rooms |
| `POST /vendor/rooms` | Approved hotel vendor | Create a room; supports existing vendor gallery image upload |
| `PATCH /vendor/rooms/:roomId` | Approved hotel vendor | Update a room owned by the caller |
| `GET /vendor/reservations` | Approved hotel vendor | List the caller's reservations |
| `GET /vendor/settlements` | Approved hotel vendor | List the caller's room-advance settlements |
| `PATCH /vendor/reservations/:reservationId/status` | Approved hotel vendor | Confirm/reject pending requests or progress a stay |
| `GET /admin` | Admin with `features:manage` | Review reservations with vendor, status, and check-in date filters |

The request body for `POST /` includes `vendorId`, `checkInDate`, `checkOutDate`, `guests`, `roomType`, `numberOfRooms`, and `paymentOption` (`venue` or `advance`). Prices are recalculated from server-owned room inventory and seasonal rates. The caller cannot supply a room price or vendor identity for authorization; vendor scope comes from the authenticated account.

Room inventory is stored in `HotelRoom`. `RoomReservation` snapshots the chosen room details, nightly rates, guest count, total amount, payment option, financial configuration, and status history. `RoomReservationNight` stores one lock per room and occupied date, with a unique partial index on `{ roomId, dateKey }` while reserved. The lock is created/released with reservation state changes in a transaction. Expired online holds are released lazily when another reservation request touches the same dates; there is no scheduled hold-expiry worker.

Stays are limited to 90 nights and 10 rooms per reservation. A room type is returned only when the requested number of currently available rooms can host the guest count. Availability is rechecked transactionally at submission, so search results are advisory rather than a guarantee.

### Payment, cancellation, and settlement

Vendors may allow payment at the hotel, configure an advance percentage per room, or require online advance. The backend creates an INR Razorpay order and accepts payment only after an authoritative captured payment is fetched or a signed webhook is processed. A late capture after its inventory hold expired is not used to confirm the stay; the backend attempts a refund and leaves any provider ambiguity visible for support/reconciliation.

Cancellation is permitted while a reservation is pending, awaiting payment, or confirmed. An online advance is eligible for a full refund when cancellation is at least 48 hours before the snapshotted check-in time in India Standard Time. Later cancellations are non-refundable under the current policy. Refund state changes to completed only after the provider webhook confirms it; the API does not claim that a refund is complete when merely requested.

Captured advances create room-specific ledger entries and a `RoomReservationSettlement`. Admins with `payments:read` can review records at `/api/2026/admin/payments/room-reservation-settlements`; initiating a transfer requires `payments:manage` and `POST /room-reservation-settlements/:settlementId/process`. The stay must be completed and the vendor's verified bank and Razorpay linked-account details must be present. Transfer attempts are idempotent and remain processing until provider confirmation. The vendor page shows settlement records but cannot initiate transfers.

This is intentionally a room-specific settlement implementation, not a shared settlement service with Event Booking. It uses Razorpay Route transfers and provider confirmation; enable Route only when the merchant account is approved for the relevant use. Do not treat stored bank details alone as proof that transfers are supported.

Relevant webhook events are `payment.captured`, `payment.failed`, `refund.processed`, `refund.failed`, `transfer.processed`, `transfer.failed`, and `transfer.reversed`, delivered to `/api/2026/payments/webhook/razorpay` with the existing webhook signature secret.

## Data/index deployment

The changes add the `HotelRoom`, `RoomReservation`, `RoomReservationNight`, and `RoomReservationSettlement` collections and extend the existing `Vendor`, `RestaurantBooking`, and table-booking lock schemas. Mongoose schema indexes include unique room identifiers per vendor, customer idempotency keys, active room/date locks, and unique settlement/payment references. Deploy to a transaction-capable MongoDB deployment and ensure production indexes are built before accepting reservations. No separate SQL migration or seed data is required.

Required existing payment configuration for online advances: `RAZORPAY_KEY_ID`, `RAZORPAY_KEY_SECRET`, and `RAZORPAY_WEBHOOK_SECRET`. `RAZORPAY_ROUTE_ENABLED` and verified vendor linked-account configuration are required for transfers; credentials alone do not enable Route.

## Known limitations

- There is no separate hotel discovery/search experience; room reservations are reached from a hotel's vendor detail page.
- There is no scheduled expiry worker. Expired room holds are released lazily on later booking attempts for matching dates.
- Table reservations remain free; paid table-booking deposits are not implemented.
- Room settlement is separate from Event Booking settlement, as documented above.
- No live Razorpay transaction or multi-client MongoDB concurrency test has been performed as part of this change.
