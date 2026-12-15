# Rider COD collection

## Eligible state

COD reservation is allowed for a `cash` order with `payment.status=pending`. Collection requires:

- Order status `delivered`
- `otpVerified=true`
- Assigned rider matches the collection rider
- COD reservation matches order total

The collection route is `POST /api/2026/rider/orders/complete` or the OTP completion controller. The rider app calls this after customer OTP verification.

## Ledger effect

Collection moves the amount from rider reserved cash to outstanding cash and creates an append-only `rider_cod_collection` entry with a unique collection idempotency key.
