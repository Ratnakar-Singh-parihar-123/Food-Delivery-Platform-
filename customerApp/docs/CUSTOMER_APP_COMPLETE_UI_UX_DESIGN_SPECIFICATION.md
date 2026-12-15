# FoodMitra Customer App — Complete UI/UX Design Specification

**Status:** Source-grounded design specification
**Scope:** Existing React Native Customer App; all registered routes, tab surfaces, and principal overlays
**Audience:** Product, design, mobile engineering, QA, accessibility, and content teams

> This document describes the current implementation where it can be verified from source and labels proposed design changes as recommendations. It is not a new visual audit: no screenshots, emulator session, or device session was inspected while preparing this specification. The existing [`SCREEN_REDESIGN_CHECKLIST.md`](../SCREEN_REDESIGN_CHECKLIST.md) contains historical QA notes; those notes are not new verification evidence for this document.

## 1. Purpose, scope, and evidence rules

The Customer App helps customers discover food and kitchens, save favorites, place and track orders, manage delivery addresses, receive notifications, and request table, event, or room bookings.

This specification:

- Inventories registered navigation routes rather than treating every JSX file as a screen.
- Describes current source behavior separately from design recommendations.
- Treats server responses as authoritative for menu availability, order quotes, order/payment status, and booking/payment status.
- Does not imply that a screen, API, payment, notification, or interaction was exercised at runtime.
- Does not replace or rewrite existing application code, the redesign checklist, or legal/policy content.

Evidence labels used below:

| Label | Meaning |
|---|---|
| **Source-verified** | Found in current navigation, screen, component, context, or API source. This is not runtime verification. |
| **Historical QA note** | Recorded in the existing redesign checklist from an earlier session. It must not be presented as a test performed for this specification. |
| **Proposal** | A UX/design recommendation, not a claim about current behavior. |
| **Not available in source** | No authoritative implementation or content was found in the inspected app source. |

## 2. Product structure and primary customer tasks

### Product structure

The app is organized around five persistent destinations:

1. **Home** — location-aware discovery and promotional/content sections.
2. **Explore** — category browsing (the navigation route is named `Categories`).
3. **Search** — query and filter-based food/kitchen discovery.
4. **Orders** — current and past order history.
5. **Profile** — account, saved information, favorites, notifications, settings, and support links.

The root native stack adds authentication/profile-completion, discovery detail, cart/checkout, order tracking, payment, and booking routes. A floating cart surface is rendered with the tab navigator; it is not itself a navigation route.

### Core customer jobs

- Discover nearby kitchens and dishes using a chosen delivery/browsing location.
- Understand food type, price, ratings, availability, and vendor context before adding to cart.
- Save and revisit favorite dishes, restaurants, and tiffin houses.
- Review a server-generated order quote before choosing COD or an online payment path.
- Track an order and understand current order state.
- Manage delivery addresses without confusing browsing location with delivery destination.
- Make, review, pay for, or cancel supported table, event, and room bookings.
- Find notifications, account controls, settings, and trustworthy support information.

### Design principle

Keep the primary journey legible: **discover → inspect → select → review server quote → pay/place → track**. Secondary booking journeys should be visually distinct from food ordering so that customers do not mistake a booking request, quote, or client payment callback for a confirmed reservation or payment.

## 3. Navigation model and route inventory

### Current navigation model

- `AppNavigator` is a headerless native stack whose initial route is `Splash`.
- `MainTabs` contains five lazy-loaded bottom-tab routes and the floating cart bar.
- Profile/account destinations are registered on the root stack by `PROFILE_STACK_SCREENS`.
- Most stack routes hide the native header and use in-screen headers.
- `BottomTabBar` labels the `Categories` route as **Explore**.
- The order tab can display a badge based on active-order count.
- Notification navigation maps an order notification to `TrackOrder`; other notifications open the inbox.

### Route-count convention

The current source registers **43 root-stack entries**, one of which is the `MainTabs` navigator. `MainTabs` adds **5 nested tab entries**. That is **48 registrations including the nested navigator**, or **47 leaf route registrations**. Two pairs reuse the same screen component (`CustomerHome`/`Home` and `AllCategories`/`Categories`), giving **45 distinct registered screen components**.

There are **49 JSX modules** under `src/screens`; this raw file count includes non-route UI modules and an unregistered component. `FloatingCartBar`, `OrderDetailsModal`, and `BasicListScreen` are not standalone registered screens; `profile/NotificationsScreen.jsx` is also not a registered route. The inbox route uses `screens/Notifications/NotificationsScreen.jsx`.

### Root stack and tab route inventory

