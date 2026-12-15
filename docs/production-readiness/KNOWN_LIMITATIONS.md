# Known limitations

## External verification pending

- Live Razorpay registration fee capture
- Live Razorpay refund and refund webhook
- Live Razorpay Route transfer and reversal
- Live merchant/provider credentials
- MongoDB replica-set transaction concurrency
- Database backup restore evidence
- Firebase push delivery
- Google Maps restriction verification
- Physical COD handover and short/excess cash
- iOS native project/build
- Android release signing and store submission
- Device slow-network, offline restart and permission recovery

## Code limitations

- Registration fee QR configuration stores a URL; no QR file upload endpoint is implemented.
- The shallow liveness endpoint now includes dependencies, while deployment readiness should use `/api/2026/ready`.
- Local `/uploads` storage requires durable object storage or persistent-volume deployment.
- Redis is optional and cache failures fall back to origin requests.
- The rider bank payout processor returns 503 until a real payout integration exists.
- Registration fee, event refund and Route behavior remains provider-dependent.

## Test evidence

Passing unit/mock tests do not prove live funds, refunds, transfers or physical custody. Provider and device evidence must come from staging/sandbox with isolated accounts.
