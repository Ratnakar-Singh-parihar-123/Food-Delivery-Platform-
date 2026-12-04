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
