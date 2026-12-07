# Customer App Screen Redesign Checklist

Inventory generated from `AppNavigator`, `MainTabs`, and `ProfileStackScreens`.
Duplicate route entries are retained so route wiring can be verified explicitly.
Routes marked as emulator-verified were opened and inspected on Pixel_9_Pro using
the existing customer session and live data. Visual passes covered Home (top and
scrolled), Search and live results, AllCategories, CategoryItems, ItemDetail,
VendorDetail, VendorMenuScreen, Profile, Favourites, Notifications, Cart,
OrderSummary (server quote only), bottom navigation, Coupons (empty state),
HelpSupport and AboutFoodMitra. A temporary cart item was removed; the cart was
returned to empty. No order or payment was submitted. On the latest Orders visit,
there were no active orders and four past orders, so TrackOrder could not be
opened. Emulator captures were inspected in-session and discarded because they
included account and order details. After the auth/socket fixes, relaunch restored
the authenticated session to Home and the authenticated socket connected. OTP,
payment completion and live tracking updates remain unverified. A voice-search
attempt returned Android speech-recognition error 11; its modal/flow remains
unverified.

| Route / surface | Component | Code reviewed | Emulator verified |
|---|---|---:|---:|
| Splash | `src/screens/SplashScreen.jsx` | [x] | [x] |
| PhoneLogin | `src/screens/PhoneLoginScreen.jsx` | [x] | [x] |
| OtpVerification | `src/screens/OtpVerificationScreen.jsx` | [x] | [ ] |
| LegalPolicies | `src/screens/LegalPoliciesScreen.jsx` | [x] | [ ] |
| AllCategories | `src/screens/Category/AllCategoriesScreen.jsx` | [x] | [x] |
| FastDeliveryList | `src/screens/FastDelivery/FastDeliveryListScreen.jsx` | [x] | [ ] |
| CustomerHome | `src/screens/CustomerHomeScreen.jsx` | [x] | [x] |
| MainTabs | `src/navigation/MainTabs.jsx` | [x] | [x] |
| FoodAssistant | `src/screens/FoodAssistantScreen.jsx` | [x] | [x] |
| TrackOrder | `src/screens/TrackOrderScreen.jsx` | [x] | [ ] |
| PaymentMethod | `src/screens/PaymentMethodScreen.jsx` | [x] | [ ] |
| PaymentSuccess | `src/screens/PaymentSuccessScreen.jsx` | [x] | [ ] |
| CategoryItems | `src/screens/Category/CategoryItemsScreen.jsx` | [x] | [x] |
| SeeAll | `src/screens/Category/SeeAllScreen.jsx` | [x] | [x] |
| ItemDetail | `src/screens/Category/ItemDetailScreen.jsx` | [x] | [x] |
| CustomerProfile | `src/screens/profile/CustomerProfile.jsx` | [x] | [ ] |
| Checkout | `src/screens/profile/CheckoutScreen.jsx` | [x] | [ ] |
| NearbyVendors | `src/screens/vendor/NearbyVendorsScreen.jsx` | [x] | [ ] |
| VendorDetail | `src/screens/vendor/VendorDetailScreen.jsx` | [x] | [x] |
| PopularFoods | `src/screens/PopularFoodsScreen.jsx` | [x] | [ ] |
| FastDelivery | `src/screens/FastDeliveryScreen.jsx` | [x] | [ ] |
| SelectAddress | `src/screens/SelectAddressScreen.jsx` | [x] | [ ] |
| OrderSummary | `src/screens/OrderSummaryScreen.jsx` | [x] | [x] |
| ExploreScreen | `src/screens/Category/ExploreScreen.jsx` | [x] | [ ] |
| VendorMenuScreen | `src/screens/vendor/VendorMenuScreen.jsx` | [x] | [x] |
| TiffinHousesListScreen | `src/screens/HouseTiffin/TiffinHousesListScreen.jsx` | [x] | [ ] |
| PopularFoodsNear | `src/screens/PopularFoods/PopularFoodsNearScreen.jsx` | [x] | [ ] |
| Home tab | `src/screens/CustomerHomeScreen.jsx` | [x] | [x] |
| Search tab | `src/screens/SearchScreen.jsx` | [x] | [x] |
| Orders tab | `src/screens/OrdersScreen.jsx` | [x] | [x] |
| Profile tab | `src/screens/profile/ProfileScreen.jsx` | [x] | [x] |
| Addresses | `src/screens/profile/AddressesScreen.jsx` | [x] | [x] |
| Payments | `src/screens/profile/PaymentsScreen.jsx` | [x] | [x] |
| Coupons | `src/screens/profile/CouponsScreen.jsx` | [x] | [x] |
| Favourites | `src/screens/profile/FavouritesScreen.jsx` | [x] | [x] |
| Notifications | `src/screens/Notifications/NotificationsScreen.jsx` | [x] | [x] |
| PrivacySecurity | `src/screens/profile/PrivacySecurityScreen.jsx` | [x] | [x] |
| HelpSupport | `src/screens/profile/HelpSupportScreen.jsx` | [x] | [x] |
| AboutFoodMitra | `src/screens/profile/AboutKhaoJiScreen.jsx` | [x] | [x] |
| PersonalInformation | `src/screens/profile/PersonalInformationScreen.jsx` | [x] | [x] |
| Settings | `src/screens/profile/SettingsScreen.jsx` | [x] | [x] |
| Cart | `src/screens/CartScreen.jsx` | [x] | [x] |
| Bottom navigation | `src/components/BottomTabBar.jsx` | [x] | [x] |
| Order details sheet | `src/screens/OrderDetailsModal.jsx` | [x] | [x] |
| Profile edit modal | `src/components/EditProfileModal.jsx` | [x] | [ ] |
| Voice search modal | `src/components/VoiceSearchModal.jsx` | [x] | [ ] |

## Current App Audit and Implementation Plan

The source audit covers the current 49 screen modules, the five bottom tabs,
the root/profile navigation stacks, and 23 reusable UI components. The
emulator-verification column above records historical QA from an earlier
session; it is not evidence that these screens were visually tested during the
current redesign task. The newly added `RoomReservationScreen` and recent
booking changes were reviewed from the current source, but have no recorded
device QA yet.

### Complete screen and workflow inventory

