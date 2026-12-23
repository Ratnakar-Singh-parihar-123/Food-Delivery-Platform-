# Render Free Deployment Assessment

## Decision

Render Free is suitable only for a demo/preview, not this production food
delivery service. Render's current free-service documentation states that
Free web services spin down after 15 minutes without traffic, use ephemeral
filesystems, and cannot attach persistent disks. It explicitly says not to use
Free instances for production.

The app's persistent uploads do not need a Render disk when ImageKit and
private Supabase Storage are configured. The backend, however, still depends on
continuous API/socket availability, a live database, payment/OTP integrations,
and production-grade operations. Sleeping instances and free-tier provider
pauses are not an acceptable production availability target.

## Preview deployment configuration

- Root Directory: `server`
- Build Command: `npm install` (use `npm ci` if the committed lockfile is
  available in the configured service root)
- Start Command: `npm start`
- Health Check: `/api/2026/health`
- Set `NODE_ENV=production` explicitly in Render Environment.
- Configure MongoDB, all five JWT secrets, exact `CLIENT_URL` origins, and
  ImageKit/Supabase secrets from
  [FOODMITRA_ENV_VARIABLE_REFERENCE.md](./FOODMITRA_ENV_VARIABLE_REFERENCE.md).
- Keep `SHOW_TEST_OTP=false` and
  `RIDER_DEV_OTP_FALLBACK_ENABLED=false`.

The `npm start` command executes `server/scripts/runServices.js`, which sets
production mode and starts both the API and menu-import worker. Do not start
Render with `node server.js` or `npm run start:api` while `NODE_ENV` is unset.
The loader uses development as the direct-start default.

## Storage configuration

Use `PUBLIC_UPLOAD_STORAGE_DRIVER=imagekit` and
`PRIVATE_UPLOAD_STORAGE_DRIVER=supabase`. The local driver is prohibited in
production, even when `UPLOAD_STORAGE_DIR` is set. Do not rely on Render's
ephemeral filesystem.

For a one-time migration from files on an old paid Render disk, attach the
source disk at `/var/data`, confirm the upload tree exists there, and set
`UPLOAD_STORAGE_DIR=/var/data/uploads` during migration. Do not delete the
source disk until the inventory, checksums, application URLs, and private
document authorization have been verified.

## Live status verified during this audit

The live endpoint
`https://food-delivery-platform-ypx6.onrender.com/api/2026/health` returned:

- `environment: "development"`
- MongoDB: `connected`
- Redis: `disabled`

This is a live FAIL for production environment configuration. Render dashboard
access was unavailable, so no environment or start-command change was applied.
Set `NODE_ENV=production`, confirm the Start Command is `npm start` under the
`server` root, redeploy, and re-query the health endpoint. Do not change the
health handler to manufacture a production response.

## Official references

- [Render free services](https://render.com/docs/free)
- [Render persistent disks](https://render.com/docs/disks)
