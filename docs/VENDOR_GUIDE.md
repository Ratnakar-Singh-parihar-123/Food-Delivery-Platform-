# Vendor guide

This guide covers the standard restaurant/vendor web workspace. House Tiffin partner accounts use a separate native app and backend route family.

## Account and setup

1. Register using the Vendor registration form and provide business, owner, contact, address, and required document details.
2. Verify email when prompted, sign in, and complete the profile/business/address information.
3. A Vendor must be approved before using approved-vendor operations such as dashboard, orders, bookings, earnings, and feature pages. Pending/rejected accounts are routed to their status page.
4. Add menu categories and products. Product image upload is a separate endpoint from the restaurant gallery.

Relevant screens/API: `web-panel/src/App.jsx`, `web-panel/src/layouts/VendorLayout.jsx`, `web-panel/src/context/VendorContext.jsx`, `web-panel/src/api/vendorApi.js`, `server/routes/vendorRoutes.js`, and `server/middleware/vendorAuth.js`.

## Restaurant gallery

1. Open Vendor profile and use the Restaurant photo gallery editor.
2. Select JPG, PNG, or WEBP images. The UI accepts images up to 8 MB each and supports up to 20 gallery entries. The upload middleware accepts up to 12 files in one save request.
3. Assign categories (`cover`, `exterior`, `interior`, `dining`, `food`, `additional`), descriptions, ordering, and exactly one primary cover.
4. Preview, replace, reorder, remove, and save. Newly uploaded images enter `pending` moderation; existing image moderation status is preserved.
5. Admin approves or rejects each image. Rejection requires a reason. Only approved images (plus legacy images treated as approved for compatibility) are returned in customer-facing gallery helpers.
6. Replace/re-upload a rejected image to submit a new pending image. A moderation decision is attached to one image, not the entire gallery.

Files: `web-panel/vendorPanel/components/VendorGalleryEditor.jsx`, `server/middleware/vendorUpload.js`, `server/controllers/vendorController.js`, `server/models/vendor.js`, `web-panel/adminPanel/pages/AdminGalleryReview.jsx`.

## Orders and catalog

- Use the dashboard and order screens to review new/live orders, accept or reject eligible orders, and advance preparation/pickup states.
- Keep order notes and availability current. Status transitions are checked server-side; a customer cannot cancel after the order leaves `placed`.
- Manage categories/menu products through the Vendor menu/category screens. These upload endpoints are separate from gallery upload.
- Completed orders feed the food settlement workflow only after its eligibility rules are satisfied.

## Table reservations and events

- Table reservations require Admin-enabled feature access plus a vendor schedule. Configure supported days, slots, capacity, blocked dates, and guest limit. Current reservations are free/no-payment; do not promise paid reservation checkout.
- Event booking is a distinct feature. Configure event packages, rates, guest capacity, durations, facilities, days/start times, and blocked dates. The feature must be enabled for that Vendor by Admin and be within its validity period.
- Review customer event requests and send a quote with total/advance values. The customer must approve and pay the advance before the booking confirms. Keep dates/capacity current; overlapping bookings are validated by the backend.
- Mark an event completed after the service. Admin review/approval is required before event advance settlement is transferred.

## Earnings, commission, and settlement

- Vendor financial views are scoped to the authenticated Vendor by the backend.
- Food order settlements use the delivery/order eligibility rules. Event settlements are separate and do not inherit delivery-based eligibility.
- Commission snapshots preserve the effective rule at transaction time. Changing a commission setting does not rewrite previous snapshots.
- Vendor feature subscriptions show status/validity and may require a backend-verified payment. Do not treat a client callback as activation proof.
- Keep bank and linked-account verification current for transfers.

## Validation and support

Uploads accept only JPG/PNG/WEBP and have server-side MIME/content and size validation. Invalid image content, invalid gallery references, duplicate IDs, missing cover selection, and gallery size limits are rejected by the backend. Use the error response rather than assuming a save succeeded.

For House Tiffin accounts, use the separate `FoodMitraHouseTiffin` app; see [Setup](./SETUP_AND_DEPLOYMENT.md) and [Booking flows](./BOOKING_FLOWS.md).
