# Refund and reversal workflow

## Food cancellation

`requestRefundForOrder` creates an idempotent refund request for a cancelled order and processes it through Razorpay when a captured payment exists. Refundable amount uses the order's saved refundable paise less already completed refund amount.

COD has no provider refund unless an implemented provider amount exists.

## Refund model

`Refund` stores payment/order references, amount, status, provider refund ID, reason, initiated actor, and idempotency key.

## Event booking

Event booking has capacity-hold-expiry and payment failure/late payment paths. A general customer event cancellation endpoint is not implemented in the inspected route set.

## Settlement reversal

Provider transfer reversal updates settlement/ledger state according to provider webhook lifecycle. Never mark a refund or reversal completed solely from UI callback.
