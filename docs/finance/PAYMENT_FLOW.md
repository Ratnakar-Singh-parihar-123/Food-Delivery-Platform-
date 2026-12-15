# Payment flow

## Online food order

1. Client requests a server quote.
2. Server creates `Order`/`ParentOrder` and financial snapshot.
3. Server creates Razorpay order through `POST /api/2026/payments/create-order`.
4. Client invokes provider checkout.
5. Server verifies HMAC through `POST /api/2026/payments/verify`.
6. Provider webhook independently updates payment/refund/transfer events.

## COD

COD does not create provider capture. The order remains pending until OTP-verified delivery; the rider then records cash collection.

## Webhook

The raw body signature is validated with `RAZORPAY_WEBHOOK_SECRET`. Event IDs are deduplicated. Supported events include capture, failure, refund, transfer, and reversal events documented in `server/.env.example`.