| Screen modules / surfaces | Current workflow and backend integration | Audit findings / redesign action |
|---|---|---|
| `SplashScreen`, `PhoneLoginScreen`, `OtpVerificationScreen` | Restores the customer token, checks `/customers/profile`, Firebase phone OTP, then `/customers/phone/login`; the authenticated session connects the customer socket. | OTP resend now requests a new Firebase challenge; India (+91) is shown as a fixed code, the ineffective “Remember me” control is removed, and login uses the local FoodMitra logo rather than a remote stock-food hero. Terms/Privacy/Content links now open an explicit policy-unavailable screen. OTP delivery/resend was not device-tested. |
| `CustomerProfile`, `PersonalInformationScreen`, `EditProfileModal` | Reads/updates `/customers/profile`, `/customers/profile/skip`, and `/customers/profile/image`; image types and size are checked in the client and again by the server. | Preserve server validation and upload behavior. Verify field edit, photo upload/delete, skip, and profile refresh states after UI changes. |
| `CustomerHomeScreen`, `HomeSkeleton`, `HomeCards`, `CustomerPromoCarousel`, `HomeOverlays`, `HomeSearchResults`, `TrendingFoodCarousel` | Uses customer profile/orders, `/customers/categories`, `/vendors/nearby`, `/customers/popular/foods/nearby`, `/house/tiffin/nearby`, `/customers/fast/delivery`, `/banners/customer`, `/customers/addresses`, and location services. | Customer-scoped cached addresses now render while the server address request is pending and remain available if that request fails; server data reconciles afterward. Coordinate-less addresses stay labeled and clear stale coordinates. Restored coordinates trigger nearby loading; refresh no longer prompts for GPS. GPS is reverse-geocoded before the user can review/save it in Addresses or explicitly use it for browsing. Missing banners and food images now use no fabricated photo (neutral placeholder or no carousel). |
| `SearchScreen`, `AllCategoriesScreen`, `ExploreScreen`, `CategoryItemsScreen`, `SeeAllScreen`, `PopularFoodsScreen`, `PopularFoodsNearScreen`, `FastDeliveryScreen`, `FastDeliveryListScreen`, `TiffinHousesListScreen` | Search/category/dish APIs include `/customers/search`, `/customers/categories`, `/customers/explore`, `/customers/explore/:id`, `/customers/dishes`, `/customers/popular/foods/nearby`, `/customers/fast/delivery`, `/customers/vendors`, `/vendors/nearby`, and `/house/tiffin/nearby`. Lists use real API results and pagination where the API supports it. | Preserve live data, filter state, pagination, and location requirements. Make empty/error/retry states consistent; no visual substitute data. `FastDeliveryScreen` and `PopularFoodsScreen` are wrapper routes. |
| `VendorDetailScreen`, `VendorMenuScreen`, `NearbyVendorsScreen`, `ItemDetailScreen`, `FoodCard`, `FoodVideoPlayer` | Loads public vendor/tiffin details and menu items; item selection, dietary filters, variants/add-ons, favourites, and cart use backend menu data plus shared app state. Vendor detail links to table, event, and room booking where supported. | Food cards and the trending carousel now show only backend images and neutral placeholders; category-matched stock videos/photos were removed. Add-on IDs, quantities, custom messages, and server-side price calculation were not changed. |
| `CartScreen`, `FloatingCartBar`, `SelectAddressScreen`, `AddressesScreen`, `OrderSummaryScreen` | Cart is local app state. Addresses use authenticated `GET/POST/PATCH/DELETE /customers/addresses` and `/customers/addresses/:id/default`. The order summary calls `/orders/quote`; the server quote is authoritative. `buildOrderPayload` requires contact details and valid map coordinates. | Coordinate-less addresses remain visible and selecting one clears stale coordinates with an explicit serviceability/checkout warning; the address form still permits saving without coordinates and supports GPS-derived editable fields. Home GPS no longer silently changes the saved checkout address. Manual checkout behavior for coordinate-less addresses remains unverified. |
| `CheckoutScreen` | Legacy checkout surface; selecting an address routes back to it. Its payment navigation passes `address`, unlike the current payment flow’s `deliveryAddress` contract. The primary cart path uses `SelectAddress` → `OrderSummary` → `PaymentMethod`. | Keep the supported primary order path intact. Audit/remove or repair the legacy route only if it remains reachable; do not introduce a second pricing/order implementation. |
| `PaymentMethodScreen`, `PaymentSuccessScreen`, `PaymentsScreen` | Current checkout supports COD and Razorpay. `/orders` receives an idempotency key; backend creates payment orders and verifies callback signatures. Payment status is re-read from `/orders/:id`. | Checkout backend authority and idempotency are unchanged. `PaymentsScreen` now identifies stored UPI/masked-card data as local-only, no longer collects CVV, and states those shortcuts are not tokenized or used at checkout. End-to-end checkout was not tested. |
| `OrdersScreen`, `OrderDetailsModal`, `TrackOrderScreen` | Paginated current/past orders via `/orders/customer`; details via `/orders/:id`; reorder/cancel via existing order endpoints; live status uses customer socket events. | Order image resolution now uses backend image fields only and displays a neutral placeholder when absent/failed. Socket lifecycle, retries, pagination, cancellation, and live tracking remain unverified in this task. |
| `TableBookingScreen`, `MyTableBookingsScreen` | Availability from `/table-bookings/vendors/:id/options`; authenticated create/list/cancel via `/table-bookings`, `/table-bookings/mine`, and `/table-bookings/:id/cancel`. Inventory-aware tables validate table capacity and type before submission. | Functionality and server validation exist. Review small-screen/tablet layout and loading/empty/error states; historical checklist omitted these screens, so no prior device QA is recorded. |
| `EventBookingScreen`, `MyEventBookingsScreen` | Reads venue packages, creates booking requests, approves a server quotation, creates a payment order, and submits Razorpay callback fields for backend verification. | Preserve quote ownership, expiry, server amount, and signature verification. Manual/sandbox payment evidence is not available; do not infer payment success from the client callback. |
| `RoomReservationScreen` | Checks room/date availability, creates reservation requests with an idempotency key, offers venue/advance payment, verifies payment through the server, lists reservations, and cancels. | Newly added screen; source reviewed, device QA not recorded. Verify date boundaries, request retry/idempotency behavior, payment cancellation, and reservation states without changing server decisions. |
| `FoodAssistantScreen` | Calls the configured `/customers/food-assistant` service; disabled or unconfigured responses are shown as unavailable rather than replaced with fake recommendations. | Preserve the explicit not-configured state and only show backend recommendations. |
| `Notifications/NotificationsScreen`, `profile/NotificationsScreen` | Notification feed is paginated from `/notifications`, read state uses `/notifications/:id/read` and `/notifications/read-all`, and live items arrive over `notification:new`. Separate preference toggles are stored only in AsyncStorage. | Inbox integration is real; SMS/email/order/offer preference switches are not connected to server or push delivery. Preference controls remain a known gap and were not changed in this implementation. |
| `ProfileScreen`, `AddressesScreen`, `PaymentsScreen`, `CouponsScreen`, `FavouritesScreen`, `MyTableBookingsScreen` | Profile reads customer data; favourites and saved-payment display state are device-local; Coupons currently shows a genuine empty state; table bookings use the backend. | Keep device-local features explicitly local. `MyEventBookingsScreen` is not currently listed in the profile menu (it is reachable from event booking); add a clear route to it if included in the redesign. |
| `PrivacySecurityScreen`, `HelpSupportScreen`, `AboutKhaoJiScreen`, `SettingsScreen`, `BasicListScreen` | Profile edit is available; data export/account deletion, verified support phone/live chat, and authoritative policy pages are not implemented. Theme and floating-cart preferences are functional. | Settings’ unused auto-play and precise-location toggles were removed; saved-address management and OS location settings are working navigation/actions. Data export/deletion, verified contact channels, authoritative policy content, and notification delivery preferences remain unavailable or unsupported. |

