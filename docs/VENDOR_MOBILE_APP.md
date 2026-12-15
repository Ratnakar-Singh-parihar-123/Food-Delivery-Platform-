# FoodMitra Vendor Mobile App

## Scope and audit method

This is the separate React Native CLI application in `vendorApp/`; it is not an
Expo app. The Web Panel audit covered the vendor routes in
`web-panel/src/App.jsx`, sidebar and topbar actions, the routed page
implementations, their API client, the corresponding server routes/controllers,
authorization middleware, and current mobile navigation/screens/API wrappers.
Admin-only screens and public/customer workflows are excluded unless they
directly define a vendor operation.

The inventory below has **35 feature groups**. Status refers to the current
mobile implementation, not a promise of future work:

- **Complete** — usable mobile workflow for the corresponding server-backed
  capability.
- **Partial** — some controls work, but the listed Web controls/gaps remain.
- **Pending** — a working Web capability has no equivalent mobile workflow.
- **N/A** — the Web control is planned, demo-only, or has no vendor backend
  contract; it must not be presented as a working mobile feature.

Current audit status across the 35 groups: **12 complete, 17 partial,
1 pending, 5 not applicable** was the Phase 9.2 baseline. After the Phase 9.3
changes below, the honest status is **30 implemented but not fully verified,
0 partial, 0 pending, 5 not applicable**. No group is marked “Complete and
tested”: the native/Web end-to-end and real-device workflows have not been
run. “Implemented but not fully verified” means a server-backed mobile
workflow exists in code; it does not imply device, production, or cross-client
verification.

Allowed current statuses are **Complete and tested**, **Implemented but not
fully verified**, **Partial**, **Pending**, and **Not applicable**. Counts are
based on the current group-level status, not the historical Phase 9.2 tally.

## Web Panel inventory and mobile parity

