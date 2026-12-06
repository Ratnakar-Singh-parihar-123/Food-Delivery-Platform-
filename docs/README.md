# FoodMitra documentation

FoodMitra is a multi-client food ordering and local food-services platform. This folder documents the implementation present in this repository; a screen or route is not considered complete merely because it appears in a UI.

## Documentation map

- [Phase 0 system architecture audit](./SYSTEM_ARCHITECTURE.md) - repository baseline, implemented capabilities, and upgrade gaps.
- [GPS and reverse geocoding](./GPS_AND_REVERSE_GEOCODING.md) - Phase 1 location and serviceability contract.
- [Vendor Web Panel](./VENDOR_WEB_PANEL.md) - dashboard, navigation, API contracts, and current feature availability.
- [Project architecture](./PROJECT_ARCHITECTURE.md) — clients, backend, integrations, and data flow.
- [Booking flows](./BOOKING_FLOWS.md) — food orders, table reservations, event bookings, and Tiffin House operations.
- [Admin panel](./ADMIN_PANEL.md) — Admin modules, permissions, and implementation gaps.
- [Vendor guide](./VENDOR_GUIDE.md) — restaurant/vendor workflows and restrictions.
- [Customer guide](./CUSTOMER_GUIDE.md) — customer app workflows.
- [API reference](./API_REFERENCE.md) — implemented server routes, mounted under `/api/2026`.
- [Database schema](./DATABASE_SCHEMA.md) — models, relationships, key fields, and indexes.
- [Payment and financial flows](./PAYMENT_AND_FINANCIAL_FLOWS.md) — Razorpay, snapshots, refunds, commissions, and settlements.
- [Payment flow](./PAYMENT_FLOW.md) — payment verification, webhook lifecycle, fee accounting, and provider limitations.
- [Vendor settlements](./VENDOR_SETTLEMENTS.md) — Route eligibility, payment-bound transfers, retries, reconciliation, and ledger entries.
- [Setup and deployment](./SETUP_AND_DEPLOYMENT.md) — local setup, environment names, builds, and deployment cautions.
- [Testing and known issues](./TESTING_AND_KNOWN_ISSUES.md) — observed test/build results and what remains unverified.

## Repository map

```text
customerApp/             Customer React Native / Expo app
riderApp/                Delivery partner React Native app
FoodMitraHouseTiffin/     House Tiffin partner React Native app
web-panel/               Public website, Admin panel, and Vendor panel
server/                  Express API, MongoDB models, uploads, tests
docs/                    This documentation set
```

Each package has its own `package.json`; there is no root package/workspace command. See the app-specific setup sections in [Setup and deployment](./SETUP_AND_DEPLOYMENT.md).

## Local development at a glance

1. Configure backend variables using the names in [`server/.env.example`](../server/.env.example). Do not commit local `.env` files.
2. Start MongoDB, then run `cd server && npm install && npm run dev`.
3. Configure the relevant client API/socket URLs without putting secrets in client bundles.
4. Run each client from its own directory. Backend and client commands are documented in [Setup and deployment](./SETUP_AND_DEPLOYMENT.md).

The API is mounted at `/api/2026`; the backend serves local uploads under `/uploads`. A production deployment must provide durable storage for those files or migrate them using an approved storage design.

## Quality and verification notes

The tests and builds recorded here are local checks only. They do not prove successful external payment, deployed-file persistence, MongoDB production behavior, or device-level visual quality. The exact pass/fail/blocked status is maintained in [Testing and known issues](./TESTING_AND_KNOWN_ISSUES.md).
