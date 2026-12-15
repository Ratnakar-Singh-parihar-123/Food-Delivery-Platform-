# Admin Interaction and Feedback

## Confirmed interaction patterns

- Protected Admin routes redirect to login when session state is absent.
- Backend API failures are surfaced through existing page-level error states or native toast/dialog patterns.
- Financial and approval actions remain server-authoritative.
- Admin dashboard refresh, socket refresh, notification counts, and order notification read actions are retained.
- Registration, refund, settlement, and COD operations do not claim success without backend/provider state.

## Dashboard correction

The dashboard no longer:

- Uses `Math.random()` for prior-week comparisons.
- Derives hourly orders/revenue from a fixed estimate.
- Invents payment-method distributions from gross order value.
- Invents customer growth from order counts.

Unsupported charts remain empty until an existing backend endpoint supplies those metrics.
