# Image upload flow

```mermaid
sequenceDiagram
  participant User as Vendor/Admin/Rider
  participant API as Express
  participant Multer as Upload middleware
  participant Store as Local persistent disk or S3-compatible object storage
  participant DB as MongoDB
  User->>API: Multipart upload
  API->>Multer: Validate auth and file
  Multer->>API: Buffer after size, MIME, extension, and signature checks
  API->>Store: Persist immutable uniquely named image
  API->>DB: Store public image URL and metadata
  API->>Store: Remove replacement only after DB commit
  Admin->>API: Moderate vendor gallery
```

Profile, gallery, menu, registration, rider document, banner, and coupon media use route-specific middleware. Production deployments need durable storage.

Banner uploads default to local disk only in development. Production must
explicitly select a mounted persistent disk or S3-compatible object storage;
the API refuses to start when durable storage configuration is missing.
MongoDB stores a stable public URL, and the previous image is retained until
the replacement record has been saved successfully.
