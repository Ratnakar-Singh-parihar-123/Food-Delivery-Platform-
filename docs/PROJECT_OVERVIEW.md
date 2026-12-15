# Project overview

FoodMitra is a multi-client food ordering and local-services platform implemented as:

- `customerApp/`: Expo/React Native customer application.
- `riderApp/`: Expo/React Native delivery partner application.
- `vendorApp/`: Expo/React Native vendor application.
- `FoodMitraHouseTiffin/`: Expo/React Native Tiffin House application.
- `web-panel/`: React/Vite public website, web vendor panel, and web admin panel.
- `server/`: Express API, Mongoose data access, Socket.IO, Razorpay integration, Redis cache, and local uploads.

The API base is `/api/2026`. The backend serves uploaded files from `/uploads`.

## Implemented capabilities

- Customer authentication, profile, addresses, discovery, menus, coupons, and orders.
- Vendor registration, profile, approval, categories, gallery, menu, bakery, bookings, and house-Tiffin operations.
- Rider registration, OTP login, documents, order assignment, delivery OTP, earnings, and COD remittance.
- Admin authentication, vendor/rider/customer management, analytics, audit logs, financial configuration, and settlement screens.
- Restaurant table reservations, event packages and bookings, room reservations, and feature subscriptions.
- Razorpay checkout and webhook lifecycle; external provider behavior requires production configuration.
- Socket.IO order tracking and notifications.

## Not implemented or not enabled

- A registration-fee payment/waiver module is not present in the inspected routes or models.
- A general customer event-cancellation/refund endpoint is not present.
- Live bank-payout and Razorpay Route behavior cannot be verified without provider credentials and activation.
- Table reservations do not use a paid checkout; the current booking fee is represented as not-required/zero-fee.
- Production durability of local `/uploads` storage must be supplied by deployment infrastructure.

## Status and source of truth

The source code is authoritative. When a UI label differs from a route or model, use the route/model and update the UI or documentation. Validation status is in [Testing status](./testing/IMPLEMENTATION_STATUS.md).
