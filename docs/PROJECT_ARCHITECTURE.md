# Project architecture

## System overview

FoodMitra has four client applications and one API service. Clients call the Express API; the API uses MongoDB for persistent domain data and Socket.IO for live updates. The API also serves files written by its local Multer upload middleware.

```mermaid
flowchart LR
  Customer[Customer App<br/>React Native + Expo]
  Rider[Delivery Partner App<br/>React Native]
  House[House Tiffin App<br/>React Native]
  Web[Web Panel<br/>React + Vite]
  API[Express API<br/>/api/2026]
  Mongo[(MongoDB)]
  Uploads[(server/uploads<br/>local filesystem)]
  Socket[Socket.IO]
  Firebase[Firebase Auth / Admin]
  Maps[Google Maps / OpenStreetMap fallback]
  Razorpay[Razorpay]

  Customer -->|HTTPS JSON / multipart| API
  Rider -->|HTTPS JSON| API
  House -->|HTTPS JSON / multipart| API
  Web -->|HTTPS JSON / multipart| API
  API <--> Mongo
  API -->|/uploads/*| Uploads
  API <--> Socket
  Customer <--> Socket
  Rider <--> Socket
  Web <--> Socket
  Customer --> Firebase
  API --> Firebase
  API --> Maps
  API <--> Razorpay
```

## Applications

| Client | Entry/navigation | Main responsibilities |
|---|---|---|
| Customer | `customerApp/App.tsx`, `customerApp/src/navigation/AppNavigator.jsx`, `customerApp/src/navigation/MainTabs.jsx` | Discovery, cart, checkout, orders, tracking, favorites, table bookings, events, Tiffin discovery, profile and notifications. |
| Delivery partner | `riderApp/App.tsx`, `riderApp/src/navigation/RiderStack.jsx`, `riderApp/src/navigation/RiderTabs.jsx` | Rider authentication/profile, availability, assigned/nearby orders, delivery status, cash remittance, earnings. |
| House Tiffin partner | `FoodMitraHouseTiffin/App.tsx`, `FoodMitraHouseTiffin/src/navigation/AppNavigator.jsx` | House account, kitchen, menu, orders, subscription plans, earnings and profile. This is distinct from the restaurant Vendor panel's Tiffin routes. |
| Web | `web-panel/src/main.jsx`, `web-panel/src/App.jsx` | Public site plus protected Admin and Vendor workspaces. |

## Backend boundaries

- `server/app.js` mounts API routers and static `/uploads` serving.
- `server/server.js` validates required environment variables, connects MongoDB, initializes Socket.IO, and starts the HTTP server (default port `9000`).
- `server/routes/` declares endpoints and role/permission middleware.
- `server/controllers/` validates requests and coordinates workflows.
- `server/services/` contains reusable pricing, payment, lifecycle, gallery, and financial logic.
- `server/models/` defines Mongoose collections, embedded subdocuments, indexes, and references.
- `server/middleware/` contains role authentication, Multer upload policies, and error handling.

All API route examples use the `/api/2026` prefix. See [API reference](./API_REFERENCE.md) for the route inventory.

## Authentication and authorization

Roles are separated: customer, vendor, Admin, rider, and House Tiffin accounts use role-specific middleware and token configuration. Admin permissions are checked in addition to Admin authentication for sensitive finance, feature, and gallery operations. Vendor endpoints should derive the vendor identity from the authenticated request rather than trusting a client-supplied vendor ID.

Relevant source: `server/middleware/auth.js`, `server/middleware/customerAuth.js`, `server/middleware/vendorAuth.js`, `server/middleware/adminAuth.js`, `server/routes/houseTiffinRoutes.js`, and `server/socket/socketAuth.js`.

## Real-time, identity, maps, and payments

- **Socket.IO:** `server/socket/socket.js` and `server/socket/socketAuth.js` handle authenticated connections/rooms. Client integrations are in each app's socket service/context.
- **Firebase:** Customer phone authentication uses React Native Firebase; the backend verifies Firebase identity in `server/controllers/customerController.js`. Firebase Admin initialization is environment-dependent in `server/config/firebaseAdmin.js`.
- **Maps:** customer and rider clients use map/location APIs; vendor and House Tiffin discovery use stored GeoJSON coordinates. Reverse geocoding has Google and OpenStreetMap code paths.
- **Razorpay:** server-side order creation, signature checks, payment/refund records, transfer operations, and webhook handling are in `server/services/paymentService.js`, `server/controllers/paymentController.js`, and `server/controllers/webhookController.js`.
- **Uploads:** Multer saves images under `server/uploads/`; Express serves them from `/uploads`. Gallery records store relative paths such as `/uploads/vendors/gallery/<filename>`. Production durability depends on a persistent filesystem mount; deployed image access was not verified as part of this source audit.

## Key data relationship

```mermaid
erDiagram
  CUSTOMER ||--o{ PARENT_ORDER : places
  PARENT_ORDER ||--|{ ORDER : groups
  VENDOR ||--o{ ORDER : fulfills
  RIDER o|--o{ ORDER : delivers
  ORDER ||--o{ FINANCIAL_LEDGER : records
  ORDER ||--o{ VENDOR_SETTLEMENT : settles
  CUSTOMER ||--o{ RESTAURANT_BOOKING : reserves
  VENDOR ||--o{ RESTAURANT_BOOKING : hosts
  CUSTOMER ||--o{ EVENT_BOOKING : requests
  VENDOR ||--o{ EVENT_BOOKING : hosts
  EVENT_BOOKING ||--o| EVENT_SETTLEMENT : advances
  VENDOR ||--o{ FEATURE_SUBSCRIPTION : enables
```

See [Database schema](./DATABASE_SCHEMA.md) for model details and [Payment and financial flows](./PAYMENT_AND_FINANCIAL_FLOWS.md) for money handling.
