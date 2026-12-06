# Phase 0: Repository Architecture Audit

## Audit status

Audit date: 2026-12-05

This is a read-and-verify audit of the current repository. It does not change order, payment, COD, room, or vendor financial behavior.

## Repository topology

```mermaid
flowchart LR
  Customer[Customer React Native App]
  Rider[Rider React Native App]
  VendorNative[Vendor functionality in the existing web panel; no dedicated vendor app yet]
  House[House Tiffin React Native App]
  Web[React and Vite web panel]
  API[Node.js and Express API]
  Mongo[(MongoDB)]
  Socket[Socket.IO]
  Firebase[Firebase]
  Razorpay[Razorpay]
  Uploads[Local Multer uploads]

  Customer --> API
  Rider --> API
  House --> API
  Web --> API
  API --> Mongo
  API <--> Socket
  Customer <--> Socket
  Rider <--> Socket
  Web <--> Socket
  API <--> Firebase
  API <--> Razorpay
  API --> Uploads
```

## Existing applications

| Area | Existing implementation |
|---|---|
| Customer app | React Native CLI/Expo dependencies, authenticated customer flows, discovery, cart, checkout, tracking, bookings, location, and notifications. |
| Rider app | React Native CLI partner app with authentication, assigned orders, map/tracking, earnings, bank details, and remittance endpoints. |
| House Tiffin app | Separate React Native CLI app for Tiffin Houses. |
| Web panel | React 19 and Vite public site plus Admin and Vendor workspaces. The vendor workspace has dashboard, orders, menu, categories, bookings, earnings, profile, support, and notifications. |
| Backend | Express ES modules, Mongoose, role-specific JWT middleware, Socket.IO, Firebase Admin environment support, Multer uploads, and Razorpay integration. |

## Backend structure

- `server/app.js`: HTTP middleware and API route mounting.
- `server/server.js`: required environment validation, MongoDB connection, Socket.IO startup, timeout worker, and graceful shutdown.
- `server/routes/`: role-specific route modules under `/api/2026`.
- `server/controllers/`: request validation and workflow coordination.
- `server/services/`: order, financial, settlement, notification, and gallery logic.
- `server/models/`: Mongoose domain models.
- `server/middleware/`: authentication, authorization, uploads, and errors.
- `server/socket/`: authenticated Socket.IO connection and rooms.
- `server/tests/`: executable Node integration-style test suites.

## Implemented and reusable capabilities

### Authentication and authorization

Separate JWT paths exist for Admin, vendor, customer, rider, and House Tiffin users. Socket.IO verifies a token, loads the real account, and joins role/user/vendor rooms. Socket identity is derived from the verified token, not from a client-supplied vendor ID.

### Orders and lifecycle

The repository contains single-vendor and parent/multi-vendor order models, paise-based pricing snapshots, order lifecycle policies, acceptance timeout handling, and vendor/rider status transitions.

### Menu and categories

Global and vendor categories, category assignment, menu listing/pagination, food images, menu availability, and dietary classification are implemented. Manual menu creation remains a reusable baseline.

### Bookings

The backend and web panel contain table reservation, event/birthday booking, and feature-subscription surfaces. Event settlements use dedicated provider settlement records.

### Financial records

The repository contains payment, refund, financial ledger, transaction, commission configuration, vendor settlement, Rider earning/payout, COD collection, and COD remittance models/services.

### Location

Vendor, customer address, service-area, and nearby-vendor GeoJSON structures exist. Vendor reverse geocoding has Google and OpenStreetMap fallback code. Service-area and nearby-vendor geospatial logic has tests.

### Notifications

Persisted notifications, role/user-specific Socket.IO emission, Socket.IO vendor rooms, and unread APIs exist. Firebase Admin is environment-gated.

## Critical payment audit

- Razorpay is the existing payment provider.
- Signature verification and raw-body webhook verification are implemented.
- Captured, failed, refund, and transfer webhook events are handled.
- Webhook event IDs are stored for duplicate delivery handling.
- Paise-based pricing and separate commission/vendor payable fields exist.
- Vendor settlements and event settlements exist as provider-facing records.
- The provider transfer confirmation path exists, but direct split routing or linked-vendor account setup is not established by the source audit.
- Vendor settlement UI/API must not be reported as a direct vendor transfer until vendor linked-account IDs, KYC/eligibility checks, and provider-supported transfer configuration are verified.
- Rider payout processing is not yet a live bank payout: the repository currently returns an explicit not-configured response.

## Critical COD audit

Rider COD reservation, collection, outstanding, collected, remittance, and remittance confirmation models/services exist. COD assignment reserves a cash balance atomically against a configured rider cash limit.

The required acceptance rule is only partially present:

- It does not assign if a COD order would exceed `riderCashLimitPaise`.
- It does not currently block every subsequent COD-eligible order merely because any outstanding COD balance is due.
- Admin verification and immutable ledger/audit behavior require a dedicated remittance-confirmation audit before implementation.

## Redis audit

Redis is not integrated in the backend dependencies or source. There is no centralized cache service or cache invalidation implementation.

## Smart menu audit

No OCR/PDF extraction package or menu-import workflow was found. The existing menu upload middleware is limited to menu images. The repository needs a new asynchronous import model/job, secure original-document storage, OCR/extraction service, category matching, editable preview, and idempotent import.

## Vendor mobile app audit

There is no dedicated vendor mobile app in the repository. `FoodMitraHouseTiffin` is a separate House Tiffin app, not the complete restaurant vendor app described in the upgrade requirements.

## Baseline verification

The following baseline commands passed on 2026-12-05:

- `cd server && npm test`
- `cd web-panel && npm run build`

The backend suite passed lifecycle, payment signatures, webhook signatures, financial configuration, multi-vendor pricing, location, pagination, category, security, booking, gallery, and feature-subscription tests.

The web panel production build passed. Vite reported large-chunk warnings and should be addressed in later UI optimization work.

Firebase Admin was disabled in the local test run because Firebase environment variables were absent.

## High-priority implementation sequence

1. Fix and standardize GPS, address, reverse geocoding, and customer-vendor serviceability contracts.
2. Upgrade Vendor Web dashboard and navigation using real APIs.
3. Add asynchronous Smart PDF menu import and category matching.
4. Complete payment-provider audit and linked-account/settlement configuration without changing live flows prematurely.
5. Implement zero-outstanding COD assignment blocking and verified remittance clearing.
6. Complete Admin financial centre, CSV/PDF reports, and reconciliation.
7. Complete room availability and birthday/bundle implementations.
8. Add Redis and cache invalidation for non-critical/read-heavy data.
9. Add the dedicated Vendor React Native CLI app.
10. Complete FCM lifecycle and notification token management.
11. Add end-to-end tests, security review, deployment validation, and remaining documentation.

## Worktree baseline

The audit pass observed existing uncommitted state:

- Modified: `customerApp/android/app/build.gradle`
- Untracked: `server/uploads/vendors/menu/menu-1796458998574-712542379.jpeg`

These files were not modified or removed by Phase 0.
