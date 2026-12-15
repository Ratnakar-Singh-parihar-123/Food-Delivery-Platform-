# Admin Screen Implementation Matrix

Status values: COMPLETED, PARTIAL, BLOCKED, NOT STARTED.

| Area | Routes / pages | Audited | Backend connected | Automated evidence | Status |
|---|---|---:|---:|---:|---|
| Auth | Login, Forgot Password | Yes | Yes | Code/backend audit | PARTIAL |
| Dashboard | Dashboard | Yes | Yes | Build + backend tests | COMPLETED |
| Analytics | Overview, Sales, Order Analytics | Yes | Yes | Build/code audit | PARTIAL |
| Operations | Live Orders, All Orders, Live Map | Yes | Yes | Build/code audit | PARTIAL |
| Customers | Customers | Yes | Yes | Build/code audit | PARTIAL |
| Vendors | Vendors, Approvals, Vendor types, Gallery | Yes | Yes | Build/backend tests | PARTIAL |
| Riders | Riders, Payouts | Yes | Yes | Build/backend tests | PARTIAL |
| Orders | All/Live/Details and lifecycle screens | Yes | Yes | Backend lifecycle tests | PARTIAL |
| Finance | Finance Centre, Payments, Settlements, Payouts | Yes | Yes | Financial test suite | COMPLETED |
| COD | Rider and receiving-account screens | Yes | Yes | COD reconciliation tests | COMPLETED |
| Registration Fees | Configuration, exemptions, payments | Yes | Yes | Registration fee tests | COMPLETED |
| Service Areas | Platform areas and vendor requests | Yes | Yes | Backend tests | PARTIAL |
| Tiffin | Approvals, Houses, Earnings, Subscriptions | Yes | Yes | Tiffin contract tests | PARTIAL |
| Bookings | Table, Event, Room, Feature | Yes | Yes | Backend booking tests | PARTIAL |
| Campaigns | Banners, Coupons, Push/Notification Center | Yes | Yes | Build/code audit | PARTIAL |
| Content | Categories, Popular Foods, Explore | Yes | Yes | Backend category tests | PARTIAL |
| System | Profile, Settings, Audit Logs | Yes | Yes | Build/code audit | PARTIAL |
| Unsupported | Add Vendor, Business Types, Staff, Roles, Reviews, Icons | Yes | Partial/none | Placeholder or missing API | BLOCKED |

Completing a route in this matrix means code/backend integration was audited; it does not imply live provider/device verification.
