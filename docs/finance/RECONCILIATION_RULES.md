# Reconciliation rules

## Provider idempotency

- Unique ledger idempotency keys.
- Unique vendor settlement per order.
- Unique rider cash collection per order.
- Unique rider remittance per rider/idempotency key.
- Unique provider event IDs.

## Ambiguous transfers

An ambiguous transfer response is left processing for reconciliation. It must not be retried as a new transfer until provider records confirm whether the original transfer exists.

## Refund status

Payment status and refund status are separate. A partially refunded payment can remain vendor settlement eligible where backend lifecycle permits.

## Short/excess cash

Admin remittance confirmation/rejection must record the actual confirmed amount and failure reason. Outstanding rider cash is adjusted only by the confirmed allocated amount.
