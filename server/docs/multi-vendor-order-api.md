# Multi-vendor order API

## Checkout

The existing single-vendor `POST /api/orders` payload remains supported:

```json
{
  "vendorId": "vendor-id",
  "items": [{ "productId": "menu-item-id", "quantity": 2 }],
  "deliveryAddress": {},
  "paymentMethod": "cash"
}
```

For multi-vendor checkout, send grouped `vendors` and a stable idempotency key.
Each group supports `vendorType: "vendor"` or `"tiffinHouse"`. Product prices
and vendor ownership are revalidated by the API; client-provided prices are not
used.

```http
POST /api/orders
Idempotency-Key: checkout-attempt-unique-id
```

```json
{
  "vendors": [
    {
      "vendorId": "vendor-id",
      "vendorType": "vendor",
      "items": [{ "productId": "menu-item-id", "quantity": 2 }]
    },
    {
      "vendorId": "tiffin-house-id",
      "vendorType": "tiffinHouse",
      "items": [{ "productId": "tiffin-id", "quantity": 1 }]
    }
  ],
  "deliveryAddress": {},
  "paymentMethod": "upi",
  "couponCode": "OPTIONAL"
}
```

The response contains the aggregate parent as `data.order` and per-vendor
orders as `data.subOrders`. Payment is created and verified against the parent
order; each allocation and refund is associated with its sub-order.

`POST /api/2026/orders/quote` and new orders require an active Admin Financial
Configuration effective at request time and a configured Google Routes API.
Set `ROUTING_PROVIDER=google` and `GOOGLE_MAPS_API_KEY` in the backend
environment. The backend sends a `POST` to Google's
`/directions/v2:computeRoutes` endpoint using `DRIVE`,
`TRAFFIC_UNAWARE`, metric units, and a field mask for distance, duration, and
encoded polyline. Coordinates are sent as named latitude/longitude values.
The response's full-precision distance in meters is used for pricing, and the
route distance, duration, coordinates, provider, and calculation time are
stored in the order snapshot. There is no OSRM or straight-line fallback.

Customer delivery pricing is calculated per vendor as:

```text
max(deliveryMinimumFeePaise,
    deliveryBaseFeePaise +
    round(distanceMeters * deliveryPerKmPaise / 1000))
```

The existing service-area policy (configured radius plus any PIN/locality
restrictions and vendor permissions) remains the eligibility check and runs
separately from Google route distance. Service-area radius is never the
billable route distance.
The legacy `ServiceArea.deliveryCharge` field is retained for old records/API
compatibility but is not used for new customer quotes; manage new delivery
pricing in Admin Financial Settings. Old orders without a saved road route
remain unchanged and do not display a fabricated route distance.

Customer checkout sends `expectedGrandTotalPaise` when placing an order. The
server always recalculates pricing from current records and rejects the order
with `409` if the quote total changed, so the customer must review the new
quote before payment.

Quote errors distinguish invalid coordinates (`400`), out-of-area addresses
(`400`), no available route (`422`), and missing routing configuration or
Google provider errors (`503`). Provider error codes distinguish disabled
Routes API, inactive billing, invalid/restricted keys, permission denial,
quota exhaustion, timeout, and provider unavailability. Quote responses
include an `X-Request-ID`; server logs correlate that ID with the Google
response status and sanitized error details. Logs and diagnostics never
include the API key or submitted coordinates. Validated identical route
requests are coalesced and cached in process for up to two minutes. Cache keys
include a one-way API-key fingerprint and both coordinate pairs, so a key
rotation or coordinate change does not reuse an old result; failed routes are
not cached. Each backend process permits at most 20 active routing requests
and queues up to 100 more; excess traffic receives a temporary 503.

Administrators with `financial:read` permission can test the active routing
provider through
`POST /api/2026/admin/financial-config/routing-diagnostic`:

```json
{
  "origin": { "latitude": 18.5, "longitude": 73.8 },
  "destination": { "latitude": 18.51, "longitude": 73.81 }
}
```

The endpoint is rate limited to five requests per 15 minutes. A successful
response reports the active provider, whether the API key is present, whether
configuration is valid, the HTTP method/travel mode, Google response status,
route distance, duration, and request ID. It never returns the API key or
echoes coordinates. On failure it reports the configuration state, a stable
provider error code, Google HTTP status, and a sanitized Google error code and
message.

## Google Routes API deployment

In the backend runtime environment (including Render's service environment),
set `ROUTING_PROVIDER=google` and `GOOGLE_MAPS_API_KEY` without replacing
unrelated existing variables. Enable Routes API in the key's Google Cloud
project and ensure billing is active. Restrict the key to the Routes API and
Configure API restrictions to include Routes API and any existing backend
Google APIs used by geocoding features with this same key. Apply the server
application restriction (for example, the backend's stable outbound IP where
supported). The key is sent only in the `X-Goog-Api-Key` header and is never
logged or returned. Do not use a browser/mobile-restricted key for backend
requests. Startup diagnostics validate presence, not provider connectivity;
call the protected routing diagnostic and then create a fresh development
quote before enabling checkout.

For an authorized live development check, load the server's local environment
and run `TEST_LIVE_GOOGLE_ROUTES=true node tests/orderQuoteApi.integration.test.js`
from `server/`. The integration test prints only the returned route distance,
duration, and calculated quote amounts, never the API key or coordinates.

## Order lifecycle

- `GET /api/orders/:parentOrderId` returns the parent and its sub-orders.
- `PATCH /api/orders/:parentOrderId/cancel` cancels all not-yet-accepted
  sub-orders only. If any sub-order has been accepted, the request is rejected.
- `PUT /api/orders/:parentOrderId/sub-orders/:subOrderId/cancel` cancels only
  that customer's unaccepted sub-order.
- Existing vendor and Tiffin House order actions operate on the vendor's
  sub-order ID. Parent status is recalculated from sub-order statuses.
- Exceptional cancellation after acceptance remains an Admin-only action and
  is audited by the Admin API.

## Mobile compatibility

Legacy single-vendor checkout and parentless historical orders remain
supported. A later mobile integration can opt into marketplace checkout by
sending the grouped payload and idempotency key, then rendering the parent plus
its sub-orders. The React Native applications were not changed for this API
work.

MongoDB transactions used for marketplace checkout and parent/sub-order
transitions require a replica set (including a single-node replica set for
local development).

## Marketplace settlements

The Admin linked-account screen supports both Vendor and Tiffin House IDs.
The selected entity type is sent as `entityType=vendor` or
`entityType=tiffinHouse` to the existing linked-account API. Transfers remain
blocked unless the linked account, provider verification flag, bank
verification, and Razorpay credentials are all present.