### Shared components reviewed

`AppText`, `AppTextInput`, `AppLogo`, `ScreenHeader`, `SectionHeader`,
`BottomTabBar`, `SettingRow`, `EmptyState`, `ImageWithFallback`,
`QuantityStepper`, `RatingBadge`, `DietaryBadge`, `VegFilterToggle`,
`VoiceSearchModal`, `EditProfileModal`, `FoodCard`, `FoodVideoPlayer`, and the
Home components listed above form the shared visual layer. The app already has
light/dark theme tokens, spacing, radii, typography, and safe-area handling.
The redesign should extend these existing patterns instead of replacing them
with a second design system.

### Content, security, and platform audit

- Repository searches found no approved Terms of Service, Privacy Policy,
  Content Policy, or Refund Policy document. Do not invent legal promises or
  present draft text as approved policy. Login currently displays non-working
  policy labels; the redesign must make the missing official content explicit
  and leave a release/legal-review action for the product owner.
- The main order flow sends customer address and item data to server quote and
  placement APIs; the server controls final price, serviceability, and payment
  verification. Mobile Razorpay callbacks are not authoritative proof.
- Customer address storage is keyed by authenticated customer ID, but cached
  address restoration occurs too late and is not attempted on address-request
  failure. Keep the existing account scoping and do not read another
  customer’s cached location during account switching.
- The current source uses Expo CLI, Expo Babel/Metro configuration, Expo
  modules autolinking, and Expo entry resolution in the native projects. This
  is an existing project configuration; the audit does not migrate or rewrite
  native build setup.
- Current worktree already contains user changes to room/table booking,
  add-ons/cart identity, navigation, customer API, and Android Gradle. These
  changes are part of the baseline and must be preserved.

### Implementation and verification status

1. **Implemented:** authenticated address cache is applied as soon as the
   profile supplies the customer ID, then reconciled with server addresses.
   The loading state is exposed, and customer-key scoping remains intact.
2. **Implemented; device flow unverified:** coordinate-less addresses remain
   labeled and clear saved map coordinates. Refresh no longer requests GPS.
   Current GPS is reverse-geocoded, then the user can review/save it in the
   existing address form or explicitly use it only for nearby browsing.
   Checkout remains server-validated and was not manually exercised here.
3. **Implemented and unit-tested:** food cards, trending items, order details,
   and promotional banners no longer substitute stock food photos/videos.
   Backend images are used when present; missing/failed images use a neutral
   placeholder or omit the carousel. This is not a visual-device test.
4. **Partially implemented:** OTP resend now issues another Firebase
   challenge; the unsupported country picker and Remember me control are
   removed. Unused auto-play/location settings switches were replaced with
   working navigation to address management and OS permission settings.
   Notification preferences remain unconnected; local payment shortcuts now
   clearly disclose their scope and do not request CVV, but still are not
   connected to checkout.
5. **Implemented:** sign-in policy labels open a transparent policy screen.
   No Terms, Privacy, Content, or Refund text was authored because approved
   documents are absent from this repository.
6. **Pending:** no whole-app visual pass or additional broad redesign was
   performed. The prior emulator results documented above are historical and
   must not be interpreted as current validation.
7. **Automated evidence:** focused Jest passed 12 tests across address,
   image-resolution, and promotion behavior. The full Jest run passed 62 tests
   in 19 suites; `App.test.tsx` fails during setup because the
   `react-native-sound` mock lacks `setCategory`. Android `assembleDebug` and
   Metro Android bundle generation succeeded. TypeScript check remains blocked
   by existing errors in `App.tsx` and `__tests__/App.test.tsx`. Targeted
   ESLint on changed files (excluding `TrackOrderScreen.jsx`) reports no errors
   and nine inline-style warnings; `TrackOrderScreen.jsx` has a pre-existing
   undefined `getCoordinateFromSources` lint error. `git diff --check` passed.
   The iOS simulator build fails in CocoaPods: first due to stale deployment
   targets, then (with a command-line iOS 15 target) because the installed
   AsyncStorage pod references a missing `PrivacyInfo.xcprivacy`. No current
   device or simulator UI test was performed; OTP delivery and payment were
   not tested.

## Phase 10.1 — Home Active-Order Tracking

- **Implemented:** replaced the isolated bordered/shadowed order card with a
  frameless section integrated between the Home categories and food listings.
  Multiple current orders are presented as horizontally paged, compact
  summaries; the section is omitted when there are no trackable orders.
- **Implemented:** each summary uses the real order number, vendor name,
  item names and quantities, and up to three backend item images. For
  multi-vendor parent orders, the existing `GET /orders/:id` detail endpoint
  supplies sub-order items/images; its sub-orders are also passed through to
  the existing TrackOrder route. Failed/missing images use the neutral food
  icon fallback and missing item/vendor data is identified as unavailable.
- **Implemented:** status labels and four-segment progress are mapped to
  backend states (`placed`, `confirmed`, `preparing`, `ready_for_pickup`,
  `rider_assigned`, `picked_up`, `on_the_way`, and `delivered`). Cancelled
  and rejected orders are excluded from active summaries; partial cancellation
  stays trackable without implying a progress stage. Unknown statuses are
  shown as unavailable rather than defaulted to “placed.”
- **Implemented:** ETA is shown only when `estimatedDeliveryAt` is present
  and parses to a valid date. No delivery time is estimated locally. The
  current-orders API, focus refresh, and TrackOrder navigation remain in use;
  no backend state machine or business logic was changed.
- **Automated verification:** 17 Jest tests passed across the focused
  `activeOrderUtils` and Home promo suites; targeted ESLint passed with no
  errors or warnings; Android `assembleDebug` succeeded; `git diff --check`
  passed.
- **Known validation limits:** `npx tsc --noEmit` remains blocked by existing
  errors in `App.tsx` and `__tests__/App.test.tsx`; no physical-device or
  simulator visual test was performed. Therefore the behavior is implemented
  and unit-tested, but not visually verified on-device.

## Phase 10.2 — Order Images and Tracking Map

- **Image root cause:** new order item snapshots already store their menu
  image, but older snapshots can be empty. The order detail response does not
  populate the item reference, so the mobile client had no image to render.
  Relative image paths were also resolved against the Socket.IO host rather
  than the API/static-file host.