| Route / surface | Component | Primary purpose and entry |
|---|---|---|
| `Splash` | `SplashScreen` | Restore session and route to sign-in, profile completion, or the authenticated app. |
| `PhoneLogin` | `PhoneLoginScreen` | Start phone-based sign-in. |
| `OtpVerification` | `OtpVerificationScreen` | Verify the phone challenge and continue authentication. |
| `LegalPolicies` | `LegalPoliciesScreen` | Explain that requested legal content is unavailable in the current source; do not substitute invented policy text. |
| `MainTabs` | `MainTabs` | Authenticated tab shell; also owns the floating cart bar. |
| `Home` tab / `CustomerHome` | `CustomerHomeScreen` | Home discovery. The same component is registered as a root route and as the Home tab. |
| `Categories` tab / `AllCategories` | `AllCategoriesScreen` | Category discovery. The same component is registered as a root route and as the Categories tab. |
| `Search` tab | `SearchScreen` | Search food and kitchens. |
| `Orders` tab | `OrdersScreen` | View current and past orders. |
| `Profile` tab | `ProfileScreen` | Account and profile navigation. |
| `FoodAssistant` | `FoodAssistantScreen` | Request configured food recommendations; show service-unavailable state when the service is disabled or not configured. |
| `TrackOrder` | `TrackOrderScreen` | Order status/tracking detail, including live data where available. |
| `PaymentMethod` | `PaymentMethodScreen` | Select/complete the payment path for the current order. |
| `PaymentSuccess` | `PaymentSuccessScreen` | Resolve and display payment/order result from backend state. |
| `CategoryItems` | `CategoryItemsScreen` | Browse items for a selected category. |
| `SeeAll` | `SeeAllScreen` | Expanded listing for a selected Home/discovery section. |
| `ItemDetail` | `ItemDetailScreen` | Inspect dish details, options, and add-to-cart action. |
| `CustomerProfile` | `CustomerProfile` | Complete or edit customer profile details. |
| `Checkout` | `CheckoutScreen` | Legacy checkout surface; distinguish from the primary Cart → SelectAddress → OrderSummary flow. |
| `NearbyVendors` | `NearbyVendorsScreen` | Browse nearby vendor results. |
| `VendorDetail` | `VendorDetailScreen` | Inspect a vendor, menu, gallery, location, and supported booking actions. |
| `VendorMenuScreen` | `VendorMenuScreen` | Browse a vendor’s menu and add eligible items. |
| `PopularFoods` | `PopularFoodsScreen` | Wrapper/alias route for popular-food discovery. |
| `PopularFoodsNear` | `PopularFoodsNearScreen` | Nearby popular-food results. |
| `FastDelivery` | `FastDeliveryScreen` | Wrapper/alias route for fast-delivery discovery. |
| `FastDeliveryList` | `FastDeliveryListScreen` | Fast-delivery vendor list. |
| `TiffinHousesListScreen` | `TiffinHousesListScreen` | Browse nearby tiffin houses. |
| `ExploreScreen` | `ExploreScreen` | Registered exploration route. The standard Explore tab currently opens `AllCategories`; confirm whether this separate route needs a direct entry before redesigning navigation. |
| `SelectAddress` | `SelectAddressScreen` | Choose a delivery address for checkout. |
| `Addresses` | `AddressesScreen` | Manage saved delivery addresses. |
| `Cart` | `CartScreen` | Review and edit the locally maintained cart. |
| `OrderSummary` | `OrderSummaryScreen` | Review the backend order quote and submit the order/payment intent. |
| `Payment` | `PaymentsScreen` | Manage local payment shortcuts; not an online checkout instrument vault. |
| `Coupons` | `CouponsScreen` | Current screen presents an empty state; no live coupon listing behavior was verified in source. |
| `Favourites` | `FavouritesScreen` | Review saved favorite items and venues. |
| `Notifications` | `screens/Notifications/NotificationsScreen` | View the notification inbox and read state. |
| `PrivacySecurity` | `PrivacySecurityScreen` | Account privacy/security entry points; distinguish available actions from unavailable data export/account deletion. |
| `HelpSupport` | `HelpSupportScreen` | Help links; live chat and phone support are not configured in the inspected source. |
| `AboutFoodMitra` | `AboutKhaoJiScreen` | About/product information. |
| `PersonalInformation` | `PersonalInformationScreen` | View/update customer personal information. |
| `Settings` | `SettingsScreen` | Theme and supported app preferences. |
| `MyTableBookings` | `MyTableBookingsScreen` | Review/cancel table bookings. |
| `TableBooking` | `TableBookingScreen` | Check table options and submit a booking request. |
| `EventBooking` | `EventBookingScreen` | Select an event package and submit/quote/pay for a booking. |
| `MyEventBookings` | `MyEventBookingsScreen` | Review event bookings and their payment/status flow. |
| `RoomReservation` | `RoomReservationScreen` | Check room/date availability, request a reservation, review reservations, and use the supported payment/cancellation flow. |

**Route reachability notes**

- `MyEventBookings` is reached from event-booking flows in source; it is not one of the visible Profile menu items.
- `ExploreScreen`, `PopularFoods`, and `FastDelivery` are registered routes, but the normal tab/home paths use `AllCategories`, `PopularFoodsNear`, and `FastDeliveryList`. Treat aliases and route reachability as an IA decision, not as evidence of separate content.
- `Checkout` has a legacy parameter contract noted in the existing checklist. Keep the primary cart/order path canonical and avoid maintaining two price/order implementations.
- `profile/NotificationsScreen.jsx` is a separate local-preference component, not the `Notifications` inbox route. It is not registered in `PROFILE_STACK_SCREENS`.

## 4. Customer journey maps

### Sign-in and profile completion

`Splash` → `PhoneLogin` → `OtpVerification` → authenticated customer session → `CustomerProfile` if required → `MainTabs`.

The visible login path uses phone/OTP rather than a password reset workflow. Do not design password recovery or unsupported country selection as an existing capability.

### Browse and order

`Home`, `Search`, or `Categories` → listing → `VendorDetail`, `VendorMenuScreen`, or `ItemDetail` → cart → `SelectAddress` → `OrderSummary` server quote → `PaymentMethod` → backend-confirmed result → `Orders` / `TrackOrder`.

The server quote and verified payment/order status are authoritative. UI must clearly distinguish an order being submitted, a payment being processed, a payment being verified, and an order confirmed.

### Favorite

Heart action on a supported item/venue → authenticated Favorites API mutation → update shared favorite state after a valid success response → `Favourites` list. The app code calls the backend for favorites and also caches the confirmed list under a customer-specific storage key. This is source behavior, not a device persistence test.

### Booking

`VendorDetail` → `TableBooking`, `EventBooking`, or `RoomReservation` → relevant booking list/detail (`MyTableBookings`, `MyEventBookings`, or the room reservation list embedded in its screen). Event/room online payment flows require backend verification; a client callback alone is not proof of payment.

### Notification

Notification inbox or notification tap → `TrackOrder` for an order-linked notification; otherwise `Notifications`. Keep notification deep-link context clear and provide a safe fallback if the referenced order no longer exists.

## 5. Brand and visual direction

### Existing visual character

The source establishes a warm, food-oriented visual language: orange is the primary action color; backgrounds are warm off-white in light mode; cards and sheets use rounded corners; food images, category chips, ratings, and dietary badges carry much of the visual identity. Dark mode replaces the warm light surfaces with charcoal surfaces and a brighter orange accent.

### Proposed design principles

1. **Food-first, not image-only:** every image-led card must retain readable name, price, availability, and vendor context when images fail.
2. **Trust before conversion:** show server-owned totals, serviceability, booking state, and payment state with explicit labels.
3. **One primary action per surface:** visually distinguish the forward action from secondary actions and destructive actions.
4. **Consistent navigation:** preserve tab destinations and back behavior; avoid adding parallel routes for the same task.
5. **Progressive detail:** compact cards support scanning; detail pages provide options, policies, and vendor context.
6. **Honest empty states:** explain why content is empty and provide a real next action; never fabricate offers, food images, reviews, or support contact details.
7. **Accessible by default:** meaningful labels, adequate hit targets, contrast, scalable text, and non-color state cues.

