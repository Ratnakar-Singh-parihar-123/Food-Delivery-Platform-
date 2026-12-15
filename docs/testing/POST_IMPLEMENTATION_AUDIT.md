# Post-implementation audit

Audit date: 2026-12-10

This document compares repository code and tests. It does not treat UI presence or mocked provider behavior as live implementation evidence.

## Feature traceability matrix

| Feature | Frontend | Backend | Database | Tests | Status |
|---|---|---|---|---|---|
| Rider COD collection | Rider app order completion | OTP delivery and COD reserve/collect service | `RiderCashCollection`, `Rider`, `Order` | `riderCodFinancial.test.js` | Fully Implemented |
| Rider COD online settlement | Rider earnings deposit UI | `create/verify` remittance payment routes | `RiderCashRemittance` | Rider COD/payment tests | Partially Implemented |
| Physical rider cash handover | No dedicated physical-cash screen | Cash remittance submit/confirm/reject API | `RiderCashRemittance`, allocations | `riderCodFinancial.test.js` | Partially Implemented |
| Vendor-wise COD attribution | Admin vendor-wise COD table | Vendor COD ledger/report plus rider remittance allocations | `VendorCodLedger`, `RiderCashCollection`, `RiderCashRemittance` | `riderCodFinancial.test.js`, `vendorCodReconciliation.test.js` | Fully Implemented |
| Admin cash verification | Admin finance UI and remittance view | Confirm/reject Admin routes | `RiderCashRemittance` | `adminFinanceCentre.test.js` | Fully Implemented |
| Vendor payable | Vendor earnings/Admin settlement UI | Effective commission snapshots and settlement service | `VendorSettlement`, `FinancialLedger` | `vendorSettlement.test.js`, checkout tests | Fully Implemented |
| Vendor settlement | Admin/vendor settlement UI | Route-gated provider settlement and reconciliation | `VendorSettlement`, ledger entries | `vendorSettlement.test.js` | Pending External Verification |
| Payment gateway verification | Customer/mobile/provider checkout | Signature and webhook verification | `Payment`, `RazorpayWebhookEvent` | Signature/webhook tests | Pending External Verification |
| Refund and reversal | Admin refund UI | Idempotent refund requests/provider lifecycle | `Refund`, `Payment`, ledger | Checkout/webhook tests | Partially Implemented |
| Registration fee | Vendor status/payment API; Admin API; no complete dedicated UI | Effective configuration, exemptions, Razorpay payment | Registration fee configuration/payment/exemption models | `registrationFee.test.js` | Partially Implemented |
| Individual vendor fee exemption | Admin API; no complete dedicated UI | Exemption model/controller/audit | `VendorRegistrationFeeExemption` | `registrationFee.test.js` | Partially Implemented |
| Bakery products | Vendor mobile app | `/vendors/bakery` CRUD | `BakeryProduct` | `bakeryAddons.test.js` | Fully Implemented |
| Celebration/event packages | Customer, vendor, and Admin web/mobile event UI | Event booking routes/configuration | `Vendor.eventBooking`, `EventBooking`, `EventSettlement` | `eventBooking.test.js`, settlement tests | Fully Implemented |
| Package bookings/cancellation | Customer cancellation route; no complete vendor/Admin cancellation UI | Event cancellation/refund API and webhook reconciliation | `EventBooking.cancellation`, `Refund` | `eventCancellation.test.js` | Partially Implemented |
| Gallery duplicate uploads | Vendor web/mobile gallery | SHA-256 content duplicate guard added | `Vendor.gallery.contentHash` | `vendorGallery.test.js` | Fully Implemented |
| Gallery moderation | Admin gallery review UI | Moderation routes and permission | `Vendor.gallery` subdocuments | `vendorGalleryModeration.test.js` | Fully Implemented |
| Online/offline status | Vendor web/mobile controls | Approved-vendor status route | `Vendor.isOnline`, `acceptingOrders` | Vendor route/auth tests | Fully Implemented |
| Admin service areas | Admin web CRUD/toggle UI | Admin service-area routes | `serviceArea` | `locationServiceability.test.js` | Fully Implemented |
| Vendor service-area requests | Vendor API client; no complete dedicated submission screen | Vendor submit and Admin review routes | `VendorServiceAreaRequest`, `ServiceArea` | `vendorServiceAreaRequest.test.js` | Partially Implemented |
| Order detail modal | Customer app modal | Sub-order detail API | `Order`, `ParentOrder` | Customer and order tests | Fully Implemented |
| Audit log clickable rows | Audit table plus detail modal | Audit list/detail API | `auditLog` | No frontend interaction test | Fully Implemented |
| Overview/report route consolidation | Canonical analytics routes and compatibility redirects | Separate analytics endpoints | Multiple models | Web build/Node tests | Partially Implemented |
| Rider payout bank transfer | Admin approval UI | Approved record, process returns 503 | `RiderPayout` | No live test | Partially Implemented |

## Critical findings

1. **Vendor-wise COD attribution is missing.** `RiderCashCollection` identifies an order and rider but the rider cash report does not aggregate cash by vendor. Vendor settlement and COD collection are therefore separate records.
2. **Rider available COD balance mismatch was corrected.** The earnings API now derives available deposit from outstanding COD minus pending remittance instead of cumulative collection minus pending remittance.
3. **Gallery duplicate uploads are prevented.** The gallery schema now stores SHA-256 `contentHash`, and the update controller rejects an uploaded duplicate against existing images or another image in the same request.
4. **Physical and online rider cash settlement are separate workflows.** Provider-verified online settlement and Admin-verified physical cash remittance share `RiderCashRemittance` but do not prove the same physical custody event.
5. **Rider bank payout remains unimplemented externally.** Admin approval creates/holds payout state; processing explicitly returns 503.
6. **Registration fee and vendor exemption are absent.** They must not be represented as implemented in the user manuals or API inventory.

## Audit fixes

- Rider Jest clipboard native mock was added; App test now passes.
- Audit log table rows now open the detail modal by keyboard and pointer.
- Gallery duplicate test coverage was added.
- Rider deposit availability now matches the backend outstanding-balance guard.

## Recommended priority

1. Add vendor attribution to COD collections and rider reports.
2. Complete dedicated Admin/Vendor registration-fee and exemption UI.
3. Complete vendor/Admin event cancellation UI and live gateway refund verification.
4. Complete vendor service-area submission and Admin review UI.
5. Add live-provider sandbox evidence for Razorpay capture, webhook, Route, and refund.
6. Consolidate Overview and Reports routes or document the aliases as compatibility routes.
