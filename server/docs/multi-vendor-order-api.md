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