## 6. Color system

The authoritative token definitions are in `src/theme/theme.js`; theme selection is managed in `src/theme/ThemeContext.jsx`.

| Semantic role | Light | Dark | Intended use |
|---|---|---|---|
| Primary | `#FF6B00` | `#FF8A32` | Main CTA, active navigation, selected states. |
| Primary dark | `#C2410C` | `#C2410C` | Strong text/gradient endpoint where contrast permits. |
| Background | `#FFFAF5` | `#121212` | Screen canvas. |
| Surface | `#FFFFFF` | `#1A1A1A` | Cards, sheets, navigation surface. |
| Elevated surface | `#FFFDFB` | `#292929` | Pressed/raised/secondary surface. |
| Title | `#24201D` | `#FFFFFF` | Headings and primary text. |
| Body text | `#403831` | `#E0E0E0` | Main supporting copy. |
| Muted text | `#82766E` | `#B0B0B0` | Secondary labels. |
| Subtle text | `#A3978E` | `#8A8A8A` | Tertiary labels and inactive iconography. |
| Border | `#F0E5DC` | `#333333` | Card/input outlines and separators. |
| Success | `#23865B` | `#48C78E` | Confirmed success states. |
| Warning | `#E5A03C` | `#E8B45C` | Caution and pending states. |
| Danger | `#D94B4B` | `#F16B6B` | Errors and destructive actions. |
| Info | `#3477B8` | `#80B8ED` | Informational states. |
| Rating | `#D99A20` | `#F4C04E` | Ratings and rating icons. |
| Vegetarian | `#23865B` | `#48C78E` | Dietary indicator, paired with shape/text. |
| Non-vegetarian | `#D94B4B` | `#F16B6B` | Dietary indicator, paired with shape/text. |

**Usage guidance:** use semantic tokens rather than page-local hex values; do not rely on color alone for selected, dietary, payment, or booking state. Contrast ratios have not been measured as part of this source-only review and should be tested during implementation.

## 7. Typography and content hierarchy

`AppText` applies the `Inter` font family by default. `theme.js` provides named size/weight and text-style scales; screens also use inline typography.

| Style token | Size / line height | Weight | Example role |
|---|---:|---:|---|
| Display | 30 / 36 | 800 | Rare campaign or high-level hero title. |
| H1 | 24 / 30 | 800 | Screen-level headline. |
| H2 | 20 / 26 | 800 | Section or sheet title. |
| H3 | 17 / 23 | 700 | Card or subsection title. |
| Title | 15 / 21 | 700 | Item/venue title. |
| Body | 14 / 20 | 400 | Descriptions and explanatory copy. |
| Body medium | 14 / 20 | 500 | Emphasized supporting copy. |
| Caption | 12 / 16 | 500 | Metadata and helper text. |
| Label | 12 / 16 | 700 | Control labels and compact status text. |
| Overline | 10 / 14 | 800 | Optional uppercase metadata; use sparingly. |

The theme also exports base sizes from 11 to 34 points and weights from 400 to 900. Do not shrink essential prices, delivery details, form errors, or payment status to overline/caption sizes. Text should wrap or grow rather than truncate high-value information.

**Content guidance**

- Prefer concise action language: “Add to cart,” “Choose address,” “Review order,” “Track order.”
- Label asynchronous states (“Checking availability,” “Verifying payment,” “Refreshing favorites”) rather than showing a generic spinner without context.
- Distinguish a reservation request from a confirmed booking.
- Use a single customer-facing spelling for “Favorites/Favourites”; current route and storage use the British spelling `Favourites`, while screen copy may use “Favorites.”
- Current strings are English-dominant with some Hindi phrases in source. No app-wide localization workflow was identified in the inspected package. Do not add untranslated mixed-language copy as part of a redesign.

## 8. Spacing, layout, and surfaces

| Token | Value |
|---|---:|
| `SPACING.xs` | 4 px |
| `SPACING.sm` | 8 px |
| `SPACING.md` | 12 px |
| `SPACING.lg` | 16 px |
| `SPACING.xl` | 20 px |
| `SPACING.xxl` | 24 px |
| `SPACING.section` | 32 px |
| Screen padding | 16 px |
| Card padding | 16 px |
| Bottom-tab clearance | 104 px |
| Minimum touch target token | 44 px |

| Radius token | Value |
|---|---:|
| `xs` / `sm` / `md` | 6 / 10 / 14 px |
| `lg` / `xl` / `xxl` | 18 / 24 / 30 px |
| `full` | 9999 px |

Use the existing safe-area provider and insets for top/bottom placement. Keep scroll content clear of the floating cart and tab bar. Avoid nesting multiple strongly elevated cards; reserve the strongest shadow for genuinely floating layers. `AppBottomSheet` uses a top radius, drag handle, scrim, safe-area padding, and an 85% default maximum height.

The 44 px minimum is an exported token, not proof that every current control meets it. In particular, `AppButton` has a small size with a 38 px minimum height. Ensure its overall tappable area meets the target in any redesign.

## 9. Shared component and interaction inventory

Reuse these existing components and patterns before introducing alternatives:

