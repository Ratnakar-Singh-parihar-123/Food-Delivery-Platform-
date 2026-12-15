# Service Area Complete Workflow

Existing service-area routes and `isVendorServiceable` validation remain authoritative for checkout and discovery. GeoJSON coordinates use [longitude, latitude]. Vendor requests require Admin approval.

Gap-closure fixes:
- Removed the unauthorized 5 km vendor-location fallback.
- Rejected, pending and inactive areas are not accepted as active coverage.
- Vendor requests prevent duplicate pending names and allow rejected requests to be corrected and resubmitted.
