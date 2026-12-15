# Admin panel guide

## Table of contents

- Access
- Vendor and rider management
- Service areas
- Finance
- Audit and reports

## Access

Sign in through the Admin login route in `web-panel/src/pages/auth/AdminLogin.jsx`. The API uses `JWT_ADMIN_SECRET` and Admin permissions.

## Vendor management

Open Vendors, review pending accounts and registration documents, then approve, reject, block, unblock, or change status. Gallery moderation and bank/linked-account actions require financial/gallery permissions.

## Rider management

Review rider documents and approve/reject/block/unblock accounts. Monitor rider earnings and COD remittances in Payments.

## Customer and catalog management

The Admin panel can inspect customers, global categories, popular foods, banners, coupons, service areas, and bookings.

## Finance

Use [COD reconciliation](./COD_RECONCILIATION.md), [vendor settlements](./VENDOR_SETTLEMENTS.md), and [reports](./REPORTS_AND_ANALYTICS.md). Financial mutations require payment/financial permission middleware.

## Audit

Open `GET /api/2026/admin/audit/logs`-equivalent UI views to inspect actor, action, target, changes, and request metadata.