| Component | Current role / design behavior |
|---|---|
| `AppText` | Shared text primitive using Inter by default. |
| `AppTextInput` | Shared input; preserve labels, validation, focus, and error states when used. |
| `AppButton` | Theme-aware primary, secondary, outline, ghost, danger, and dark variants; small/medium/large minimum heights are 38/48/54 px; press-scale animation; busy/disabled states. |
| `ScreenHeader` | In-screen navigation/title pattern used across many stack screens. |
| `SectionHeader` | Heading and optional “see all” affordance for content sections. |
| `BottomTabBar` | Custom 5-destination bar with animated active pill, animated icon/press state, order badge, and safe-area offset. |
| `SettingRow` | Profile/settings row with icon, label, subtitle, chevron or switch. |
| `FoodCard` | Reusable dish card with image, dietary/rating/price information, cart and favorite affordances where configured. |
| `HeartButton` | Favorite control; use accessible selected/busy state and preserve backend-confirmed behavior. |
| `DietaryBadge` / `VegFilterToggle` | Dietary identification and shared vegetarian filter patterns. |
| `RatingBadge` | Rating presentation. Do not invent a rating if none is supplied. |
| `QuantityStepper` | Quantity adjustment control; must expose decrement/increment state to assistive technology. |
| `EmptyState` | Empty content illustration/copy/action pattern. |
| `ImageWithFallback` | Image loading/failure fallback pattern. Prefer neutral placeholders over fabricated food imagery. |
| `SkeletonBox`, `HomeSkeleton` | Loading placeholders; maintain approximate final layout geometry to reduce layout shift. |
| `AppBottomSheet` | Animated modal sheet with scrim, optional header/footer, safe-area handling, and optional scroll body. |
| `ConfirmationSheet` | Confirmation pattern with destructive styling and loading lock. |
| `ToastViewport` | App-level success/error/info/loading feedback with alert semantics, dismiss action, and entrance animation. |
| `VoiceSearchModal` | Voice-search modal; provider/platform availability must be handled as an error/unavailable state. |
| `EditProfileModal` | Standalone module exists; source search did not find an active import/use. Do not assume it is part of the current reachable profile flow. |
| `FloatingCartBar` | Persistent cart shortcut rendered beside `MainTabs`, not a screen route. |
| `OrderDetailsModal` | Order detail surface opened from order-list context, not a stack route. |
| Home components | `CustomerPromoCarousel`, `HomeCards`, `HomeOverlays`, `HomeSearchResults`, `HomeSkeleton`, and `TrendingFoodCarousel` compose Home content and interactions. |

### Overlay inventory

Source includes the Home location picker, Home dietary filter, voice search, vendor category drawer, vendor image-gallery viewer, app bottom sheets/confirmation sheets, order detail and cancellation modals, profile/address/payment/settings/notification modal surfaces, and the app-level toast viewport. Maintain consistent scrim, close affordance, system-back handling, safe-area behavior, and focus/reading order across these.

The app uses React Native `Animated` for shared button, tab, sheet, toast, and other observed microinteractions. Honor reduced-motion preference in future motion work; the current source audit did not establish a centralized reduced-motion policy.

## 10. Screen-by-screen layout and behavior specification

The following describes each distinct registered screen component. “Current” refers to inspected source behavior; “design direction” is a proposal unless stated otherwise.

### 10.1 App entry and account

| Screen | Current layout, interactions, and data | States and accessibility/design direction |
|---|---|---|
| **Splash** (`SplashScreen`) | Brand/loading entry. Restores the customer token/profile and routes to sign-in, profile completion, or authenticated tabs. | Keep the launch screen quiet and short. Provide a visible recovery/error path if session restoration cannot complete; do not leave a blank screen indefinitely. Announce loading meaningfully to screen readers if it lasts. |
| **Phone login** (`PhoneLoginScreen`) | Phone-based sign-in entry; requests a Firebase phone challenge and proceeds to OTP. The source presents India’s `+91` code rather than a working country picker. | Include phone-format validation, request/loading/timeout/error states, resend eligibility, and an accessible label for the phone field. Do not show unsupported “Remember me” or nonfunctional policy links as if they were working controls. |
| **OTP verification** (`OtpVerificationScreen`) | Enters the one-time code and verifies the Firebase challenge; source includes challenge/resend handling. | Provide masked phone context, digit-by-digit input semantics, resend countdown/eligibility, invalid/expired code feedback, and a clear retry route. No live OTP delivery verification is claimed here. |
| **Legal policies** (`LegalPoliciesScreen`) | Explicit fallback surface reached from policy links; source reports that legal documents are unavailable. | Keep policy absence explicit and route to verified content only when approved documents are available. Never invent legal commitments or present draft copy as approved. |
| **Customer profile completion** (`CustomerProfile`) | Collects/updates customer profile information; supports profile completion/skip and image operations through customer APIs. | Clearly identify required versus optional fields, preserve server validation, and show upload/validation/loading/error states. Ensure skip and continue outcomes are explicit and that focus advances predictably. |
| **Personal information** (`PersonalInformationScreen`) | Profile data view/edit surface backed by customer profile APIs. | Show saved values, edit/save/cancel states, field-level errors, and a non-destructive retry path. Confirm successful server persistence before presenting saved-state feedback. |
| **Profile** (`ProfileScreen`) | Account summary and list of account, order-support, and settings destinations; logout is confirmed through a confirmation sheet. | Group identity, account actions, activity, and support distinctly. Add clear labels and descriptions to icon-only controls; make logout confirmation and cancellation understandable. |
| **Settings** (`SettingsScreen`) | Theme preference is persisted; supported preferences/navigation should be distinguished from controls that have been removed or are not functional. | Separate app appearance, dietary preferences, cart display, address management, and OS permissions. Do not expose a switch unless a real setting is persisted and honored. Ensure state survives relaunch and is announced. |

### 10.2 Home, search, and discovery

