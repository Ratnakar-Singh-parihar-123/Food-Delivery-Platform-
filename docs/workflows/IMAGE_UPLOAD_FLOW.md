# Image upload flow

```mermaid
sequenceDiagram
  participant User as Vendor/Admin/Rider
  participant API as Express
  participant Multer as Upload middleware
  participant FS as server/uploads
  participant DB as MongoDB
  User->>API: Multipart upload
  API->>Multer: Validate auth and file
  Multer->>FS: Write permitted file
  API->>DB: Store URL/path and metadata
  Admin->>API: Moderate vendor gallery
```

Profile, gallery, menu, registration, rider document, banner, and coupon media use route-specific middleware. Production deployments need durable storage.