- **Image fix:** kept saved order image snapshots authoritative and added a
  backward-compatible fallback lookup for only missing images, scoped by
  sub-order `vendorType` to the corresponding `MenuItem` or `Tiffin` record.
  Customer order-list and detail responses both use the fallback, including
  parent orders with multiple vendor sub-orders. The app normalizes relative
  paths against the API origin, preserves HTTP(S) URLs, rejects unsupported
  URI schemes, and provides image loading/error placeholders. Track Order now
  also displays saved variant and add-on details when present.
- **Map root cause:** `TrackOrderScreen` already rendered `react-native-maps`,
  but its `rider:location` listener called an undefined coordinate parser.
  The backend emits `orderId`, `latitude`, and `longitude`; the listener could
  throw before the marker update. The screen also drew straight lines between
  points without a route-service response, which could be mistaken for real
  routes.
- **Map fix:** parses GeoJSON `[longitude, latitude]` backend coordinates and
  the exact rider socket payload; renders only valid vendor, delivery-address,
  and available rider locations; fits the camera when location identities
  change without recentering on every rider movement; rejoins tracking rooms
  after socket reconnect/app resume; falls back to existing order polling; and
  expires the `LIVE` indicator when no fresh location event arrives. Removed
  unsupported straight-line polylines. No route service is configured, so no
  route is drawn.
- **Socket authorization:** `join-order` now validates that the authenticated
  customer, vendor/tiffin-house, rider, or admin is authorized for the
  requested order/parent-order room. Unauthorized or missing orders are denied.
  Existing REST order-ownership checks and order lifecycle rules are unchanged.
- **Native configuration:** Android Maps now reads `GOOGLE_MAPS_API_KEY` from
  the app `.env` through a manifest placeholder; no key is embedded in the
  manifest. Configure a restricted Android Maps SDK key (application id and
  signing certificate) to receive Google map tiles. iOS continues to use the
  native map provider. The key/tiles and actual map rendering were not
  validated on a device.
- **Automated verification:** focused image/tracking Jest suites passed
  (20 tests); the full customer suite passed 86 tests across 22 suites when
  excluding the existing `App.test.tsx` setup failure. The unfiltered run
  passes 22 suites and fails `App.test.tsx` before tests run because the
  existing `react-native-sound` mock has no `setCategory`. The full backend
  `npm test` suite passed, including the new image mapping and order-room
  authorization tests. Targeted ESLint, Android `assembleDebug`, Metro iOS
  bundle generation, and `git diff --check` passed.
- **Validation limits:** `npx tsc --noEmit` remains blocked by existing
  implicit-`any` errors in `App.test.tsx` and theme typing errors in `App.tsx`.
  The iOS Simulator build was attempted; after overriding obsolete pod
  deployment targets, it failed because the installed AsyncStorage pod
  references a missing `PrivacyInfo.xcprivacy`. No browser, physical-device,
  simulator UI, backend-connected rider-location, foreground/background
  notification, or route-service test was performed. The corrected socket
  parsing and authorization paths are covered by automated unit tests only;
  real rider location availability and map tile rendering remain unverified.

## Phase 10.5 — Profile, Settings, Success Audio and Rider Assignment

- **Profile and settings:** redesigned the active bottom-tab Profile screen into
  premium Account, Activity, Preferences, and Help sections while preserving
  existing destinations. Added actual name, phone, email, initials/avatar
  fallback, app version, and working root-stack navigation. The Profile
  Settings icon now explicitly resolves the parent root stack before opening
  `Settings`, preserving Android/iOS back navigation.
- **Success audio:** the existing bundled file
  `customerApp/src/assets/ring/ordersConfims.mp3` is the in-app success sound.
  It is loaded through `react-native-sound` only after a backend-confirmed COD
  outcome or server-verified online-payment outcome. Pending, failed, and
  callback-only outcomes do not play it. Playback is deduplicated by order ID,
  released after completion, and missing/broken playback dependencies do not
  block checkout.
- **Rider data:** order detail responses already expose the assigned rider
  profile fields and the assignment relationship is maintained for parent
  sub-orders. Track Order now shows rider name, profile image, assignment
  status, validated phone, and a dialer action. No rider is shown before a real
  assignment; parent/sub-order rider cards remain isolated to their sub-order.
- **Assignment event:** the backend now emits a customer-safe `rider:assigned`
  event containing only rider ID, name, phone, and profile image plus order
  identity and reassignment state. The event is sent only to the order and
  authenticated customer rooms. The global banner is deduplicated by event ID,
  reconciles assignments on socket reconnect/app foreground, and opens the
  correct Track Order route.
- **Automated verification:** focused rider-detail and success-sound Jest tests
  passed, full backend tests passed including the customer-safe rider assignment
  payload test, and targeted ESLint reports no errors. Android and iOS build
  status must be rerun after these final source changes.
- **Android runtime crash fix:** a real Android Hermes stack trace showed an
  unsafe `new Sound(...)` call when the native sound module/export was
  unavailable. The hook now validates the resolved module constructor and
  guards static category setup and native constructor exceptions. Sound failure
  is now non-fatal and cannot render-crash or block payment success navigation.
  The sound Jest suite and previously failing App Jest setup now pass, and
  Android `assembleDebug` succeeds. Native playback itself still requires
  physical-device verification.

## Phase 10.6 — Premium Vendor Menu Category Navigation

- **Implemented:** upgraded [VendorMenuScreen.jsx](/Users/ratnakarsinghparihar/Desktop/Food-Delivery-Platform-/customerApp/src/screens/vendor/VendorMenuScreen.jsx)
  with a fixed, safe-area-aware `Menu` floating button and a right-side
  category drawer. The existing vendor menu API, category-specific item
  pagination, search, veg filter, cart, item details, and refresh behavior are
  reused; no duplicate menu API or category state source was introduced.
- **Category behavior:** the drawer uses the selected vendor's actual backend
  categories and reliable `itemCount` values, preserving backend ordering.
  Empty categories and categories with no ID/name are hidden. Vendor changes
  clear stale category and item state.
- **Interactions:** drawer open/close uses slide and fade animations; tapping
  outside, close, or Android hardware back closes it; category selection closes
  the drawer and resets the existing dish list to the selected category.
  The floating control has entrance and press-scale animations and respects
  safe-area bottom spacing.
- **Manual scrolling:** the menu is category-specific rather than grouped into
  a single all-category scroll. Manual scrolling therefore remains inside the
  selected category, and the active category stays synchronized with that
  category instead of rapidly changing or flickering between sections.
- **Automated verification:** category normalization tests pass, the existing
  App Jest setup passes, targeted ESLint has no errors, Android
  `assembleDebug` succeeds, and `git diff --check` passes.
- **Remaining limitations:** full overlay, drawer, hardware-back, small-phone,
  and large-phone visual behavior was not tested on a physical device or
  simulator. Real category item counts depend on the existing backend response.

## Phase 10.7 — Main Vendor Details Category Navigation

- **Placement corrected:** implemented the category replacement on
  [VendorDetailScreen.jsx](/Users/ratnakarsinghparihar/Desktop/Food-Delivery-Platform-/customerApp/src/screens/vendor/VendorDetailScreen.jsx),
  immediately in place of the former horizontal category-pills UI below the
  restaurant details. The separate Full Menu screen is restored to its existing
  independent category navigation and does not contain the added drawer.