| Screen | Current layout, interactions, and data | States and accessibility/design direction |
|---|---|---|
| **Home / CustomerHome** (`CustomerHomeScreen`) | Top-to-bottom source order: location/search/header controls; promotional carousel; categories (once); active-order content when available; popular dishes; nearby restaurants; top food spots; tiffin houses; quick-prep kitchens. Favorites and notifications are header shortcuts. Data is location-aware and comes from customer/category/vendor/food/tiffin/fast-delivery/banner/address APIs. | Preserve section ordering and make each section’s title, count/context, and “see all” action clear. Support no location, permission denied, stale address, no results, partial API failure, skeleton loading, missing/failed banner and dish images, active-order present/absent, and retry. Never imply a browsing location is a saved delivery address. Keep header shortcuts reachable and labeled. |
| **Search** (`SearchScreen`) | Search tab with query, discovery filters/results, and Food Assistant entry; results use customer search APIs. Home search uses a 450 ms debounce and aborts superseded requests. | Provide idle, typing, loading, result, no-match, network failure, cleared-query, and unavailable-location states. Keep filter selections visible and removable. Do not announce every keystroke; announce result changes politely. |
| **All categories / Explore tab** (`AllCategoriesScreen`) | Category-oriented discovery surface; route is `Categories`, displayed as Explore in the tab bar. | Use a scannable grid/list with category names, optional authoritative imagery, and clear selected category state. Provide loading/error/empty states and descriptive image/category labels. |
| **ExploreScreen** (`ExploreScreen`) | Separate registered exploration route backed by explore/category APIs. The normal Explore tab uses `AllCategoriesScreen`. | Before a redesign, resolve whether this is a distinct product surface or an unused/legacy route. Avoid duplicate category entry points with confusing names. |
| **Category items** (`CategoryItemsScreen`) | Displays items for a selected category, with item-to-detail/cart/favorite actions. | Preserve the category context and filters when returning from detail. Handle pagination/loading, empty category, unavailable item, and retry. Prices and dietary attributes must be tied to the returned item. |
| **See all** (`SeeAllScreen`) | Expanded listing for a selected discovery section. | State the section type in the title and preserve its query/location context. Use the same card and empty/error patterns as the originating section. |
| **PopularFoods** (`PopularFoodsScreen`) | Wrapper/alias screen for popular-food discovery. | Avoid presenting this as a second unrelated destination if it renders the same result family as `PopularFoodsNear`; maintain a meaningful back destination. |
| **Popular foods near** (`PopularFoodsNearScreen`) | Location-aware nearby popular-food listing. | Show the active area and any distance/serviceability basis. Handle missing coordinates, empty results, API failures, and pagination without inventing items. |
| **FastDelivery** (`FastDeliveryScreen`) | Wrapper/alias route for fast-delivery discovery. | Align title, filters, and back behavior with `FastDeliveryList`; remove or repurpose only after confirming all navigation call sites. |
| **Fast delivery list** (`FastDeliveryListScreen`) | Lists fast-delivery vendors; source uses vendor discovery data and a delivery-time criterion. | Explain the meaning of “fast” with real API-backed timing, show location context, and handle no qualifying vendors distinctly from a failed request. |
| **Nearby vendors** (`NearbyVendorsScreen`) | Nearby vendor discovery surface. | Preserve service-area/location context and vendor availability state. Use an explicit empty state if no vendors are in range and a retry path for network errors. |
| **Tiffin houses** (`TiffinHousesListScreen`) | Nearby tiffin-house listing with vendor navigation and relevant availability/location context. | Distinguish tiffin subscriptions/services from ordinary restaurant dishes using accurate labels. Support location missing, empty, loading, and server error states. |
| **Food Assistant** (`FoodAssistantScreen`) | Calls the configured food-assistant endpoint. Disabled/unconfigured service responses are shown as unavailable rather than replaced with fake recommendations. | Keep the service-unavailable state honest and actionable. Label suggestions as recommendations, not guaranteed availability; every suggested item must resolve to real catalog data. |

### 10.3 Vendor, menu, and item detail

| Screen | Current layout, interactions, and data | States and accessibility/design direction |
|---|---|---|
| **Vendor detail** (`VendorDetailScreen`) | Vendor identity/details, image gallery, location/context, menu/category navigation, favorite action, and supported table/event/room booking entry points. Source includes a category drawer and gallery viewer modal. | Give the vendor name, open/availability state, location, and primary action precedence over decoration. Gallery controls need descriptive labels and close/back handling. Show unavailable/closed/serviceability states from backend data. Booking actions should be shown only when supported. |
| **Vendor menu** (`VendorMenuScreen`) | Vendor-specific menu/category browsing with item/cart/favorite actions and shared filter/menu data. | Keep category selection visible and preserve scroll position where practical. Show item availability, price, dietary information, loading/empty/error states, and a clear route back to vendor detail. |
| **Item detail** (`ItemDetailScreen`) | Item information and options; supports quantity/cart actions, variants/add-ons, and custom message where applicable. | Put item name, dietary status, price basis, and availability before optional description. Make selected add-ons and quantity readable; show any price change from authoritative item data. Prevent adding unavailable items and communicate validation errors inline. |

### 10.4 Cart, delivery address, checkout, and payment

| Screen | Current layout, interactions, and data | States and accessibility/design direction |
|---|---|---|
| **Floating cart bar** (`FloatingCartBar`, overlay) | Persistent cart shortcut in `MainTabs`; reflects shared cart state and routes to Cart. It is not a separate screen. | Keep it above the bottom navigation and clear of system insets. Expose item count/total as an accessible label and avoid covering content or primary controls. |
| **Cart** (`CartScreen`) | Locally maintained items with quantity/remove/clear actions and progression toward address/checkout. Confirmation sheet is used for destructive clearing where applicable. | Support empty cart, per-item availability changes, quantity boundaries, and a clear subtotal/next-step action. If server prices can differ, do not imply the cart subtotal is the final payable amount. |
| **Select address** (`SelectAddressScreen`) | Select a delivery address for the order flow; address data is customer-scoped and serviceability is checked by the order/backend path. | Distinguish delivery address from Home browsing location. Preserve coordinate-less saved addresses but explain when serviceability cannot be confirmed. Provide add/manage, selected, loading, empty, and unavailable states. |
| **Addresses** (`AddressesScreen`) | Reads/creates/updates/deletes customer addresses and supports a default address; includes address forms/location interactions. | Label Home/Work/custom addresses, distinguish default from selected-for-current-order, and show form validation, map/GPS permission, save, delete confirmation, and API error states. Never silently replace a customer’s saved delivery address with current GPS. |
| **Checkout (legacy)** (`CheckoutScreen`) | Legacy checkout route. Source notes a parameter mismatch (`address` versus `deliveryAddress`) relative to the current payment flow; primary route is Cart → SelectAddress → OrderSummary → PaymentMethod. | Treat as a compatibility/cleanup item. Do not present or extend a second checkout implementation until reachability and callers are resolved. |
| **Order summary** (`OrderSummaryScreen`) | Calls the order quote API; backend quote is authoritative. Submits the order with an idempotency key and routes to payment/confirmation behavior. | Separate item subtotal, taxes/fees/discounts/delivery, and payable total with backend-provided values. Include quote loading/expiry/error, serviceability failure, submission in progress, retry/idempotency, and order-created states. Do not calculate final payable price solely on-device. |
| **Payment method** (`PaymentMethodScreen`) | Supports the current checkout payment paths (COD and Razorpay integration in source); online payment uses backend order creation and verification. | Explain method availability and any COD restrictions from backend configuration. Show processing, cancelled, failed, verifying, and confirmed states distinctly. Do not call a client SDK callback “paid” until backend verification returns authoritative status. |
| **Payment success/result** (`PaymentSuccessScreen`) | Re-reads order/payment state from the backend and routes toward the authenticated app/order experience. | Prefer “Checking payment” until server confirmation. Handle pending verification, failed/cancelled, order not found, and successful confirmation with a stable order reference. Avoid celebratory success UI on an unverified callback. |

