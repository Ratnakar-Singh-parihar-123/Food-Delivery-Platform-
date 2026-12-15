# Customer Favorites: implementation and verification

## Findings and root cause

The customer app uses `API_BASE` from its environment configuration and the
Axios interceptor attaches the saved customer bearer token. Favorites calls use
the `/customers/favorites` paths under the `/api/2026` base, and the protected
backend routes attach the authenticated customer as `req.customer`. The local
controller accepts that identity and scopes reads and writes to it.

The verified runtime mismatch was environment routing: the existing local
runtime configuration resolved to the production API, while the passing
integration tests exercised the local backend. Therefore, local controller
fixes and test results alone did not establish that the running app was using
that code. No request was sent to production, so a remote production response
or remaining remote-side defect was not independently observed.

Development builds now map missing configuration or the known production API
host to a safe local endpoint. An explicitly configured non-production staging
or local endpoint is honored. Release builds preserve the existing configured
URL and production fallback behavior. The debug endpoint resolution is covered
by automated tests.

## API contract

The API base includes `/api/2026`. The authenticated requests are:

- `GET /customers/favorites`
- `POST /customers/favorites` with
  `{ itemId, vendorId?, vendorType?, favoriteType? }`
- `DELETE /customers/favorites/:itemId?vendorType=...&favoriteType=...`

`vendorType` is `vendor` or `tiffinHouse`; `favoriteType` is `dish` or
`restaurant`. Successful responses use `success: true` and
`data.favourites`. Add returns `201` when newly saved and `200` for an existing
favorite. Remove returns `200` after confirming the item is absent from the
customer's saved list. Missing authentication is `401`; invalid input is
`400`; missing records are `404`; unavailable records are `409`.

## Implemented safeguards

- The backend validates ObjectIds, item/vendor relationships, and availability;
  resolves dishes, restaurants, and Tiffin House records from their respective
  collections; and rejects unavailable or deleted records from new adds.
- Atomic customer-document updates prevent concurrent duplicate adds and scope
  removal to the authenticated customer. Add/remove responses are checked
  against the resulting database state before success is returned.
- Deleted favorites remain serializable from their saved snapshot, with
  `isDeleted` and `isAvailable` flags for safe UI display.
- The app uses the authenticated API response as its source of truth. It checks
  the response shape and expected final item state before updating local state
  or showing success. Mutations are serialized, duplicate taps are guarded,
  account changes clear visible favorites, and stale refreshes cannot overwrite
  newer confirmed mutations.
- Favorites can be refreshed from the screen. Loading, empty, unavailable,
  authorization, and request-error states are surfaced without clearing saved
  state on a failed refresh.
- Development diagnostics report action, item ID/type, endpoint, method,
  status, and a sanitized response summary. They do not log bearer tokens or
  customer profile details. Backend operation diagnostics are disabled in
  production.
- Dish, restaurant, and Tiffin House entries retain separate `vendorType` and
  `favoriteType` identities so matching IDs do not collide.

## Safe local Android configuration

`customerApp/.env.example` contains local emulator defaults:

- API: `http://10.0.2.2:9000/api/2026`
- Socket: `http://10.0.2.2:9000`

For a local Android debug build, start the backend on port `9000` with an
isolated test database, then build with the example environment selected:

```sh
cd customerApp/android
ENVFILE=../.env.example ./gradlew app:assembleDebug
```

For iOS Simulator, configure the local API and socket host as
`127.0.0.1:9000`. For a physical device, use an approved staging host or the
development machine's reachable LAN address; do not use production as staging.
Use only an authorized staging account. Do not copy an unknown saved session or
put customer credentials in a committed environment file.

## Automated verification evidence

The isolated backend runner completed successfully after the Favorites
controller/test changes. Its Favorites integration checks exercised:

- authenticated GET/POST/DELETE and unauthenticated access;
- valid and invalid item IDs, unsupported types, vendor mismatch, and
  unavailable items;
- dish, restaurant, Tiffin House, and Tiffin menu add/remove operations;
- duplicate concurrent adds and MongoDB document persistence;
- removal scoped to a second customer's own favorite without affecting the
  first customer; and
- deleted-item snapshots.

The focused Customer App tests passed after API environment resolution, screen
refresh/error handling, and multi-type regression coverage were added. They
cover confirmed add/remove, failure without false success, 401 handling,
rapid duplicate taps, stale refresh protection, account scoping, screen empty
and error states, and development/release API URL resolution.

Commands:

```sh
cd server && npm run test:isolated
cd customerApp && npm test -- --runInBand __tests__/apiConfig.test.js __tests__/FeedbackAndFavourites.test.jsx __tests__/AppUIContext.test.jsx
cd customerApp && npm test -- --runInBand
cd customerApp && npx eslint src/config/api.js src/api/customerApi.js src/context/AppUIContext.jsx src/screens/profile/FavouritesScreen.jsx __tests__/apiConfig.test.js __tests__/FeedbackAndFavourites.test.jsx
cd customerApp && npx tsc --noEmit
cd customerApp/android && ENVFILE=../.env.example ./gradlew app:assembleDebug
```

Verification results:

- `server/npm run test:isolated`: passed, including the isolated MongoDB
  Favorites add/remove, persistence, duplicate, validation, and account
  isolation checks.
- Customer App Jest: 35 suites and 174 tests passed; the focused Favorites
  selection passed 3 suites and 20 tests.
- Targeted ESLint: no errors; one inline-style warning remains in
  `FavouritesScreen.jsx`.
- `tsc --noEmit`: blocked by four existing implicit-`any` diagnostics in the
  unrelated `__tests__/App.test.tsx`; no TypeScript source in the Favorites
  change was added.
- Android `app:assembleDebug`: passed. Gradle confirmed it read
  `../.env.example`, whose Android API endpoint is the local emulator host.

## Runtime verification limits

No staging API URL or authorized staging customer session was provided. The
installed emulator's stored session is unknown and was not used. No production
requests, production database mutations, deployment, or real-device
add/remove/restart tests were performed. Consequently, backend persistence is
verified only in the isolated integration database; Android runtime persistence
and account isolation remain blocked on an approved staging environment and
authorized test accounts.