| # | Web screen / controls and observed backend behavior | API and server-side authorization/validation | Current mobile equivalent and status |
|---:|---|---|---|
| 1 | Vendor login; browser stores the vendor token and sends bearer auth plus cookies. | `POST /vendors/login`; session JWT and vendor account state are checked by vendor auth. | Login uses mobile bearer tokens in Keychain and per-client sessions. **Implemented but not fully verified**; no live Android/iOS + browser test. |
| 2 | Vendor registration, email OTP verification/resend, and approval-pending screens. | `POST /vendors/register`, `/vendors/verify/email`, `/vendors/resend/otp`; registration upload accepts designated KYC/business files and enforces file type/size. KYC file access is restricted to authenticated Admin Approvals. | Mobile now has registration, business/owner/contact/address/timing/bank fields, optional document/photo upload, email OTP/resend, and pending/rejected approval status. Operational tabs are gated until approval. KYC documents are stored outside public uploads; Admin Approvals fetches them through an admin-protected endpoint, while the business-front photo remains public. **Implemented but not fully verified**; no device upload or admin approval journey test. |
| 3 | Forgot-password route displays a local timer/success simulation and does not call the server. An API wrapper is mismatched; server reset endpoints do exist. | Actual server endpoints are `POST /vendors/forgot/password`, `POST /vendors/verify/reset-otp`, `PATCH /vendors/reset/password`. | Mobile has OTP request, verification, and password reset against the real endpoints. **Implemented but not fully verified**; Web simulation remains non-functional. |
| 4 | Dashboard metrics, order counts/revenue, booking/settlement summaries, trends, popular items, and refresh. | `GET /vendors/dashboard` and profile/booking data; protected vendor dashboard APIs. Dashboard trend range is fixed by the API; no arbitrary date-range or export API was found. | Dashboard surfaces real headline stats, order/status analytics, popular items, seven-day trends, booking and settlement summaries. No unsupported date filter/export control is fabricated. **Implemented but not fully verified**; no live account comparison. |
| 5 | Live/new orders, order cards, refresh, order details, and real-time events. | Vendor-protected order endpoints under `/vendors/orders` and `/vendors/panel/orders`; order ownership and lifecycle authorization are server-side. Web polls and listens to socket events. | Orders refresh on socket reconnect and app foreground, with a fallback poll; foreground notifications can open the matching order and FCM token refresh is registered. Cards render actual backend item image URLs, names and quantities. **Implemented but not fully verified**; real incoming order, background notification and duplicate-event behavior have not been tested on device. |
| 6 | All orders, preparing, ready/pickup, completed pickup, and order history; status/search filters and pagination. | `GET /vendors/panel/orders` with query filters and pagination; vendor authorization. | Mobile orders supports status filters, search, pagination, and refresh. **Implemented but not fully verified**; app filter workflows lack dedicated component tests. |
| 7 | Order detail; accept/reject with reason, preparation/pickup lifecycle actions, customer/delivery information, item/customization details. | `GET /vendors/panel/orders/:id`, `PATCH .../accept`, `/reject`, `/status`; server validates vendor ownership, current status, and allowed transitions. | Mobile detail supports accept/reject and lifecycle updates, rejection reason, actual item images/prices/customizations, and delivery information. **Implemented but not fully verified**; no live order lifecycle exercise. |
| 8 | Menu item search/filter, add/edit/delete, item image, price, description, category, availability, prep time, dietary type, add-ons, and birthday package settings. There is no separate direct-CRUD variants editor; variants/add-ons are included in Smart Import review where present. | Vendor menu item CRUD routes; image upload expects `image`, JPG/PNG/WEBP, max 5 MB; vendor ownership and item fields are validated server-side. | Mobile supports CRUD, search, category/availability filters, prep time, dietary type, add-on CRUD, birthday-package settings, actual image preview/replacement/removal, and delete progress. **Implemented but not fully verified**; no live menu workflow exercised. |
| 9 | Vendor categories: add, activate/deactivate, delete, reorder, and view assigned category imagery/icons. The legacy category API accepts icon uploads, but the audited Web Panel does not expose an icon-edit control. | `/vendors/my-categories` and legacy `/:vendorId/categories` routes; vendor authorization, category ownership, and server constraints. Legacy path ownership is checked against the authenticated vendor. | Mobile supports category assignment, availability, deletion, and server-backed reorder. The Web UI has no icon-edit workflow to mirror. **Implemented but not fully verified**; no live category workflow test. |
| 10 | Smart Menu Import: upload PDF/images, job history/status, retry, inspect every extracted item, edit fields/variants/add-ons, mark selected, approve, remove, assign/create category, duplicate warnings, commit. | `/vendors/panel/menu-imports...`; approved-vendor gate; rate limited to 10 uploads/hour; max 8 documents, 15 MB each, PDF/JPG/JPEG/PNG/WEBP with matching extension/MIME; job/item ownership checked by controller. The API and menu-import worker now start together through the default server scripts; separate deployments use `start:api` plus `worker:menu-import`. | Mobile supports Android content URIs, multiple validated uploads, manual incomplete drafts, history/retry, editable descriptions/prices/categories/dietary type/making time/images/variants/add-ons, progress and draft summary, duplicate warnings, and commit. The import-detail navigation route is registered, and uncommitted drafts also appear in Menu management. **Implemented but not fully verified**; no authenticated development upload/commit was performed. |
| 11 | Store profile: owner/contact and business information, business type, food specialization, GST/PAN, description. | `GET/PATCH /vendors/profile`, `PATCH /vendors/business`; protected vendor routes and model/controller validation. | Mobile edits business/owner/contact details, business type, food specialization, GST, PAN, description and account profile fields. **Implemented but not fully verified**; no live update/refresh comparison. |
| 12 | Store address and GPS detection/reverse geocoding. | `POST /vendors/reverse/geocode`, `PATCH /vendors/address`; authenticated vendor. | Mobile supports address editing, GPS permission/location acquisition and reverse-geocoding. **Implemented but not fully verified**; device permission and location accuracy are untested. |
| 13 | Store logo/profile-image upload, gallery image management. | `PATCH /vendors/profile/image` (5 MB image limit) and `/vendors/profile/gallery` (up to 12 images, max 8 MB each; JPG/PNG/WEBP); authenticated vendor. | Mobile supports logo upload and gallery image/category/alt-text/cover/order/removal, replacement and moderation status. **Implemented but not fully verified**; no device upload or moderation round-trip. |
| 14 | Store timings and online/offline control via profile/topbar. | `PATCH /vendors/timings`, `PATCH /vendors/online/status`; store status is protected and approval-gated where required. | Opening-hours and online-status controls exist in profile. **Implemented but not fully verified**; no live store-status change was made. |
| 15 | Popular foods: add/remove menu items and view approval/status. | `/vendors/popular/foods`; vendor-scoped menu ownership. | Mobile Popular Items workflow supports available API actions. **Implemented but not fully verified**; no live approval workflow test. |
| 16 | Table-booking configuration: enabled state, available days, slots, capacity, advance window, blocked dates, table types. Activation/expiry is FoodMitra-controlled. | `/table-bookings/vendor/schedule`; approved vendor; controller validates schedule and table configuration. | Mobile edits days/slots/capacity/advance window/blocked dates and schedule settings. Feature activation remains server-controlled. **Implemented but not fully verified**; no live schedule save tested. |
| 17 | Individual table inventory: identifier, type, seats, booking duration, minimum guests/spend, section, availability. | Same schedule endpoint; controller supports up to 200 configured tables and validates inventory/booking constraints. | Mobile edits individual table inventory and converts minimum spend to backend paise units. **Implemented but not fully verified**; no live inventory/availability exercise. |
| 18 | Table booking list/details and booking lifecycle actions/notes. | `/table-bookings/vendor/bookings` and `PATCH .../:bookingId/status`; approved vendor, booking ownership and allowed status transitions. | Mobile lists booking/customer details and supports server-backed status actions with busy-state protection. **Implemented but not fully verified**; no live lifecycle exercise. |
| 19 | Hotel room inventory: create room, room images, room number/type/capacity, nightly price, advance/payment options, check-in/out, availability. The Web screen exposes only some editing controls even though update exists. | `/room-reservations/vendor/rooms`; approved vendor; gallery upload limits/types; controller validates room values and ownership. | Mobile supports core create/edit fields, availability/payment options, and room image upload/replacement. No seasonal-pricing workflow is exposed in the audited Web UI. **Implemented but not fully verified**; device upload is untested. |
| 20 | Hotel room reservations: view and update reservation status/notes. | `/room-reservations/vendor/reservations` and `PATCH .../status`; approved vendor, ownership and transition/payment rules. | Mobile reservation list includes customer/payment/request details and server-backed status actions. Mutation controls are disabled while a request is active. **Implemented but not fully verified**; no live reservation exercise. |
| 21 | Room reservation settlement history. | `GET /room-reservations/vendor/settlements`; approved vendor. | Mobile exposes room-advance settlement history. **Implemented but not fully verified**; no live financial account comparison. |
| 22 | Birthday/event package configuration: package details, availability, supported facilities/add-ons, blocked dates and quote settings. Feature activation is FoodMitra-controlled. | `/event-bookings/vendor/config`; approved vendor; server validates configuration. | Mobile supports package CRUD, dates, days, facilities, price/guest limits and quote validity; quote validity is checked against the server's 1–72 hour limit. **Implemented but not fully verified**; no live config save. |
| 23 | Event booking requests: review, quote, reject, mark complete, and view booking/customer details. | `/event-bookings/vendor/bookings` and `PATCH .../:bookingId`; approved vendor, vendor ownership and booking/payment lifecycle validation. | Mobile event booking actions and booking/payment details are implemented with server-side validation retained. **Implemented but not fully verified**; no live request workflow. |
| 24 | Earnings dashboard: gross/net, daily/overall metrics, average order value, commission/refunds/fees, settlement KPIs, chart/trends, refresh. | `/vendors/dashboard`, `/vendors/panel/settlements`; finance values are computed by backend. | Mobile shows backend-derived settlement metrics, recent order settlements and available trends without reimplementing financial calculations. **Implemented but not fully verified**; no live financial comparison. |
| 25 | Order/event settlement ledger, settlement history/status, and payout bank account edit. Gateway/route fee treatment is described in the Web UI; no vendor settlement approval action is exposed. | `/vendors/panel/settlements`, `/vendors/panel/settlements/events`, `PATCH /vendors/bank`; vendor-scoped results and server-calculated financial values. | Mobile shows order/event advance settlement history and editable bank details. Backend rupee/paise values are rendered in their respective units; no vendor approval control is invented. **Implemented but not fully verified**; no live financial workflow validation. |
| 26 | Feature plans/subscriptions and payment checkout. | `/feature-subscriptions/vendor/:id/payment/order` and `/payment/verify`; server checks ownership, payable state, order amount/currency, signature/provider payment state, duplicate state, and activates only after verification. | Native Razorpay uses backend-created orders and backend verification before activation; client callback is not authoritative. **Implemented but not fully verified**; no sandbox checkout was performed. |
| 27 | Notifications list/history, search/filter, status/audience/sender/type badges, detail modal, refresh. | `GET /vendors/notifications`; vendor-scoped history. | Mobile supports notification history search, audience/sender/type filters, detail display and refresh. **Implemented but not fully verified**; no live notification dataset comparison. |
| 28 | Send notification to supported audience (customers/riders), with optional percentage/flat discount and coupon code; Web also has history controls. No selected-customer targeting is offered by the Web send form. | `POST /vendors/notifications`; approved vendor; controller validates audience, discount type/value, percentage range, and coupon formatting. | Mobile supports supported audiences, percentage/fixed discounts, coupon codes, and notification history. **Implemented but not fully verified**; no live send test. |
| 29 | Customers list and customer order/spend summaries. | `GET /vendors/panel/customers` (vendor-scoped). | Mobile customer list and summary data exist. **Implemented but not fully verified**; search/call/pagination parity has not been exercised. |
| 30 | Ratings/reviews page; aggregate rating is real, but displayed rating-category percentages are hardcoded. No vendor review-response API/workflow was found. | No vendor review reply endpoint identified. | Mobile shows actual aggregate rating/count and does not copy fake percentages. **Not applicable** for review replies because no vendor API exists; read-only aggregate is present. |
| 31 | Sound, auto-confirm, and kitchen fullscreen preferences. All are localStorage toggles; operational code does not consume them. | No backend preference API; auto-confirm has no safe server workflow in this UI. | No equivalent operational controls. **Not applicable** for these non-operational Web toggles; mobile does not imply auto-accept is active. |
| 32 | Password change and logout current browser session. | `PATCH /vendors/change/password`, `POST /vendors/logout`; current session authenticated; password change invalidates other sessions according to auth version/session rules. | Mobile supports password change, current-session logout, and explicit revoke-all sessions. **Implemented but not fully verified**; separate Web/mobile logout and password-change behavior remain untested end-to-end. |
| 33 | Support FAQ/contact links and ticket submission. Ticket currently succeeds via local timer only; phone/WhatsApp use placeholder numbers; no vendor ticket API was found. | No functioning vendor support submission API. | No support submission is presented as functional. **Not applicable** for demo-only ticket/contact actions; no fake support workflow is shown. |
| 34 | Service Areas sidebar entry is explicitly marked planned. | No usable vendor service-area editing endpoint identified. | No mobile control. **Not applicable** until a real vendor API/workflow exists. |
| 35 | COD reconciliation, Reports, and Offers sidebar entries are explicitly marked planned and route to placeholder paths. | No usable vendor workflow/API identified for these sidebar entries. | No mobile controls. **Not applicable** until implemented in the Web Panel/backend. |