- **Fixed control:** a safe-area-aware `Categories` pill remains fixed above
  the existing bottom menu bar while the details page is scrolled. It uses
  FoodMitra orange, a grid icon, category count, premium elevation, entrance
  press feedback, and does not replace the Explore Full Menu action.
- **Drawer:** a 75–82% right-side drawer provides the actual vendor categories,
  item counts, icons, and selected state. It supports slide/fade animation,
  close button, outside-overlay tap, Android hardware back, and repeated open/
  close. Vendor refresh and switching clear stale selection/data.
- **Scrolling:** category selection updates the selected category and closes
  the drawer, then scrolls the existing main details scroll view to the
  category-navigation anchor. The main details API currently exposes category
  summaries/counts but does not render grouped menu sections below the details
  card, so it cannot create fake grouped menu sections. The existing Explore
  Full Menu flow remains responsible for category-specific item browsing.
- **Validation:** category utilities and App Jest setup pass; targeted lint,
  Android build, Metro bundle, and final diff checks are being recorded against
  the corrected implementation.
- **Not manually verified:** real COD/online playback, Razorpay verification,
  device dialer behavior, Profile navigation on a device, and assignment banner
  animation have not been tested on physical Android/iOS hardware.

## Phase 10.8 — Location-Aware Vendor and Tiffin Discovery

- **Vendor serviceability:** nearby vendor discovery now applies vendor/global
  service-area rules before pagination, so unserviceable candidates cannot
  consume a page and hide later serviceable vendors. Service areas are loaded
  once for the candidate set, and selected-address postal code/locality are
  included in Home, nearby-vendor, and fast-delivery requests.
- **Search and popular foods:** location-aware Search now applies the same
  vendor serviceability rules to restaurant and dish results before applying
  result limits. Nearby popular foods exclude unserviceable vendors before
  limiting results. Home Search, standalone Search, and nearby-popular-food
  screens send selected-address postal/locality fields only when their
  coordinates match the active browse location.
- **Tiffin discovery:** Home and the Tiffin list reuse the selected delivery
  coordinates, and the list refreshes when those coordinates change. Home
  shows loading/error/retry feedback for nearby kitchens. Tiffin cards display
  the actual lowest price among available meals when the API provides it.
- **Tiffin record diagnosis (read-only development-designated database):**
  three houses are approved and active, have valid coordinates, and are all
  offline. One has a verified location and two are still `submitted`; an active
  global service area covers all three coordinates. Five available,
  positive-price meal records refer to two house IDs: two belong to an existing
  house with a minimum price of ₹123, while three belong to an orphaned house
  record and cannot be returned. The existing house with meals has an
  unverified/submitted location; the verified house has no eligible meals.
  Therefore **zero houses pass discovery**: all are offline, and the otherwise
  meal-bearing house also fails location verification. No records were changed.
- **Tiffin API and price diagnosis:** the local and hosted API both returned a
  successful empty response at a generic test point with no service-area
  coverage. That was not the emulator's Home or Work coordinate and is not
  evidence about either saved address. The endpoint counts only available
  positive-price meals joined to an existing house. Its response is not Redis
  cached. Prices have no currency field in the model/API; the Customer App
  formats them as INR. Confirm the INR-only assumption if multi-currency is
  intended.
- **Privacy-safe diagnostics:** Tiffin discovery now emits aggregate request
  outcome logs; optional detailed rejection-stage counts are enabled in
  non-production or with `TIFFIN_DISCOVERY_DIAGNOSTICS=true`. No customer
  coordinates, addresses, query text, house names, or IDs are logged. The
  updated controller was tested, but the already-running API was not restarted
  and production logs were not observed.
- **Radius reconciliation:** the Tiffin client and backend default to 10 km;
  both accept `TIFFIN_DISCOVERY_MAX_RADIUS_KM`, capped at 10 km, with the
  backend enforcing the authoritative serviceability limit. The separate
  food-search API's 50 km maximum is a different endpoint policy, not a Tiffin
  radius. No authoritative product document or per-house radius was found, so
  10 km is the configurable technical default, not a confirmed business
  decision. Product approval is required before changing the intended radius
  policy.
  Nearby-vendor API defaults to 5 km while Home, nearby-list, and fast-delivery
  callers request 10 km. Popular-food discovery defaults to 5 km, caps at
  50 km, and the nearby-popular-food screen requests 15 km; general search
  defaults to 10 km and permits up to 50 km.
  Configured service-area radii are enforced for vendor discovery, Search,
  nearby popular foods, checkout coverage, and Tiffin discovery; when no zones
  exist, the pre-existing default-service-area behavior remains. Restaurant
  orders retain per-vendor serviceability checks. No authoritative product
  document or per-house radius was found, so 10 km is the current technical
  rule, not a confirmed business decision. Product confirmation is still
  required before changing it.
- **Location/cache regressions:** saved postal/locality fields are sent only
  when the selected address coordinates match the active browse coordinates.
  Home discovery refreshes on location changes and app foregrounding. Discovery
  cache keys now retain exact coordinates and distinguish serviceability
  policy versions; service-area changes invalidate nearby and coverage caches.
  Home→Work regression tests cover Restaurants/Top Food Spots, Popular Foods,
  Tiffin coordinates, and an active Search. Missing coordinates clear
  location-dependent Home sections; missing postal/locality fields are omitted
  and stale coordinates do not reuse the previous address's postal/locality.
  Redis cache tests cover location/policy/radius partitioning and invalidation.
- **Top Food Spots trace:** the nearby-vendor query includes approved, active,
  non-blocked vendors with coordinates, and serviceability is applied before
  pagination. `isTop` ranks vendors first; missing ratings do not exclude them
  unless a rating filter is requested. Home now maps the backend `isTop` flag
  for its featured badge. The section currently shows all serviceable nearby
  restaurant vendors, not only `isTop` vendors; `isTop` is a ranking signal,
  not an inclusion requirement. Missing ratings do not exclude candidates
  unless a rating filter is applied. The Home/nearby list showed restaurant
  cards during emulator QA. No distinct Top Food Spots visibility defect or
  stale-cache cause was reproduced; there is no evidence to claim a specific
  root cause for any earlier empty state.
- **Tiffin eligibility trace:** `/house/tiffin/nearby` requires approved,
  active, online houses with verified (or legacy-missing) location status,
  service-area coverage, and at least one available positive-price meal.
  Starting price is the minimum positive price among those meals; empty meal
  lists are excluded and do not produce a fabricated price.
- **Automated verification:** full backend `npm test` passed; Customer App
  Jest passed 30 suites / 117 tests; targeted ESLint passed with 0 errors and
  8 inline-style warnings; `git diff --check` passed. Android `assembleDebug`
  succeeded. Metro Android bundle generation passed with `--dev false
  --minify false`; the development-mode bundle command hit the repository's
  Metro source-map serialization error.
