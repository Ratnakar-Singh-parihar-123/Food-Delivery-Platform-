# Vendor registration flow

```mermaid
sequenceDiagram
  participant V as Vendor app/web
  participant API as /api/2026/vendors
  participant DB as MongoDB
  participant A as Admin
  V->>API: POST /register with multipart documents
  API->>DB: Insert Vendor and document paths
  API-->>V: OTP/registration status
  V->>API: POST /verify/email
  API->>DB: Verify OTP/state
  A->>API: PATCH /admin/vendors/:vendorId/approve
  API->>DB: Set approved status
```

The registration fee/payment/waiver stages are not implemented. Vendor status, account documents, and Admin approval are the implemented gate.
