# Setup and deployment

## Requirements and package layout

Use the Node version required by each app manifest. Install dependencies separately in `server/`, `web-panel/`, `customerApp/`, `riderApp/`, and `FoodMitraHouseTiffin/`; there is no root package orchestration.

## Backend

1. Configure variable names from `server/.env.example` in a private local `server/.env`.
2. Start MongoDB. Replica-set transactions are required for booking/capacity/payment paths that use Mongo sessions.
3. Run:

   ```sh
   cd server
   npm ci
   npm run dev
   ```

4. The default HTTP port is `9000`; API prefix is `/api/2026`. Health check: `GET /api/2026/health`.
5. Backend environment variable names include: `PORT`, `MONGODB_URI`, `CLIENT_URL`, role-specific `JWT_*_SECRET`, `RAZORPAY_KEY_ID`, `RAZORPAY_KEY_SECRET`, `RAZORPAY_WEBHOOK_SECRET`, Firebase Admin fields, `ROUTING_PROVIDER=google`, `GOOGLE_MAPS_API_KEY`, SMTP fields, Twilio fields, and `NODE_ENV`. Values must remain private.

### Local MongoDB replica set for integration testing

From the repository root, when Docker Compose is installed:

```sh
docker compose -f server/tests/replica-set.compose.yml up -d
docker compose -f server/tests/replica-set.compose.yml ps
cd server
MONGODB_REPLICA_URI='mongodb://localhost:27017/foodmitra_test_event_settlement?replicaSet=rs0' \
  node tests/eventSettlement.integration.test.js
cd ..
docker compose -f server/tests/replica-set.compose.yml down
```

The integration test drops its selected database. Use only a disposable `foodmitra_test...` database; never point it at development-shared or production data.

## Web panel

```sh
cd web-panel
npm ci
npm run dev
npm run build
npm run preview
```

Vite configuration reads `VITE_API_BASE_URL`, `VITE_SOCKET_URL`, and optional `VITE_STATIC_BASE`. Image URLs resolve against the API origin when no static base is supplied; if setting `VITE_STATIC_BASE`, use the backend origin serving `/uploads`, not the `/api/2026` path.

## React Native applications

Install dependencies within each app folder with `npm ci`, then use the scripts declared in that app's `package.json`:

```sh
npm start
npm run android
npm run ios
npm test
npm run lint
```

The Customer App uses `API_BASE_URL`, `SOCKET_URL`, `CUSTOMER_AI_ASSISTANT_ENABLED`, `RAZORPAY_KEY_ID`, and `GOOGLE_MAPS_API_KEY` from its environment configuration. Native Firebase files/configuration are platform-specific. Rider and House Tiffin API configuration should be reviewed in `riderApp/src/api/riderApi.js` and `FoodMitraHouseTiffin/src/api/tiffinHouseApi.js`; the Rider API/socket clients currently include a hard-coded service origin. The House Tiffin API reads `API_BASE_URL` when supplied and otherwise falls back to its source default.

## Upload storage and deployment

The API mounts `server/uploads` at `/uploads`; the gallery stores relative paths and Admin/Vendor clients prepend the configured backend origin. Local upload persistence was verified, but a deployed URL/durable filesystem was not. Production hosting must mount persistent storage at the backend upload directory or images may disappear after instance replacement/redeploy. Do not assume ephemeral container disk is durable.

## Deployment checklist

- Provide unique server-side secrets through the platform's secret manager; never put backend payment/JWT/Firebase/Twilio secrets in Vite/mobile variables.
- Configure CORS `CLIENT_URL`, API base, socket origin, and image origin consistently.
- Use TLS and trusted forwarded-header configuration.
- Provision MongoDB replica-set capability for transactions and verify indexes.
- Configure persistent file storage for `/uploads`, backups, and access controls.
- Configure Razorpay webhooks and test signatures in test mode before live credentials.
- Build and smoke-test each client against staging before production.
