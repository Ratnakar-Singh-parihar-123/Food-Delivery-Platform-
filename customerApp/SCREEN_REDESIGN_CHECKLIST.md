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
  both accept `TIFFIN_DISCOVERY_MAX_RADIUS_KM`, with the backend enforcing the
  authoritative cap. The separate food-search API's 50 km maximum is a
  different endpoint policy, not a Tiffin radius. No authoritative product
  document or per-house radius was found, so 10 km is the configurable
  technical default, not a confirmed business decision. Product approval is
  required before changing the intended radius policy.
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
  Jest passed 29 suites / 106 tests; targeted ESLint passed with 0 errors and
  5 inline-style warnings in existing list-screen code; `git diff --check`
  passed. Android `assembleDebug` succeeded and the Metro Android bundle was
  generated successfully.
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
