# Cash handover workflow

## Submit

Rider calls `POST /api/2026/rider/cash/remittances` with amount, method, reference, and allocations. Partial allocation is supported.

## State

Remittance status:
`pending`, `processing`, `confirmed`, `rejected`.

Settlement method is `cash` or `razorpay`; each remittance has an immutable idempotency key and allocation list.

## Admin verification

Admin calls confirm or reject under `/api/2026/admin/payments/rider-cash-remittances`. Confirmation records process metadata and moves physical cash out of rider outstanding custody. Reject/pending discrepancy remains visible to rider/Admin.

Do not assume a Razorpay remittance is a live payout until provider state is captured.
