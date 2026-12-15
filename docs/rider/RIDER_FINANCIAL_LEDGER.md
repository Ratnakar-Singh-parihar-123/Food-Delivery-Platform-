# Rider financial ledger

## Balance meanings

- `cashReservedPaise`: COD assigned but not yet collected.
- `cashOutstandingPaise`: COD collected and not yet confirmed remitted.
- `cashCollectedPaise`: cumulative COD collected.
- `cashRemittancePendingPaise`: submitted remittance awaiting Admin/provider resolution.

The model fields are in `server/models/rider.js`.

## Earnings

`GET /api/2026/rider/earnings` reads rider earnings. Delivery earnings are calculated using effective financial configuration and saved allocation where implemented.

## Payout limitation

The Admin payout approval may create a RiderPayout record. Processing currently returns 503 if bank payout integration is not configured; this must not be represented as a paid bank transfer.
