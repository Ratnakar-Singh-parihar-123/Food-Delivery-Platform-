# FoodMitra Free-Tier Usage and Limits

Provider quotas change; recheck each official pricing page before launch.
These quotas do not establish that the overall FoodMitra ecosystem can operate
reliably or entirely free of charge.

| Provider/service | Current free allowance or limitation | FoodMitra impact |
|---|---|---|
| Render Free web service | 750 instance hours per workspace/month; spins down after 15 idle minutes; ephemeral filesystem; no persistent disk; Render says not for production | Preview only; API and socket cold starts and operational availability are unsuitable for production |
| ImageKit Forever Free | 3 GB DAM storage and 20 GB monthly bandwidth | Public product/profile/banner image capacity and egress are finite |
| Supabase Free Storage | 1 GB file storage and 5 GB egress; Free projects pause after 1 week inactivity | Private KYC documents can exceed quota; inactivity can pause access |
| Supabase Free database | 500 MB database size; free project pause after inactivity | Not used as FoodMitra's MongoDB, but storage-project pause still affects private files |
| Cloudflare Pages Free | 500 builds/month; one concurrent build; 20-minute build timeout; up to 20,000 files/site; 25 MiB per asset | Suitable for static panel delivery within limits; does not host API, database, workers, sockets, or private files |
| Cloudflare R2 Standard Free | 10 GB-month storage, 1 million Class A requests/month, 10 million Class B requests/month; internet egress free | Useful legacy/optional object storage; paid usage can begin above quotas |

Important costs are outside these static-host/storage quotas: SMS/voice OTP,
payment gateway charges, maps/geocoding/routing, email delivery, database
hosting/backups, monitoring, and potentially production compute. No live usage
meter or payment account was checked, so this audit does not assert a zero-cost
operating forecast.

## Production suitability

The requested all-free constraint conflicts with production readiness:

- Render Free is explicitly not for production and cannot preserve local files.
- Supabase Free can pause after inactivity and has limited storage/egress.
- OTP, maps, payments, and support integrations may incur third-party charges.

Use the free tiers only for development, a demo, or a low-risk preview. Before
production, choose plans with availability, backups, support, resource limits,
and data-retention characteristics that meet the business requirements.

## Official references

- [Render free services](https://render.com/docs/free)
- [ImageKit plans](https://imagekit.io/plans)
- [Supabase pricing](https://supabase.com/pricing)
- [Cloudflare Pages limits](https://developers.cloudflare.com/pages/platform/limits/)
- [Cloudflare R2 pricing](https://developers.cloudflare.com/r2/pricing/)
