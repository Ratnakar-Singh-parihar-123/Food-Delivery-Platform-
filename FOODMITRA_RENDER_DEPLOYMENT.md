# FoodMitra Render Deployment

## Important production limitation

Render Free services are not production services. Render documents that they
spin down after inactivity and have ephemeral filesystems; only paid web
services can attach persistent disks. Use Free only for a demo/preview. This
application is not production-ready on Render Free.

## API service configuration

- Root Directory: `server`
- Build Command: `npm install` (or `npm ci` when the service uses the committed
  lockfile)
- Start Command: `npm start`
- Health Check Path: `/api/2026/health`
- Environment: explicitly set `NODE_ENV=production`

The `npm start` wrapper also sets production mode and validates configuration.
Do not use `node server.js` or `npm run start:api` for Render unless
`NODE_ENV=production` is explicitly set. `server/config/loadEnvironment.js`
defaults an unset environment to development for direct local startup.

## Required production environment

Set `MONGODB_URI`, all five role-specific `JWT_*_SECRET` values, `CLIENT_URL`,
`TRUST_PROXY_HOPS=1`, and the ImageKit/Supabase variables documented in
[FOODMITRA_ENV_VARIABLE_REFERENCE.md](./FOODMITRA_ENV_VARIABLE_REFERENCE.md).
Keep `SHOW_TEST_OTP=false` and
`RIDER_DEV_OTP_FALLBACK_ENABLED=false`. Do not set test OTP phone numbers.

Use ImageKit for public images and a private Supabase bucket for private
documents. Keep credentials only in Render's backend environment. The startup
check rejects development OTP fallback and invalid storage configuration.

## Disk configuration

The current production application deliberately rejects local upload drivers.
For normal production uploads, no Render disk mount is required: ImageKit and
Supabase provide persistent object storage.

If migrating old local files from a paid Render service, attach a disk at
`/var/data`, confirm that the old files are actually present there, and set
`UPLOAD_STORAGE_DIR=/var/data/uploads` only for the migration run. The new
production storage drivers must still be ImageKit/Supabase or explicitly
configured legacy R2. Never treat a free instance filesystem as persistent.

## Live deployment status

The deployed health endpoint was queried and returned
`environment: "development"` with MongoDB connected and Redis disabled. This
confirms a live production configuration failure; no Render dashboard access
was available to change its environment or start command. Correct the
environment/start command above, redeploy, then verify the endpoint returns
`environment: "production"`. Do not hardcode the health response.
