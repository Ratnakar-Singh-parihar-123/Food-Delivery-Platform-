# API documentation

All routes below are mounted below `/api/2026`.

## Conventions

- Authentication names refer to the middleware in `server/middleware/`.
- `Public` means no role middleware.
- `User` means shared authentication middleware.
- `Admin Permission` means the route also requires `requireAdminPermission(...)`.
- Route source files and controllers remain authoritative for exact request keys.

## Route inventory

The maintained detailed route inventory is [API reference](./API_REFERENCE.md). It covers Admin, customer, vendor, rider, booking, feature, payment, and Tiffin mounts.

### Health

`GET /api/2026/health` — public health response.

### Payments

| Method and route | Authentication | Purpose |
|---|---|---|
| `POST /payments/create-order` | User | Create or reuse a provider order for an existing server-priced order |
| `POST /payments/verify` | User | Verify provider signature and record payment |
| `POST /payments/webhook/razorpay` | Public | Validate and process provider webhooks |
| `GET /payments/:paymentId` | User | Fetch a payment record |
| `POST/GET /payments/refunds` | User/Admin as controller/routing permits | Request or inspect refunds |

Routes are relative to `/api/2026`.

### Orders

| Method and route | Authentication | Purpose |
|---|---|---|
| `POST /orders/quote` | User | Calculate server-authoritative order quote |
| `POST /orders` | User | Place order/sub-orders |
| `GET /orders/customer` | User | List customer orders |
| `GET /orders/:orderId` | User | Fetch order detail |
| `PATCH /orders/:orderId/cancel` | User | Cancel eligible order |

### Main mounts

| Mount | Purpose |
|---|---|
| `/admin` and `/admin/*` | Admin operations |
| `/customers` | Customer accounts, discovery, profile |
| `/vendors` and `/vendor` | Vendor registration, profile, catalog, orders |
| `/rider` and `/riders` | Rider operations |
| `/orders` | Food orders |
| `/table-bookings` | Restaurant reservations |
| `/event-bookings` | Event packages and bookings |
| `/room-reservations` | Room reservations |
| `/feature-subscriptions` | Vendor feature subscriptions |
| `/house/tiffin` | House Tiffin operations |
| `/payments` | Razorpay lifecycle |

## Response and error format

Successful controllers commonly return `{ success: true, ...payload }`. Error middleware returns HTTP status and JSON error content. Development responses may include a stack; production responses must not.

## Webhook security

Configure `RAZORPAY_WEBHOOK_SECRET`. The webhook route validates `x-razorpay-signature` against the raw body. Provider event IDs are deduplicated. Browser success callbacks are not payment authority.