### Audit conclusions and security notes

- The sidebar's planned Service Areas, COD reconciliation, Reports, and Offers
  are not implemented features. `LiveOrdersTable.jsx` is not a routed page.
- Web support-ticket submission, support phone/WhatsApp values, and the forgot
  password screen are demos/miswired UI, not working operations.
- The legacy `/:vendorId/categories` controller accepted the vendor ID from
  the URL without binding it to the authenticated vendor. The category
  list/create/update/delete handlers now enforce path-vendor ownership; category
  item counts are also scoped to that vendor. This closes the tenant-boundary
  risk without changing the Web Panel's own-vendor routes.
- Web sound/auto-confirm/kitchen toggles only persist local preferences; they
  do not implement those operational behaviors. Review percentage breakdowns
  are hardcoded and must not be copied as analytics.
- Registration KYC files must not be served from the public `/uploads` tree.
  New certificate, owner-ID, and PAN files are stored under the private
  registration-document directory. The old public document URL prefix now
  returns 404; the Admin Approvals route serves both new private files and
  legacy files only after admin authentication. Business-front photos remain
  ordinary public profile imagery. Existing legacy files were not deleted.
- **Session-conflict root cause (code evidence):** the prior backend issued
  stateless vendor JWTs without per-device session records, and `protectVendor`
  preferred the `vendorToken` cookie over an `Authorization: Bearer` token.
  That allowed a stale cookie to shadow a fresh bearer token, while logout
  only cleared the cookie and could not selectively revoke a mobile session.
  The inspected legacy login code did not show a single vendor token field or
  invalidate sessions on ordinary login, so it does not prove that login
  itself invalidated another device; a live reproduction is still required.
