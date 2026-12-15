# Vendor settlements

## Sources

Admin routes:

- `GET /api/2026/admin/payments/vendor-settlements`
- `POST /api/2026/admin/payments/vendor-settlements/:settlementId/process`
- `POST /api/2026/admin/payments/vendor-settlements/:settlementId/reconcile`

Both mutation routes require `payments:manage`; reads require `payments:read`.

## Process

A settlement is processable only after the order is delivered and the vendor linked account, route status, and bank verification pass backend checks. Route settlement is additionally gated by `RAZORPAY_ROUTE_ENABLED`.

## Reconcile

Reconciliation queries the provider for the captured payment's transfers and must not create a second transfer for an ambiguous result. Processing/provider status is retained for later retry/reconciliation.
