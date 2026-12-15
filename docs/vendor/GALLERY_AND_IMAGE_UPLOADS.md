# Gallery and image uploads

## Vendor operations

Vendors can update gallery/profile/menu images through vendor upload middleware. Gallery subdocuments are embedded in `Vendor.gallery`; they are not separate MongoDB collections.

The update API computes SHA-256 content hashes and rejects duplicate uploaded bytes, including duplicate files in the same request. Existing gallery entries are also compared by stored or calculated content hash.

Gallery fields include URL, category, alt text, MIME type, size, sort order, cover flag, moderation status/reason, reviewer, and upload time.

## Moderation

Admin can list gallery reviews and moderate an image:

- `GET /api/2026/admin/vendors/gallery/review`
- `PATCH /api/2026/admin/vendors/:vendorId/gallery/:imageId/moderation`

These require the `gallery:moderate` permission. Allowed moderation statuses are `pending`, `approved`, and `rejected`.
