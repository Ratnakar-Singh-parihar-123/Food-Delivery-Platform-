# API testing

Run through the backend test suite or an HTTP client against `/api/2026`.

## Auth cases

- Public route without role still works.
- Missing/invalid role token receives 401/403.
- Vendor unapproved status receives the approval error.
- Admin permission route denies missing named permission.

## Payments

- Create order reuses an existing provider order only after amount/currency checks.
- Signature mismatch rejects verification.
- Duplicate webhook event is not processed twice.
- Refund duplicate idempotency key does not create duplicate refund.

## Orders

- Quote totals are server-calculated.
- COD reservation rejects a rider with outstanding/reserved/remittance balances.
- COD collection requires OTP-verified delivery.
