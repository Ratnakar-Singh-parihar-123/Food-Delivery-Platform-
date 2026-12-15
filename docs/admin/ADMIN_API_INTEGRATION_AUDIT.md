# Admin API Integration Audit

## API configuration

The Admin web client uses `VITE_API_BASE_URL` or the configured server URL and sends `adminToken` as a Bearer token for Admin operations.

The Axios interceptor preserves a Vendor token exception for `/icons`, preventing Vendor and Admin authentication from being conflated outside that route.

## Verified backend areas

- Dashboard stats and date-filtered orders overview.
- Revenue breakdown.
- Admin customers, vendors, riders, and orders.
- Financial configuration and settlement routes.
- Registration fee configuration and payments.
- COD reconciliation and rider/receiving account flows.
- Service-area and location routes.
- Refund, webhook, and payment signature routes.
- Gallery, menu, category, Tiffin, booking, and audit routes where implemented.

## Integration findings

- Dashboard period values `week` and `month` were mapped to backend-supported `7days` and `30days`.
- Admin routes use JWT Bearer/cookie fallback at the backend.
- Admin API timeout is 15 seconds.
- Live provider and MongoDB runtime verification remains external.