### 10.5 Orders, tracking, favorites, and notifications

| Screen | Current layout, interactions, and data | States and accessibility/design direction |
|---|---|---|
| **Orders** (`OrdersScreen`) | Current/past order listing via the customer orders API; provides detail, reorder/cancel, and tracking entry points where eligible. The order tab badge is refreshed by its context. | Group active versus past orders with explicit status and timestamps. Support pagination, empty history, active-order loading, retry, and unavailable items during reorder. Cancellation must show backend-confirmed status, not just close a dialog. |
| **Order details modal** (`OrderDetailsModal`, overlay) | Presents order detail context and cancellation interaction from an order surface; not a registered stack route. | Show item breakdown, current order state, and actions supported by the order API. Cancellation reason/confirmation must be accessible and loading-locked; preserve the parent list state after close. |
| **Track order** (`TrackOrderScreen`) | Order tracking/detail surface; source includes live order update integration and a cancellation confirmation sheet. Notification navigation can open it with an order reference. | Establish a textual status timeline independent of any map. Distinguish stale socket/live data from current backend status, show last update/error/retry, and provide a safe fallback if location/map data is unavailable. Use non-color status labels and accessible map alternatives. |
| **Favorites** (`FavouritesScreen`) | Displays saved favorite dishes and food/vendor entities. `AppUIContext` gets the server list, confirms mutations, serializes favorite mutations, and caches confirmed favorites by customer ID. | Support loading, mixed-item list, empty state with a real discovery action, unavailable/deleted item, and remove confirmation where used. Reflect heart state from shared confirmed data across screens. Do not optimistically persist a success or show success feedback before the backend confirms. |
| **Notification inbox** (`screens/Notifications/NotificationsScreen`) | Paginated notification feed from the notifications API; supports mark-read/read-all and real-time new items. Order-linked notifications route to tracking; general notifications return to the inbox. | Differentiate unread/read without relying only on color. Provide loading, empty, pagination, reconnect, failed mark-read, and deleted-related-entity states. Announce new notifications politely and ensure deep links have a safe fallback. |
| **Notification preference module** (`profile/NotificationsScreen.jsx`, not registered) | Separate component stores order/offers/SMS/email toggles in AsyncStorage. It is not the registered `Notifications` inbox route, and the preference switches are not server-delivery settings. | Do not expose these controls as effective delivery preferences until their scope and backend behavior are implemented. If retained as local display preferences, label that fact clearly; otherwise consolidate with a real notification settings route. |

### 10.6 Profile, support, and account utilities

| Screen | Current layout, interactions, and data | States and accessibility/design direction |
|---|---|---|
| **Payments** (`PaymentsScreen`) | Stores/display local UPI or masked-card shortcuts. Source explicitly treats these as local-only and not as checkout payment instruments; sensitive full card/CVV values are not intended to be retained. | Label local shortcuts clearly and avoid implying a payment credential is stored with the provider or usable at checkout. Never collect CVV for a “saved” display shortcut. |
| **Coupons** (`CouponsScreen`) | Current UI is a genuine empty state; checkout quote flow is separate. | Explain whether no coupons are currently available and provide a real browse/checkout action. Do not fabricate discounts or present a static placeholder as a live coupon catalogue. |
| **Privacy and security** (`PrivacySecurityScreen`) | Profile/security information and available account actions. Data export/account deletion are not implemented in the inspected source. | Clearly identify supported actions and provide a contact path only if verified. Do not promise export/deletion or imply a control succeeded if the backend operation is absent. |
| **Help and support** (`HelpSupportScreen`) | Help-oriented screen; source states that live chat and phone support are not configured and links customers to orders where relevant. | Use only verified support channels. Provide order-specific help entry points and explain unavailable channels without dead buttons or fabricated contact details. |
| **About FoodMitra** (`AboutKhaoJiScreen`) | Product/about information. | Keep brand/product copy current and distinguish the app’s scope from guarantees about vendors, delivery, or payments. |

### 10.7 Table, event, and room bookings

| Screen | Current layout, interactions, and data | States and accessibility/design direction |
|---|---|---|
| **Table booking** (`TableBookingScreen`) | Checks table options/availability and creates an authenticated booking request; source includes validation for table capacity/type. | Present date/time, party size, venue, and any table selection as a single reviewable summary. Distinguish “request submitted” from “confirmed.” Handle no availability, invalid capacity, slot changes, submission, and cancellation/error. Date/time controls need spoken labels. |
| **My table bookings** (`MyTableBookingsScreen`) | Lists a customer’s table bookings and supports cancellation through the booking API. | Group upcoming/past/cancelled states, show the venue and booking time, and confirm cancellation with backend status. Include empty and retry states. |
| **Event booking** (`EventBookingScreen`) | Reads venue packages, creates booking requests, obtains a server quotation, creates a payment order, and submits payment callback fields for backend verification. | Keep package inclusions, server quote, expiry, and request status clear. Explain that a booking request/quote is not a final confirmation. Handle quote expiry, payment interruption, provider failure, verification pending, and verified outcome. |
| **My event bookings** (`MyEventBookingsScreen`) | Lists event bookings and relevant quote/payment/status actions; accessible from event-booking flow in source. | Show request, quote, payment, confirmed, cancelled, and failed states as distinct. Keep server amount and payment verification authoritative. Consider adding an intentional Profile entry if product wants this route to be independently discoverable. |
| **Room reservation** (`RoomReservationScreen`) | Combined room/date availability, reservation request, reservation list, cancellation, and supported venue/advance payment flow. | Separate availability search from a submitted request and confirmed reservation. Make date boundaries, payment amount/status, and cancellation consequences explicit. The source has no recorded device QA in the current checklist. |

## 11. Loading, empty, error, and confirmation-state standard

