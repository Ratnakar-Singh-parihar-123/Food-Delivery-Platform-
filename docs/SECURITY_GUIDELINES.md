# Security guidelines

## Secrets

- Never commit `.env` files or provider private keys.
- Use separate development and production keys.
- Do not place Razorpay secret, Twilio auth token, SMTP password, Firebase private key, or MongoDB credentials in a mobile/web bundle.
- Use a 64-character hexadecimal `BANK_DETAILS_ENCRYPTION_KEY` and migrate encrypted bank values with the provided script.

## API protection

The Express app uses Helmet, CORS allowlisting, cookie parsing, Morgan in development, JSON body limits, and an `/api` rate limiter. Webhook endpoints validate provider signatures against the raw request body.

## Authorization

- Always enforce role middleware on mutations.
- Admin permission middleware is required for financial, payment, gallery moderation, feature, and selected order operations.
- Vendor approval middleware must guard operations intended only for approved vendors.
- Object ownership must be checked by controller queries; do not rely only on UI visibility.

## Uploads

Multer route middleware limits file type and size. Registration, profile, gallery, menu, rider document, and banner uploads use separate middleware. Vendor registration documents are restricted and Admin-only read endpoints should not become public.

## Payments

- A client success callback is not payment authority.
- Verify Razorpay signature or accept a valid webhook signature.
- Use unique provider and idempotency keys.
- Never retry an ambiguous provider transfer without reconciliation.
- Keep raw webhook event records and process them idempotently.

## Financial data

- Store money in integer paise for newly implemented financial fields.
- Preserve immutable calculation snapshots.
- Use append-only ledger entries for journal events.
- Avoid hand-calculated totals in the UI as the source of truth.
