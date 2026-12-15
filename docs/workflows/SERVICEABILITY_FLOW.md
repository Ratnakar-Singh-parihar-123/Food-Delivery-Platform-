# Serviceability flow

```mermaid
flowchart TD
  C[Customer coordinates] --> API[Discovery API]
  API --> Vendor[Nearby vendor lookup]
  Vendor --> Area[ServiceArea/location rules]
  Area --> Online[Vendor online/status]
  Online --> Cache[Optional Redis cache]
  Cache --> Response[Filtered vendor list]
```

Tiffin discovery has a server-authoritative maximum radius configured through `TIFFIN_DISCOVERY_MAX_RADIUS_KM`. Vendor discovery uses route/serviceability utilities and may cache successful public responses.