- **Emulator QA:** the updated APK was installed and launched on
  `emulator-5554`. Home displayed
  nearby food/vendor cards and an empty Tiffin section. Top Food Spots and
  nearby restaurant listing displayed results; Search returned a kitchen for
  “Biryani”; adding a dish and opening Cart worked. A vendor detail opened,
  and Explore Full Menu opened the menu screen, which reported 0 categories /
  0 dishes. Home/Work switching was also exercised on the Pixel 9 Pro AVD; the
  Work label appeared and the Home sections refreshed. The AVD is the only
  available Android device. A 1080×2340, 480-dpi small-viewport simulation and
  restored 1280×2856, 480-dpi large viewport kept the inspected Home section
  and navigation markers within screen bounds. This is viewport simulation,
  not verification on a second device. GPS/manual-map interaction and raw
  address-specific API payloads remain unverified on-device. No checkout/order
  was submitted. Emulator UI is not a substitute for raw API/database evidence.
- **Production readiness:** discovery code and automated checks pass, but the
  Tiffin feature is not verified for production: the inspected
  development-designated dataset has no eligible online house, and production
  records/raw responses were not checked. The broader app is not certified for
  release by this audit. No production data was changed or deployment made.
  Enable diagnostics only under the intended environment policy; confirm
  radius and INR product rules before changing either.

## Tiffin vendor eligibility follow-up

- Read-only inspection of the development-designated Tiffin data found three
  approved, active houses and all three were offline. One had two available
  positive-price meals (lowest ₹123) but its location was `submitted`; three
  other available meals referenced an orphaned house. No house met all customer
  discovery gates, so this dataset cannot verify a successful live Tiffin
  response. No records or statuses were changed.
- Customer discovery still requires approval, active/online status, verified
  (or legacy-missing) location status, service-area coverage, and an available
  positive-price meal. The server remains authoritative for the configurable
  10 km default. Tiffin nearby discovery is not Redis-cached; restaurant nearby
  results use separate location/policy-keyed caching.
- Home/Work raw response payloads, authenticated GPS selection, manual map-pin
  interaction, and a genuinely eligible development-house response remain
  unverified. The existing emulator exercise covered address switching only;
  it did not substitute for API or device-level location evidence.

## Customer phone and menu-navigation follow-up

- Customer phone input accepts national numbers and complete pasted Indian
  country-code forms without truncating subscriber digits. Server profile,
  registration, address, and Firebase-login paths normalize valid Indian
  mobile numbers to `+91` E.164; invalid values are rejected. Profile and
  address screens display national digits, while address creation can fall
  back to the authenticated customer's phone. The login/Firebase flow could
  not be integration-tested because Firebase Admin credentials are unavailable
  in this environment.
- Vendor Details no longer renders the duplicate inline category strip; the
  existing fixed Categories control remains. Choosing a category passes its
  actual category ID to the existing full-menu route, which supports
  `initialCategoryId`. The emulator had no menu data for the inspected vendor,
  so category-by-category scrolling and active-category synchronization were
  not visually verified.
- The login hero now loads the bundled `customerApp/src/assets/bg.png` image,
  avoiding a dependency on the previously remote image URL.
- On the available Android emulator (`emulator-5554`), the updated APK
  installed and launched; Home and Top Food Spots rendered, and the inspected
  development dataset continued to show no eligible Tiffin House. The
  floating Categories control was raised above the sticky reservation/menu
  actions (and higher when the floating cart is visible) after a visual overlap
  was observed. A vendor with a populated menu is still needed to verify
  drawer selection and menu-category scrolling end to end.

## Final follow-up — Vendor Details category navigation and device QA

- **Current category behavior:** supersedes the earlier menu-navigation status
  above. Vendor Details now loads real, bounded item previews for its actual
  categories and renders the grouped sections in the same screen. Selecting a
  category closes the drawer and scrolls to that section; manual scrolling
  updates the active category. The final-section boundary is handled when the
  scroll view clamps at its end.
- **Runtime and layout fixes:** category dismissal now ignores React Native
  press-event objects and invokes only a function completion callback, fixing
  the device crash after selecting a drawer row. The Vendor Details cart bar
  is positioned clear of the fixed action panel, and extra scroll clearance
  keeps the final menu card accessible while the cart is visible.
- **Final Android device verification:** installed the latest debug APK on
  `emulator-5554` with app data preserved. Searched for the development
  restaurant `krishna`, opened Vendor Details, and selected all eight available
  categories: Burger, Pizza, Rolls, Chinese, Samosa, Pav Bhaji, Tea, and Idli.
  Each opened its in-page section and synchronized the active label. The
  Chinese/Pizza sections showed real dish images, names, and prices; adding an
  Idli to cart updated its quantity and subtotal. The last Idli card remained
  reachable by scrolling clear of the cart, and the
  Categories/Reserve/Explore controls remained accessible. Beverages and
  Desserts were not present in this vendor's actual categories and were not
  fabricated or testable.
- **Home and Tiffin evidence:** the final emulator Home showed live nearby food
  cards and the explicit empty Tiffin state. Existing read-only development
  data inspection found no eligible Tiffin House: approved/active houses were
  offline, the meal-bearing house had a submitted location, and three meal
  rows referenced an orphaned house. No vendor records, statuses, or meals
  were modified. The configurable 10 km Tiffin limit remains unchanged.
- **Automated verification:** Customer App Jest passed 31 suites / 120 tests;
  backend `npm test` passed; Vendor App Jest passed 7 suites / 17 tests.
  Targeted Customer App ESLint passed with 0 errors and 3 existing inline-style
  warnings; Vendor App ESLint passed with 0 errors and 10 warnings. Android
  `assembleDebug` succeeded and `git diff --check` passed.
- **Viewport simulation:** additionally simulated a 1080×2340 viewport at
  480 dpi on the same emulator, then restored its original 1280×2856 size.
  The selected Idli section, cart, and fixed controls remained usable; a
  manual scroll brought the last dish fully clear of the floating cart. This
  is not verification on a second physical device.
- **Still unverified:** login/registration and the bundled login image were
  not visually/integration-tested because the authenticated session was
  preserved. GPS/manual map selection, address-specific Home/Work raw
  responses, a genuinely eligible Tiffin House, and the full checkout,
  payment, order placement, and tracking flows remain unverified. Production
  records were not inspected, and no deployment or production-data change was
  made. The app is not certified production-ready by this audit.

## Phase 10.2 — Location-aware Home discovery and Top Food Spots

- **Root cause fixed:** Home previously labeled the general nearby-vendor list
  “Top Food Spots”; the backend only sorted `isTop` vendors first, so
  unfeatured vendors could appear in that section. The Admin page fetched only
  already-featured vendors, its Add Vendor button had no action, and its
  approval filter used a query name the server did not read.