Apply one predictable state model to every data-backed screen:

1. **Initial loading:** skeletons shaped like the final content, with an accessible screen-level loading label where needed.
2. **Loaded content:** show source/timestamp/location context when it affects eligibility or price.
3. **Empty:** explain why the collection is empty and expose one valid next action.
4. **Partial content:** preserve successful sections when another independent section fails; identify which section could not refresh.
5. **Error:** concise explanation plus retry; retain safe user input and selected filters.
6. **Unauthorized/session expired:** distinguish from network and not-found errors; route through the existing session mechanism.
7. **Unavailable/stale entity:** preserve surrounding screen and explain that the item/order/booking is no longer available.
8. **Mutation pending:** disable duplicate submission, show a local busy state, and preserve the original state until a server response is known.
9. **Success:** only after authoritative API confirmation for server mutations.
10. **Destructive confirmation:** identify the exact target and consequence; prevent dismissal races while a request is processing.

Use inline errors for field-level validation, toasts for brief confirmed feedback, and persistent banners/empty states for conditions that require user action. A toast must not be the only indication of a financial, booking, or order result.

## 12. Motion and interaction specification

### Observed motion patterns

- Buttons compress slightly while pressed.
- Tab icons and the active pill animate on selection.
- Bottom sheets slide/fade into view.
- Toasts enter from above, with icon emphasis.
- Some Home filters use animated overlay transitions.

### Proposed motion rules

- Use motion to communicate state change, not decoration.
- Keep press feedback short and consistent; do not delay navigation or submission.
- Avoid animating large food-image surfaces while content is loading.
- Keep modal open/close motion reversible and respect system back.
- Add reduced-motion behavior before introducing more complex transitions.
- Never communicate success solely through confetti, color, or animation.

## 13. Images, video, and media

- Use backend-supplied image/video data only; the existing checklist records removal of stock substitutions from food surfaces.
- The shared `ImageWithFallback` pattern should display a neutral branded placeholder for missing/failed item images.
- If an optional promotional/banner image is unavailable, omit the carousel when it has no valid content or show the existing neutral fallback; do not fabricate an offer image.
- Give meaningful food/vendor images accessible labels when the image conveys information; mark purely decorative media as decorative.
- Keep text, price, dietary markers, and actions outside the image asset so they remain available if it fails.
- Avoid autoplaying video with sound. Provide explicit pause/mute controls and a static alternative where video is used.
- Gallery modals need next/previous labels, current-item context, close/back handling, and a non-gesture way to dismiss.

## 14. Responsive behavior

React Native layouts should adapt to narrow phones, larger phones, landscape, tablets, display zoom, and keyboard-open states without assuming one fixed viewport.

**Proposal:**

- Keep the existing 16 px screen gutter as the mobile baseline.
- On wide layouts, constrain reading/form widths and use a two-column grid only where scanning benefits (for example category/vendor cards).
- Preserve one-column checkout and payment review on compact displays; do not place critical totals beside a keyboard-obscured form.
- Allow scrollable modals and bottom sheets to fit short landscape screens and safe areas.
- Keep sticky cart/tab surfaces from covering the final list row or CTA.
- Test large text and long translated/vendor names; use wrapping and flexible card height.
- Respect safe-area insets, Android back, keyboard dismissal, and platform date/time picker conventions.

No formal width breakpoint system was identified in the inspected theme tokens; establish and document one only if the product needs tablet-specific layouts.

## 15. Accessibility specification

### Existing foundation

- The app uses `SafeAreaProvider`.
- `AppButton` exposes button role, label, disabled, and busy state.
- `BottomTabBar` exposes button role, label, selected state, and long-press navigation events.
- `SettingRow` exposes button or switch roles and checked state.
- Toasts expose alert/live-region semantics.
- Some modal and location controls include explicit labels.
- `theme.js` exports a 44 px minimum touch-target token and hit-slop scales.

### Required design/QA checks

- Ensure every icon-only heart, close, gallery, map, and quantity control has a meaningful accessible label and state.
- Keep every tap target at least 44 × 44 px, including small buttons and inline controls.
- Test text scaling without clipping prices, status, form errors, and tab labels.
- Verify contrast in both themes for body text, disabled controls, separators, and status chips.
- Pair dietary/status colors with text, icons, or shapes.
- Provide text equivalents for map-only tracking and visual booking states.
- Ensure modal focus/reading order, close action, and Android back behavior are predictable.
- Do not announce every character as search results update; announce meaningful result/state changes.
- Confirm screen-reader focus returns to the triggering control when a modal closes.
- Test keyboard-only/external-switch navigation where supported.

Accessibility conformance and contrast measurements have not been performed for this specification.

## 16. Data, persistence, and trust boundaries

| Data/feature | Source behavior relevant to UX |
|---|---|
| Authentication | Customer API calls use the app’s Axios/auth-storage integration; session expiry is handled separately from ordinary request failures. Do not expose tokens in UI/logging. |
| Favorites | Backend is the source of truth; confirmed favorite data is shared in app context and cached with a customer-specific key. Account/session changes clear/reload the in-memory favorite state. Source behavior only; restart/account-isolation device tests are outside this review. |
| Cart | Shared local app state persisted by the app UI context. The order quote and final payable amounts come from the backend. |
| Addresses | Server-managed address records; cached selected address/coordinates are keyed by customer identity. Browsing location must not silently overwrite the delivery address. |
| Orders | Customer orders and order details are server-backed; live events may update the view. |
| Payment shortcuts | Payment display shortcuts are local-only and are not checkout credentials. |
| Theme and dietary filter | Persisted locally in AsyncStorage. |
| Notification inbox | Server/API-backed feed and read state with real-time updates; separate preference module stores local switches that are not verified server delivery preferences. |
| Booking/payment | Availability, quotation, payment verification, and final status are backend-owned. |

Never expose personal contact details, authentication tokens, full payment credentials, or raw provider values in screenshots, logs, or analytics. Empty/error states should avoid echoing sensitive request/response data.

## 17. Current UX gaps and source inconsistencies

The following items should be resolved or deliberately accepted before a broad redesign:

