# Booking flows

This document describes behavior present in the routes, controllers, services, and models. Statuses and payment rules should be checked against the referenced source when changing behavior.

## A. Food ordering

**Actors:** customer, vendor or House Tiffin provider, rider, Admin, payment provider.

```mermaid
sequenceDiagram
  participant C as Customer App
  participant API as Order API
  participant DB as MongoDB
  participant V as Vendor
  participant R as Rider
  participant P as Razorpay
  C->>API: POST /orders/quote
  API->>DB: Revalidate products, vendor, address and pricing
  C->>API: POST /orders (idempotency key)
  API->>DB: ParentOrder + vendor sub-orders + snapshots
  alt Online payment
    C->>API: POST /payments/create-order
    API->>P: Create INR payment order
    C->>P: Complete checkout
    C->>API: POST /payments/verify
    API->>API: Verify HMAC signature and capture/record payment
  else Cash
    API->>DB: Keep payment method cash
  end
  V->>API: Accept/reject and update preparation status
  R->>API: Accept/complete delivery milestones
  API-->>C: Order updates / Socket.IO events
```

1. The customer browses vendors and menu products, maintains a cart, selects a saved or entered delivery address, and previews pricing.
2. `POST /api/2026/orders/quote` validates the request. `POST /api/2026/orders` revalidates the submitted products, applicable vendor types, address, discounts/coupon, and totals. Multi-vendor checkout creates a `ParentOrder` and one `Order` per vendor and uses an idempotency key.
3. Payment may use supported online methods through Razorpay or cash where the selected checkout permits it. Payment verification is server-side; a client callback alone is not proof of payment.
4. Vendor operations are under `/api/2026/vendors/panel/orders`. A vendor may accept/reject only eligible new orders; a timeout service processes expired acceptance windows.
5. Rider operations are under `/api/2026/rider` and `/api/2026/riders`. The delivery status updates the order; customer tracking can receive live events through Socket.IO.
6. Cancellation and refunds follow role/status rules. Customer cancellation is limited to the `placed` state in the lifecycle policy. Refund requests are reviewed by Admin and provider webhooks update refund state.

Order statuses in `server/models/order.js`: `placed`, `confirmed`, `preparing`, `ready_for_pickup`, `rider_assigned`, `picked_up`, `on_the_way`, `delivered`, `cancelled`, `rejected`. Parent orders additionally represent partial cancellation. Payment status is separate from delivery status.

Key source: `customerApp/src/screens/CartScreen.jsx`, `customerApp/src/screens/OrderSummaryScreen.jsx`, `customerApp/src/screens/OrdersScreen.jsx`, `customerApp/src/screens/TrackOrderScreen.jsx`, `server/controllers/orderController.js`, `server/services/multiVendorOrderService.js`, `server/services/orderLifecyclePolicy.js`, and `server/controllers/paymentController.js`.

## B. Table reservations

```mermaid
sequenceDiagram
  participant C as Customer
  participant API as Table Booking API
  participant V as Vendor
  participant A as Admin
  C->>API: GET vendor options
  API-->>C: Enabled schedule and available capacity
  C->>API: POST booking request
  API->>API: Validate feature, date, slot, guest count
  API->>API: Transactionally reserve slot capacity
  API-->>V: Pending booking
  V->>API: Confirm / reject
  A->>API: Manage vendor feature / inspect bookings
```

- Customer discovery uses `GET /api/2026/table-bookings/vendors/:vendorId/options`; create/list/cancel use customer-authenticated routes.
- The vendor configures schedule slots, dates, guest limits, and booking feature availability. Admin controls feature availability.
- Slot capacity is reserved with transactional database operations and released on applicable rejection/cancellation paths. The unique active-booking index prevents duplicate active reservations for a customer/slot.
- Statuses are `pending`, `confirmed`, `rejected`, `cancelled`, and `completed`.
- **Payment limitation:** reservation payments are not active. The model uses `payment.status: not_required`, the current booking fee is zero, and nonzero fee flows are not implemented as a paid checkout.