- **Current architecture:** each login creates a JWT with a unique `jti` and
  an associated `VendorAuthSession` row carrying client type, user agent and
  expiry. Middleware now prioritizes the bearer token, checks the session row,
  expiry, auth version, and vendor account state. Normal login leaves other
  sessions active; logout revokes the presented `jti`; revoke-all/password
  change invalidates other sessions. Web and mobile use separate token
  storage; Web may also use its HTTP-only cookie.
- Backend session tests cover token independence, selective logout, revocation
  and expiry. This is not evidence that the actual Android/iOS app and Web
  Panel have passed simultaneous live use.
- Subscription payment verification is server-authoritative. The native
  payment callback alone does not activate a subscription; no sandbox or
  production payment was executed in this audit.

## Mobile navigation and screen inventory

Current bottom navigation has five tabs: **Home, Orders, Menu, Bookings, More**;
Earnings is available from More. Dedicated stack screens include login,
registration, email verification, approval status, password recovery, order
details, menu editing/categories/import review, profile/gallery, customers,
notifications, subscriptions, popular items, bakery products, rooms, event
bookings, room/table schedules, and earnings.

The app uses React Native CLI, Axios API wrappers, Keychain token storage,
React Navigation, Socket.IO and optional Firebase Messaging. Firebase native
configuration is operator-supplied; the app avoids accessing the default
Firebase app when native config is absent.

