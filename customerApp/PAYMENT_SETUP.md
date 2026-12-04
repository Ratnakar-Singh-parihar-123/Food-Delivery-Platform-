# Customer payment setup

Cash on delivery does not require Razorpay configuration. Online checkout stays
unavailable until both the Customer app and the backend have test-mode
credentials.

## Customer app

Copy `.env.example` to `.env` and set:

```dotenv
RAZORPAY_KEY_ID=rzp_test_your_public_key_id
```

This is the public Razorpay key ID only. Do not put a key secret or webhook
secret in the mobile app or its environment file. Rebuild the native app after
changing this value.

## Backend

Configure these variables in the backend deployment environment, not in the
Customer app:

```dotenv
RAZORPAY_KEY_ID=rzp_test_your_public_key_id
RAZORPAY_KEY_SECRET=your_test_key_secret
RAZORPAY_WEBHOOK_SECRET=your_webhook_signing_secret
```

The backend key ID must match the app's public key ID. Configure the Razorpay
test webhook to call
`https://<your-backend-host>/api/2026/payments/webhook/razorpay`, set its
signing secret as `RAZORPAY_WEBHOOK_SECRET`, then restart/redeploy the backend.
Never use live credentials in development.

Until the backend credentials are set, order creation may still succeed but
online payment-order creation will not; the created order remains unpaid and
must be checked in My Orders. No client-side success is inferred from that
failure. Payment completion must be verified by the backend.