Source: `server/controllers/restaurantBookingController.js`, `server/models/RestaurantBooking.js`, `server/models/vendor.js`, and `server/routes/restaurantBookingRoutes.js`.

## C. Event bookings

```mermaid
sequenceDiagram
  participant C as Customer
  participant API as Event API
  participant DB as MongoDB
  participant V as Vendor
  participant P as Razorpay
  participant A as Admin
  C->>API: GET vendor event options
  C->>API: POST event request
  API->>DB: Check vendor feature, date, package, overlapping capacity
  V->>API: Send quote and advance amount
  C->>API: Approve quote
  C->>API: Create advance payment order
  API->>P: Create order
  C->>API: Verify payment signature
  API->>DB: Confirm booking + commission snapshot + EventSettlement
  V->>API: Update booking / mark completed
  A->>API: Review and approve settlement
  API->>P: Initiate vendor transfer
  P-->>API: Transfer webhook status
```

- Supported event types are defined in `server/controllers/eventBookingController.js`: birthday, anniversary, family function, corporate, private gathering, and other.
- A vendor must have an active Admin-controlled feature with a valid start/expiry interval. Vendor configuration includes supported types, capacity, available days/start times, blocked dates, facilities, and packages.
- The request captures date/time, duration, guest count, package, facilities, and notes. Capacity validation accounts for overlapping bookings.
- Vendor quotation contains total and advance amounts in paise. Customer approval creates a Razorpay advance order; backend verification records the payment and financial snapshot.
- The event advance is settled in the separate `EventSettlement` collection. Admin approval requires event completion; transfer may be partial and provider confirmation changes settlement state.
- Event booking statuses: `pending`, `quoted`, `awaiting_payment`, `confirmed`, `rejected`, `cancelled`, `completed`, `expired`. Settlement statuses are listed in [Payment and financial flows](./PAYMENT_AND_FINANCIAL_FLOWS.md).
- **Refund limitation:** the controller handles the late-payment/expired-capacity-hold refund path. A general customer event cancellation/refund API is not present in the route set.

Source: `server/controllers/eventBookingController.js`, `server/controllers/eventSettlementController.js`, `server/services/eventSettlementService.js`, `server/models/EventBooking.js`, and `server/models/EventSettlement.js`.

## D. Tiffin House

There are two related but distinct implementations:

1. **House Tiffin account:** the dedicated `FoodMitraHouseTiffin` app manages a House Tiffin profile, address/location, KYC, kitchen, tiffins, daily menu, meal availability, orders, subscription plans, earnings, and notifications through `/api/2026/house/tiffin`.
2. **Vendor Tiffin products:** standard Vendor orders can contain `vendorType: "tiffinHouse"` and Tiffin products. Separate vendor plan/daily menu endpoints are mounted under `/api/2026/vendors/tiffin`.

```mermaid
flowchart TD
  Customer --> Nearby[Nearby Tiffin discovery]
  Nearby --> Profile[Public House Tiffin details]
  Profile --> Menu[Menu / plan selection]
  Menu --> Checkout[Shared order checkout]
  Checkout --> Order[Order + payment status]
  House[House Tiffin partner] --> Manage[Kitchen, menu, orders]
  Manage --> Order
  Admin --> KYC[Review/approval and account management]
```

Location-based discovery uses stored coordinates. House Tiffin authentication/approval gates differ from standard Vendor authentication. OTP implementation and any simulated behavior are documented in [Known issues](./TESTING_AND_KNOWN_ISSUES.md).

Source: `server/routes/houseTiffinRoutes.js`, `server/controllers/houseTiffinController.js`, `server/models/TiffinHouse.js`, `server/models/Tiffin.js`, `server/routes/vendorTiffinRoutes.js`, and `server/services/multiVendorOrderService.js`.