## UI and operational status

Order cards resolve actual item image URLs from backend order/menu snapshots,
show item quantities/names and a `+N more` summary; order details show item
images, prices, quantities and available customizations with a no-image
fallback. Presentation utility Jest tests pass, but multiple real menu images
have not been validated against a live incoming order.

The app has a branded animated session-restoration screen, five-tab
navigation, and expanded functional forms/workflows. A logo asset is not
present in the app, so the splash uses FoodMitra typography and an icon rather
than a fabricated logo. TypeScript, unit tests, lint, and simulator builds do
not verify overall design-system consistency, responsive tablet behavior,
safe areas, accessibility, keyboard behavior, or screen-by-screen visual
polish at the Phase 9.3 baseline. See the Phase 9.4 simulator QA record below.

## Independent sessions and payment evidence

Mobile stores its bearer token in Keychain; Web uses browser storage/cookies.
The session registry and middleware support concurrent client sessions and
selective logout. Existing automated backend tests do not prove the requested
live Android/iOS + Web scenarios. The following remain **not device/end-to-end
verified**:

1. Android login followed by Web login with both usable simultaneously.
2. Cross-platform menu updates and order visibility.
3. Web logout leaves mobile active; mobile logout leaves Web active.
4. App restart and browser refresh restore their own valid sessions.
5. Expired and explicitly revoked sessions are rejected on both clients.

The native Razorpay integration uses a server-created order and server-side
signature/provider verification before activation. Only sandbox testing is
appropriate for validation; no payment test was run as part of this audit.

## Dependency and security review

`npm audit --json` in `vendorApp/` reported **34 findings: 9 high and 25
moderate**, with no dependency changes applied:

| Severity / component | Findings and installed path | Assessment / action |
|---|---|---|
| High / Firebase runtime tree | Direct `@react-native-firebase/app@23.8.8` and `@react-native-firebase/messaging@23.8.8` pull `firebase@12.10.0`, `@firebase/firestore@4.12.0`, `@firebase/firestore-compat@0.4.6`, and `@grpc/grpc-js@1.9.16`. | The audit proposes `@react-native-firebase/app@20.1.0`, a major downgrade from the installed 23.8.8 line. No downgrade or forced override was applied. Firestore is not used by the app's messaging service, but dependency reachability in the release bundle still needs native bundle verification. |
| High / Socket.IO | Direct `socket.io-client@4.8.4` pulls `engine.io-client@6.6.8`; audit flags the Engine.IO path and nested `ws` advisory. | Suggested `socket.io-client@4.2.0` is a major downgrade from the 4.8 line; not applied. The `ws` implementation is in the Node transport path; actual mobile runtime exposure has not been demonstrated. |
| Moderate / test tooling | `jest@29.7.0`, `@jest/core`, `@jest/expect`, `@jest/globals`, `@jest/reporters`, `@jest/transform`, `babel-jest`, `babel-plugin-istanbul`, `create-jest`, `jest-circus`, `jest-cli`, `jest-config`, `jest-resolve-dependencies`, `jest-runner`, `jest-runtime`, `jest-snapshot`, `glob`, and `test-exclude`. | Development/test-only dependency paths. Audit's proposed Jest 25.0.0 is a major downgrade; no blind change applied. |
| Moderate / lint/build tooling | `eslint@8.57.1`, `@react-native/eslint-config@0.88.1`, `@react-native/jest-preset@0.88.1`, `eslint-plugin-ft-flow`, `file-entry-cache`, `flat-cache`, and `rimraf`. | Development tooling; the audit does not provide a compatible fix for all findings. No overrides or forced updates applied. |

