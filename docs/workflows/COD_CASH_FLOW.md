# COD cash flow

```mermaid
sequenceDiagram
  participant C as Customer
  participant R as Rider
  participant API as API
  participant DB as MongoDB
  participant A as Admin
  C->>R: Receives delivery and OTP
  R->>API: Complete delivered order
  API->>DB: Reserve->collected COD and ledger entry
  R->>API: Submit partial/full remittance
  API->>DB: Create pending remittance
  A->>API: Confirm or reject remittance
  API->>DB: Adjust rider outstanding/remitted values
```

Collection, remittance, confirmation, and rejection are append/idempotency controlled in the rider financial service and models.