- **Implemented:** Home now makes a separate `/vendors/nearby` request with
  `onlyTop=true`, the selected coordinates and address serviceability fields,
  and the existing 10 km vendor radius. The backend remains authoritative for
  approval, active/block state, distance, serviceability, and pagination.
  General nearby vendors remain in a separate “Nearby Restaurants” section.
  Location changes, saved-address serviceability changes, and app foreground
  refreshes use the existing location refresh path for this section too.
- **Implemented:** Top Food Spots Admin now opens a searchable, paginated list
  of existing unfeatured vendors. Candidates must be approved, active,
  unblocked, and have a valid map location; server-side toggling rejects
  ineligible additions. Removal updates the featured list. Customer visibility
  is still determined by each customer’s nearby serviceability result; no
  vendor data or status was fabricated or changed.
- **Cache and ordering:** the nearby cache key includes the full query,
  coordinates, serviceability inputs, radius, and `onlyTop`; the Admin toggle
  invalidates nearby and top-vendor caches. Featured results use the existing
  nearest-first discovery ordering; the vendor model has no separate
  admin-managed Top Food Spots order field.
- **Honest preparation labeling:** the Home and list-screen “Fast Delivery”
  label was changed to “Quick Prep.” The underlying rule is online, nearby
  kitchens with preparation time at or below 30 minutes; the app has no
  per-vendor delivery ETA here, so no delivery-time claim is made.
- **Automated verification:** Customer App Jest passed 31 suites / 121 tests.
  Backend `npm test` passed; the final focused nearby-vendor test passed with
  top-only serviceability filtering and Admin eligibility/status checks.
  Redis cache-key isolation tests passed. The web-panel production build
  passed (Vite reports a large-chunk
  warning). Updated Customer App ESLint passed with zero errors and one
  inline-style warning in `FastDeliveryListScreen.jsx`. Targeted Admin-page
  ESLint still reports existing unused imports/variables and a
  set-state-in-effect error on its initial list-loading effect; no unrelated
  cleanup was made. Android `assembleDebug` succeeded and the updated APK was
  installed on `emulator-5554`.
- **Emulator evidence:** Home rendered the new Top Food Spots and Nearby
  Restaurants sections, the renamed Quick Prep section, and existing nearby
  restaurant cards. Top Food Spots displayed its explicit empty state for the
  selected location; no currently serviceable admin-featured vendor was
  available to verify a populated featured card. The Tiffin section displayed
  “No Tiffin Houses nearby.” This is device UI evidence, not a captured raw API
  payload or proof of production data.
- **Still unverified / blockers:** the Admin add/remove flow was not exercised
  against a signed-in Admin account, and no currently serviceable featured
  vendor or Tiffin House was available for populated-section device testing.
  The legacy global `/vendors/top` endpoint is not used by the Customer App
  Home; any other client using it must not treat it as location-serviceable
  discovery. No production records were inspected or changed, and nothing was
  deployed. Production readiness remains unconfirmed.

## Phase 10.3 — Premium Customer Home redesign and viewport QA

- **Visual redesign:** Home now uses a branded location/search hero, dynamic
  category tiles, editorial full-image Top Food Spots, compact nearby
  restaurant cards, product-oriented Popular Dishes, warm Tiffin cards, and
  compact Quick Prep cards. Popular Near You and Top Food Spots have distinct
  layouts rather than repeating the same restaurant card. Existing active
  banner data is retained; no offer, bestseller, sales ranking, or
  newly-added label is fabricated where the API does not provide suitable
  eligibility/ranking data.
- **Data and behavior preserved:** selected-address vendor/Tiffin discovery,
  backend serviceability, the separate admin-selected Top Food Spots request,
  genuine active-banner filtering, Tiffin available-meal pricing guards,
  Quick Prep eligibility, vendor navigation, favorites, and dish add-to-cart
  remain connected to their existing APIs and flows. Missing or invalid
  PopularFood associations/prices are omitted; an empty Tiffin result displays
  an explicit empty state rather than a misleading price.
- **Device verification:** the installed Android debug app showed live
  categories, featured Top Food Spots, Popular Dishes, Quick Prep, nearby
  restaurants, and the empty Tiffin state for the selected address. Adding a
  Popular Dish changed its Add control to quantity controls and showed the
  ₹129 item/subtotal in the floating cart. At the bottom of the feed, the last
  restaurant card scrolled clear of the cart and bottom navigation.
- **Responsive simulations:** Home rendered at 720×1600/320 dpi and
  1440×3200/480 dpi; the emulator was restored to 1280×2856/480 dpi afterward.
  A separate 1440×3200/560-dpi attempt displayed Android's “FoodMitra keeps
  stopping” dialog. No fatal app trace was retained, and the same pixel size
  rendered at 480 dpi, so the 560-dpi profile remains unresolved rather than
  counted as a pass. These are emulator simulations, not separate physical
  devices. Increased system font scaling and every Home section's navigation
  target were not exhaustively tested. A socket-timeout toast and skeleton
  placeholders appeared on a later relaunch, so backend/socket reliability was
  not continuously established by viewport checks.
- **Automated verification:** Customer App Jest passed 31 suites / 123 tests.
  ESLint reported 0 errors and 55 warnings. Android `assembleDebug` succeeded,
  the APK was installed/launched, and `git diff --check` passed.
- **Data limitations and readiness:** the inspected development location had
  no eligible Tiffin House, so a populated Tiffin card/price was not
  device-verified. No supported public bestseller-ranking or eligible-offer
  listing was available, so those sections were not invented. The UI and
  available development records do not establish production readiness; no
  production data was changed and no deployment was performed.

## Phase 10.4 — Final compact-layout and accessibility review

- **Visual adjustments:** tightened the gap between Top Food Spots and Popular
  Near You. Top Food Spots remains a compact featured carousel with actual
  admin-selected vendors, while Popular Near You retains its distinct compact
  restaurant rows. The lower feed was reviewed through Popular Dishes, Tiffin
  Houses, and Quick Prep.
- **Honest vendor labels:** the vendor model and nearby-vendor response expose
  `businessType`, but not a cuisine field. Home now presents readable vendor
  types (for example, “Tiffin Center” and “Restaurant”) rather than raw enum
  values or invented cuisine.
- **Font scaling:** changing Android font scale exposed a native activity
  recreation crash from React Native Screens attempting to restore fragments.
  `MainActivity` now passes a null saved state to the superclass; the app was
  rebuilt and relaunched at 130% system font scale. On narrow screens the
  Popular Near You title and filter actions stack instead of wrapping into one
  another.
- **Emulator viewport checks:** installed APK was visually inspected at
  320×711 dp (320 dpi), 360×800 dp (480 dpi), and 480×1067 dp (480 dpi), plus
  130% font scale at 320×711 dp. Scrolling exposed the nearby cards and lower
  sections; at the large viewport, Popular Dishes, the empty Tiffin state, and
  Quick Prep were visible, with the final feed content clear of the cart and
  bottom navigation. These are emulator simulations, not physical-device
  tests. On the smallest viewport, the persistent cart/navigation surfaces
  cover some below-the-fold content until the customer scrolls.