These are dependency-presence findings, not proof that each vulnerable code
path is reachable in the shipped app. They remain open risks and should be
re-triaged against current advisories and validated against native release
bundles before release. The app code calls Firebase Messaging only; it does
not intentionally use Firestore or Node `ws` APIs.

## Native configuration

The mobile app requires `API_BASE_URL` and `SOCKET_URL` in `vendorApp/.env`.
For Android, supply `google-services.json` and configure the Google Services
Gradle plugin to enable FCM. For iOS, add `GoogleService-Info.plist`, configure
APNs/push capabilities and install CocoaPods dependencies. Signing, device
permissions, and release provisioning are operator responsibilities.

## Phase 9.3 implementation and validation record (historical)

Phase 9.3 changes now cover registration/OTP/approval gating and persistence of
optional registration documents (with private KYC storage and authenticated
admin preview); vendor-category path ownership enforcement; dashboard and
earnings summaries; menu filters and business profile fields; gallery
moderation details; booking
details and mutation protection; notification filters; socket reconnect and
foreground refresh; FCM token refresh; foreground order navigation; and
explicit revoke-all-session control. Existing Smart Menu Import history/retry,
duplicate review, and table inventory editing were rechecked and the Phase 9.2
“partial” notes for those workflows were stale. Event quote expiry now matches
the server limit of 1–72 whole hours.

Validation executed for this pass:

- `vendorApp`: `npx tsc --noEmit` passed; Jest passed **7 suites / 17 tests**;
  ESLint exited successfully with **0 errors and 32 warnings** (mostly inline
  React Native styles and a nested navigation component warning).
- `server`: full `npm test` passed, including vendor session independence,
  selective logout/revoke-all/expiry, registration document path mapping,
  category route ownership, payment signature checks, bookings, menu import
  and settlement workflows.
- `web-panel`: production `npm run build` passed; Vite reported a JavaScript
  chunk above 500 kB.
- Android `./gradlew app:assembleDebug` passed.
- iOS simulator build using `VendorApp.xcworkspace` passed with signing
  disabled. Xcode warned that optional `firebase.json` is absent and that
  several run-script phases execute on every build.
- `git diff --check` passed after the final documentation, booking-control,
  and private KYC access changes.
- `npm audit --json` still reports **34 findings (9 high, 25 moderate, 0
  critical)**. No dependency changes were made: the suggested Firebase and
  Socket.IO fixes are major downgrades, and Jest/lint findings are development
  toolchain paths without a safe compatible fix in the current manifest.

These are source, unit/backend, and build results—not full feature acceptance
tests. No live vendor credentials or device were used. In particular, no
Android/iOS + Web simultaneous-session scenario, real incoming order/FCM
background tap, location/photo upload on device, Razorpay sandbox checkout,
or responsive/accessibility visual audit was performed. The 35-row checklist
therefore remains **30 implemented but not fully verified, 0 partial, 0
pending, and 5 not applicable**. The audited Web Panel does not expose the
legacy category icon-upload API as a vendor control, so that API is not counted
as a parity gap. The implementation status remains unverified against live
vendor accounts and devices.

## Phase 9.4 final QA report

This section supersedes the Phase 9.3 validation state above. The feature
inventory remains **30 implemented but not fully verified, 0 partial,
0 pending, and 5 not applicable**. No feature group is marked “Complete and
tested”: only a limited first-run screen was exercised in a simulator, not the
30 complete business workflows.

### Changes made while verifying

- Fixed an iOS first-launch crash. On the first clean simulator launch, Firebase
  Messaging crashed because it queried `UIApplicationDelegate.window` while
  the app kept its `UIWindow` only on `SceneDelegate`. `AppDelegate` now exposes
  the active scene window, and `SceneDelegate` assigns it during connection.
- Removed the duplicate explicit Ionicons Xcode resource entry. CocoaPods
  already copies the font; the duplicate caused Xcode's “Multiple commands
  produce Ionicons.ttf” build failure. `UIAppFonts` still registers the
  bundled font.
- Kept the root safe-area wrapper and Android Ionicons font integration.

### Automated checks and build evidence

- Vendor App: `npx tsc --noEmit` passed; Jest passed **7 suites / 17 tests**;
  ESLint passed with **0 errors and 32 existing warnings**.