1. **Two notification surfaces:** a registered server-backed inbox and a separate unregistered local-preference module use the same “Notifications” concept but different behavior.
2. **Unconnected notification preferences:** local toggles do not prove that push, SMS, or email delivery can be controlled.
3. **Payments copy:** local payment shortcuts can be mistaken for stored checkout payment methods unless every entry point repeats the local-only limitation.
4. **Coupons:** the screen has an empty state rather than a verified live coupon list; do not imply coupon discovery is implemented.
5. **Policies and legal content:** authoritative Terms, Privacy, Content, and Refund documents were not found in the app source. Product/legal approval is required.
6. **Support channels:** live chat and phone support are not configured; do not display unverified contact details.
7. **Privacy actions:** data export/account deletion were not found as implemented customer actions.
8. **Checkout route duplication:** the legacy Checkout route and current order-summary path should be reconciled, including the address parameter contract, before investing in both.
9. **Discovery aliases:** `PopularFoods`/`PopularFoodsNear`, `FastDelivery`/`FastDeliveryList`, and `ExploreScreen`/`AllCategories` need explicit IA ownership and discoverability decisions.
10. **Booking discoverability:** `MyEventBookings` is not present in the visible Profile route list; decide whether this is intentional.
11. **Profile edit component:** `EditProfileModal` exists but was not found in active imports during source review; do not design around it as a current entry point.
12. **Terminology:** the route uses `Favourites`, screen copy can use “Favorites,” and other surfaces use inconsistent spelling. Select one customer-facing term and retain an internal route alias if needed.
13. **Touch size and accessibility:** a 38 px small button variant is below the exported 44 px target; verify actual hit area rather than visual height alone.
14. **Theme consistency:** use theme tokens consistently across screens and overlays; source inspection alone cannot establish that all hard-coded colors are visible defects.
15. **Documentation drift:** the existing checklist describes favorites as device-local in one summary table, while current `AppUIContext` calls the Favorites API and persists confirmed favorites per customer. The code path is the basis for this specification; reconcile documentation separately rather than silently changing the checklist here.
16. **Historical device evidence:** the checklist records earlier emulator observations for selected screens and identifies unverified OTP/payment/live tracking/voice-search areas. Those observations are historical and must not be restated as current-session verification.

## 18. Prioritized design and implementation roadmap

This is a proposed sequence, not a status report or authorization to change application code.

### Phase A — Trust, navigation, and shared foundations

- Confirm canonical route names and remove/redirect duplicate discovery/checkout routes only after checking all callers.
- Define semantic UI states and reusable loading/empty/error patterns.
- Align theme usage, typography, touch areas, status chips, and modal accessibility.
- Resolve customer-facing terminology and accessibility labels for shared controls.

### Phase B — Core browse-to-order journey

- Standardize Home, Search, category, vendor, menu, and item card behavior.
- Validate location context and avoid conflating browsing and delivery address.
- Align Cart → SelectAddress → OrderSummary → PaymentMethod as one canonical journey.
- Audit quote expiry, server total, payment processing, and final order confirmation states.

### Phase C — Orders and saved content

- Unify Orders list, details modal, and TrackOrder status language.
- Keep Favorites state consistent across Home, Search, vendor menus, ItemDetail, and the Favorites list.
- Define safe handling for deleted/unavailable favorites and notification deep links.

### Phase D — Bookings and account utilities

- Standardize table/event/room booking request, quote, payment, cancellation, and confirmed states.
- Improve `MyEventBookings` discoverability if product requirements call for it.
- Clearly separate local payment shortcuts from actual checkout payment methods.
- Consolidate notification inbox and settings without implying unsupported delivery controls.

### Phase E — Policy, support, and release quality

- Obtain approved legal content and verified support channels before exposing those destinations as complete.
- Define privacy export/deletion requirements and backend ownership.
- Complete accessibility, low-connectivity, image-failure, text-scaling, dark-theme, tablet, and Android back-navigation QA.

## 19. Screen redesign acceptance checklist

For each redesigned screen, require:

- [ ] Correct registered route and valid entry/back path.
- [ ] Purpose and primary action are clear without relying on color alone.
- [ ] API-backed facts (price, availability, status, payment, booking) are not fabricated or presented before confirmation.
- [ ] Loading, populated, empty, partial, offline/error, unauthorized, stale/unavailable, and mutation-pending states are designed where applicable.
- [ ] Destructive actions use a clear confirmation and prevent duplicate submissions.
- [ ] Text scales; long names and translations do not truncate critical content.
- [ ] Touch targets meet minimum size; icon-only controls have labels and state.
- [ ] Light and dark themes use semantic tokens with verified contrast.
- [ ] Images have neutral failure states and do not contain essential text.
- [ ] Modals support close, Android back, safe areas, reading order, and focus return.
- [ ] Content has been reviewed for factual accuracy, localization, and legal/support approval.
- [ ] Automated tests cover new behavior; device verification is recorded separately from source review.

## 20. Source map

Principal implementation sources consulted:

- Navigation: `src/navigation/AppNavigator.jsx`, `src/navigation/MainTabs.jsx`, `src/navigation/ProfileStackScreens.jsx`, `src/navigation/navigationService.js`.
- App composition: `App.tsx`, `src/context/AppUIContext.jsx`, `src/context/FeedbackContext.jsx`, `src/context/NotificationBadgeContext.jsx`, `src/context/OrderBadgeContext.jsx`, `src/context/VegFilterContext.jsx`, `src/theme/ThemeContext.jsx`.
- Tokens: `src/theme/theme.js`.
- API/auth: `src/api/axios.js`, `src/api/customerApi.js`, `src/utils/authStorage.js`, `src/utils/notificationUtils.js`.
- Shared UI: `src/components/`, `src/components/common/`, and `src/components/home/`.
- Screens: `src/screens/`, including profile, vendor, category, booking, and notification subfolders.
- Existing audit companion: `SCREEN_REDESIGN_CHECKLIST.md` (historical context; not overwritten by this specification).

## 21. Verification and limitations

**Completed for this document:** source inspection of route registration, tab/profile navigation, theme tokens, app-level providers, shared UI patterns, Favorites/API integration patterns, and the existing screen redesign checklist.

**Not performed for this document:** visual screenshot review, emulator/device execution, backend requests, account login, Android/iOS builds, payment/booking operations, accessibility instrumentation, or contrast measurement. This is a documentation-only deliverable; no application behavior was changed and no runtime success is claimed.