- **Automated verification:** Customer App Jest passed 31 suites / 123 tests.
  ESLint completed with 0 errors and 55 warnings. Android `assembleDebug`
  succeeded, the APK was installed/launched, and `git diff --check` passed.
- **Remaining limitations:** the selected development address still has no
  eligible Tiffin Houses, so the populated Tiffin card remains unverified.
  Actual cuisine cannot be displayed until the backend exposes it. Available
  emulator/API observations do not establish production readiness; production
  data was not modified and nothing was deployed.

## Phase 10.7 — Popular Dishes / Top Food Spots reorder

- **Section order:** moved Popular Dishes to the former Top Food Spots position
  and Top Food Spots to the former Popular Dishes position, retaining Popular
  Near You between them. The rendered sequence is Popular Dishes → Popular
  Near You → Top Food Spots; neither section is duplicated.
- **Data and behavior:** Popular Dishes continues to use real nearby menu items,
  actual prices and vendor names, with existing food images, See All navigation,
  and quantity controls. Top Food Spots continues to use admin-selected,
  serviceability-filtered vendors and its separate See All route. No API or
  backend logic changed.
- **Device verification:** installed and launched the final debug APK. Visually
  checked the upper feed and scrolled Top Food Spots, Tiffin Houses, and Quick
  Prep at small (320×711 dp), medium (360×800 dp), and large (480×1067 dp)
  emulator sizes. Also checked the small viewport at 130% system font scale.
  Content and imagery remained legible; persistent cart/navigation controls
  cover some below-the-fold content on the smallest viewport until scrolling.
- **Interactions:** on the installed build, Popular Dishes See All opened
  Trending Foods, Top Food Spots See All opened its featured-only list, and
  adding Ghee Idli (₹60) updated the cart from 1 item / ₹129 to 2 items / ₹189.
- **Final verification:** Customer App Jest passed 31 suites / 123 tests;
  ESLint completed with 0 errors and 55 warnings; Android `assembleDebug`
  succeeded; APK installation and launch succeeded; `git diff --check` passed.
- **Evidence:** screenshots of the upper dish section, scrolled featured/Tiffin/
  Quick Prep sections, and small viewport were saved in the session files.
- **Limitations:** the inspected development address still returns no eligible
  Tiffin Houses. These emulator simulations do not substitute for physical
  device testing; production data was not changed and nothing was deployed.

## Phase 10.9 — Banner restoration and full Home polish

- **Original banner:** Git history confirms the existing `CustomerPromoCarousel`
  is the original Home banner. It remains directly below the location/search
  header and above categories. Restored its prior 158–174 dp sizing, image
  treatment, FoodMitra label, typography, and CTA proportions. It still loads
  Admin-managed `/banners/customer` data, uses the API image/poster URLs through
  `buildImageUrl`, shows explicit image-load errors for missing/invalid URLs,
  omits video-only records without a poster, auto-rotates, supports manual
  pagination, and retains vendor/link navigation. No static promotional image
  assets exist in the tracked Customer App; banner imagery is uploaded/managed
  through the backend.
- **Active data check (at that verification):** a read-only request to the
  configured customer banner endpoint returned HTTP 200 with zero active
  banners. See Phase 10.10 for a later read-only check; no campaign was changed.
- **Home polish:** preserved Popular Dishes → Popular Near You → Top Food Spots,
  followed by Homely Tiffin Houses and Quick Prep. Reviewed the header/search,
  category tiles, food cards and prices, compact nearby/featured restaurant
  cards, empty Tiffin state, Quick Prep cards, floating cart, and bottom tabs.
  Category and tab labels now shrink-to-fit at increased font scales rather
  than truncating.
- **Visual verification:** installed and launched the final APK, reviewed
  top/middle/bottom feed screenshots, and checked 320×711 dp, 360×800 dp, and
  480×1067 dp emulator viewports, including 130% system font scale at 320×711
  dp. At 130%, category and tab labels remain readable; scrolling is needed
  where the persistent cart/nav overlay covers below-the-fold content.
- **Final checks:** Customer App Jest passed 31 suites / 123 tests; ESLint
  completed with 0 errors and 55 warnings; Android `assembleDebug`
  succeeded; the APK was installed/launched; `git diff --check` passed.
- **Limitations at that verification:** no active customer banner was returned,
  so the restored carousel could not then be visually checked with a real
  campaign. Phase 10.10 records the later read-only check. No production data
  was changed and nothing was deployed.

## Phase 10.10 — Banner image diagnosis and infinite carousel

- **Image root cause:** `buildImageUrl` already resolves relative `/uploads/...`
  paths against the API host origin, not `/api/2026`; a regression assertion
  now locks this behavior. The configured Customer App host is the hosted
  Render API and is not confirmed as a development environment. A read-only
  customer API check returned four active banners; all four image URLs returned
  HTTP 200 with `image/png` and valid PNG signatures. The Android emulator
  displayed the hosted banner images successfully.
- **Environment mismatch:** a sampled Admin image preview returned HTTP 404
  from the local Admin backend because its corresponding file was absent from
  local `server/uploads`; the same path was available from the configured
  hosted API. This is a local/hosted filesystem mismatch, not evidence that
  relative URL resolution or Android HTTPS image loading is broken. Upload,
  static serving, and deletion now resolve through one server-relative
  `uploads` directory, independent of process working directory. This does not
  recreate the missing local file.
- **Carousel behavior:** active API order is preserved; 4-second auto-advance
  uses leading/trailing clones for seamless last-to-first/first-to-last
  wrapping. Manual swipes pause rotation and resume after settling. Timers stop
  on navigation blur and unmount. One banner has no pagination or timer; empty
  and API-error states remain intact.
- **Image/cache states:** loading, failed, invalid/missing URL, and retry states
  are visible without replacement artwork. Uploaded image URLs are versioned
  with campaign `updatedAt` so an Admin update bypasses stale image cache.
- **CTA behavior:** only allowlisted app routes and validated HTTP(S) URLs get
  a CTA. Customer Home delegates through the tested destination handler;
  supported static routes, category/vendor IDs, external URLs, and unsupported
  paths have focused tests. No hosted external CTA was tapped because the
  configured API environment is not confirmed as development.
- **Visual verification:** installed and launched the Android debug build.
  The hosted campaign carousel displayed loaded images and advanced through
  three distinct campaign frames; screenshots were cropped to the carousel
  area. Captured 320, 360, and 480 dp viewport dimensions in component tests.
  A video recording was not captured.
- **Development-data limitation:** no campaign was created or edited. The
  hosted database target is not identified as development, so hosted data was
  used only for read-only image/rendering diagnosis and not treated as a
  development campaign. No production campaign was modified and nothing was
  deployed.