- Backend: full `npm test` passed, including session/revocation/expiry,
  registration-document storage, vendor ownership, Razorpay signature and
  webhook-idempotency tests.
- Vendor Web: `npm run build` passed; Vite reported the existing large
  JavaScript chunk warning.
- Android: `./gradlew app:assembleDebug` passed. The APK contains
  `assets/fonts/Ionicons.ttf`.
- iOS: simulator `xcodebuild` passed after fixing the duplicate resource and
  launch crash. The built app contains `Ionicons.ttf`, registered in
  `UIAppFonts`.
- Final `git diff --check` passed after the documentation update.

### Simulator/manual observations

- Installed and launched the app on a newly created **iPhone 17e / iOS 26.3
  simulator**, with no vendor account. The login/registration entry screen
  rendered and its content stayed within the visible safe area. No authenticated
  screens, tab bar, live API calls, account data, or business actions were
  exercised.
- The first launch exposed the iOS Firebase window crash described above; the
  rebuild then launched successfully. The simulator showed a React Native
  debug warning banner. Firebase/APNs delivery was not tested; no
  `firebase.json` or native Firebase credentials were available in this local
  app configuration.
- Android was build-verified only. No Android emulator or physical Android/iOS
  device workflow was performed. No responsive tablet, keyboard, accessibility,
  or dark-mode audit was completed.
- The backend was not listening on `127.0.0.1:9000` during the direct KYC
  endpoint probes, so those HTTP probes could not run. Backend automated tests
  are the available evidence for private KYC storage and authorization—not a
  live unauthorized-access test.

### Not tested end-to-end

- Concurrent Web/mobile login, independent logout, cross-client updates,
  session restoration, token expiry, selective revocation, and global
  revocation. Backend tests do not establish simultaneous client behavior;
  no live vendor account was used.
- Incoming single/multi-item orders, actual image URLs, missing-image
  fallbacks, acceptance/rejection/preparation lifecycle, socket reconnect and
  duplicate delivery, foreground/background FCM, and notification-tap
  navigation.
- Registration/OTP, document upload, Admin Approvals retrieval, rejection and
  resubmission; private-file authorization has automated coverage only.
- Razorpay sandbox checkout success/failure, invalid signature, duplicate
  callback, webhook delivery, and subscription activation. Payment/signature
  and webhook tests passed, but no sandbox transaction was started.
- Manual interaction of the 30 applicable feature groups, runtime performance,
  upload/location permission behavior, Redis outage behavior in a running
  app, or physical-device testing.

### Dependency findings and residual release risks

The latest `npm audit --json` still reports **34 findings (9 high, 25
moderate, 0 critical)**. No dependency or lockfile override was applied:

- Firebase findings flow through `@react-native-firebase/app@23.8.8` and its
  `firebase@12.10.0` tree to Firestore/compat and `@grpc/grpc-js@1.9.16`.
  The suggested React Native Firebase `20.1.0` remediation is a major
  downgrade. The mobile code calls native Firebase Messaging and does not
  intentionally use Firestore; inclusion/reachability of the audited JS
  Firestore path in a release bundle is not verified.
- Socket.IO findings flow through `socket.io-client@4.8.4` ->
  `engine.io-client@6.6.8` -> `ws@8.21.3`. The reported Socket.IO remediation
  is a major downgrade. `ws@8.23.0` exists, but Engine.IO declares
  `ws: ~8.21.0`; overriding that range without compatibility validation was
  not considered a safe compatible fix. The Node `ws` transport's reachability
  in the React Native runtime has not been demonstrated.
- The 25 moderate findings are predominantly Jest 29, ESLint, React Native
  preset/config, and their transitive build/test tooling. The audit suggests
  Jest 25.0.0 for several paths, a major downgrade; some findings have no
  compatible fix reported. No blind downgrade/override was made.
- Release risks remain: dependency advisories, missing Firebase/APNs
  configuration, large Web build chunk, and absence of live session/order/
  payment/KYC/device evidence. This QA does not establish production
  readiness.

The full 35-group checklist above retains honest statuses: **30 implemented
but not fully verified, 5 not applicable, and none marked complete and tested**.

## Phase 9.5 mobile UI redesign and verification

### Audit findings

- The Vendor Web Panel uses a collapsible vendor sidebar, a persistent
  topbar/profile menu, routed workspaces, and shared `VendorUI` page headers,
  surfaces, stat cards, badges, and empty/loading states. Its 35 feature groups
  and server validation/permission mapping are listed in the checklist above.
