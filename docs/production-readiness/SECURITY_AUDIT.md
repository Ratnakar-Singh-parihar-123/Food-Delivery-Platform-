# Security audit

## Authentication

- Admin, Vendor, Customer, Rider and House-Tiffin JWTs use role-specific secrets and audiences.
- Vendor sessions include auth version and optional server-side JTI session revocation.
- Admin routes use permission middleware for financial, payment and gallery operations.
- Vendor approved-state middleware protects approved-only operations.
- Rider routes use role guards and assigned-order checks in order controllers.

## Webhooks

- Razorpay webhook signatures are verified against the raw request body.
- Webhook event IDs are deduplicated.
- Registration, refund and settlement state require provider-specific reconciliation.
- Provider callback status is not the only authority.

## Uploads

- Registration documents are stored outside public `/uploads`.
- Public `/uploads/vendors/documents` is blocked.
- Gallery/profile/menu images use MIME and size validation.
- Gallery duplicate bytes are SHA-256 detected.

## Confirmed finding

The repository previously contained tracked local environment/provider configuration. These files have been removed from the Git index. The operator must rotate exposed credentials and add deployment secrets through the hosting platform.

## Remaining hardening

- Add production-specific rate limits for financial and authentication endpoints.
- Add refresh-token behavior if sessions exceed 7-day expiration.
- Run dependency advisories against native release bundles.
- Configure provider and Google API key restrictions.
- Verify TLS termination and forwarded headers in the production proxy.
- Add centralized secret scanning and CI secret blocking.