- The React Native CLI app has 28 screens: 5 auth/registration, 1 dashboard,
  2 order, 3 menu/category, 2 Smart Menu Import, 4 booking/reservation,
  1 earnings, 2 profile/gallery, 6 More-section screens, and 2 common state
  screens. The five tabs are Home, Orders, Menu, Bookings, and More.
- The mobile implementation previously lacked shared visual tokens/components
  and used inconsistent page-level styling. Phase 9.5 introduced a shared
  component layer while preserving the existing root safe area.
- Existing upload-backed image fields are store logo, menu item, restaurant
  gallery, hotel room, and registration business-front photo. Bakery product
  CRUD has no image API; the design will not add a non-functional image action.
  Smart Menu Import retains its PDF/image document workflow and backend limits.

### Implemented

- Added shared FoodMitra color, spacing, and radius tokens; reusable surface,
  screen-header, button, input, and skeleton components; and common loading
  state styling. Updated the root status bar and kept the existing root
  safe-area provider.
- Refined the five-tab Home / Orders / Menu / Bookings / More navigation with
  labeled icon states and selected styling. Dedicated nested routes remain
  available for details and secondary workflows.
- Applied the shared visual system across authentication and registration,
  dashboard, order list/detail, menu/category, booking/reservation, earnings,
  profile/gallery, and More screens. Added consistent cards, forms, spacing,
  loading placeholders, and themed action states while retaining existing API
  calls, server validation, business rules, and financial units.
- Completed the Smart Menu Import list and item-review screens with styled
  upload actions, job status/error presentation, editable extracted item
  cards, category controls, duplicate warnings, bulk actions, manual incomplete
  drafts, per-item image/making-time editing, and a distinct commit action.
  Android content URIs are preserved, multipart boundaries are left to native
  networking, and the import detail route is registered. Default API startup
  supervises the separate OCR worker so accepted uploads do not remain queued.
- Restyled bakery product management using shared controls. The app still
  does not show product-image or birthday-add-on actions because the bakery
  product API does not expose them.
- Added a reusable safe-area-aware camera/gallery sheet for existing
  image-upload workflows. It uses the installed React Native Image Picker
  package; no dependency or API contract was added or changed. Selected images
  continue through their existing preview/save or upload flows.
- Kept subscription checkout behavior server-authoritative: native Razorpay
  still receives backend-generated order data, and activation follows the
  existing backend verification request. No payment was initiated.
- Fixed JSX nesting and TypeScript compatibility issues uncovered by the
  checks, including unsupported native image-picker option typing and current
  React Native status-bar/list-footer types.

### Verification evidence and limits

- **TypeScript:** `cd vendorApp && npx tsc --noEmit` passed.
- **Jest:** `cd vendorApp && npm test -- --runInBand` passed: 7 suites,
  17 tests. The Firebase test logs the expected warning that native Firebase
  is not configured in the Jest environment.
- **ESLint:** `cd vendorApp && npm run lint -- --no-cache` exited successfully
  with 10 non-blocking warnings (nested tab-icon component and inline styles);
  it reported no lint errors.
- **Android:** `cd vendorApp/android && ./gradlew app:assembleDebug` completed
  with `BUILD SUCCESSFUL`.
- **iOS:** `xcodebuild -workspace VendorApp.xcworkspace -scheme VendorApp
  -destination 'generic/platform=iOS Simulator' CODE_SIGNING_ALLOWED=NO build`
  completed with `BUILD SUCCEEDED`. This is a simulator-target compile, not a
  simulator launch or visual/device test. Xcode emitted non-fatal build-script,
  Firebase configuration, and metadata warnings.
- **Patch hygiene:** `git diff --check` passed after the final changes.
- **Not tested:** no running mobile simulator or physical device was used to
  inspect actual layouts, touch targets, keyboard behavior, safe-area rendering,
  image selection permissions, or transitions. No live vendor account/backend
  was used for API, session, order, booking, KYC, notification, or payment
  journeys. Android/iOS builds and Jest are not evidence of those manual or
  end-to-end workflows.
- No Web Panel production build or backend suite was run for this UI-only
  phase. No package manifest or lockfile change was made.

The 35-group checklist above remains **30 implemented but not fully verified,
5 not applicable, and none complete and tested**. The visual redesign does not
change the parity statuses or establish production readiness.
