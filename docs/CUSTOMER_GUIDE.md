# Customer guide

The Customer App is a React Native/Expo application. Navigation is defined in `customerApp/src/navigation/AppNavigator.jsx`, `MainTabs.jsx`, and `ProfileStackScreens.jsx`.

## Account and location

- Register/sign in through the authentication screens. Phone OTP uses Firebase client authentication and backend token verification; availability depends on Firebase project configuration.
- Set a delivery location/address before using nearby discovery and checkout. Saved addresses are customer-owned.
- Location and map behavior depends on platform permissions, Google Maps configuration, and available geocoding services.

## Browse and discover

Home, Explore, category/See All, search, nearby vendors, popular foods, and fast-delivery screens query backend data. Search and dietary filters apply to returned API data; they are not a replacement for server availability/pricing checks at checkout.

Main screen/API files include `customerApp/src/screens/`, `customerApp/src/api/customerApi.js`, `customerApp/src/api/vendorApi.js`, and `customerApp/src/services/locationService.js`.

## Cart, payment, and orders

1. Add menu items to the cart and check the selected vendor, quantities, options, and notes.
2. Select a delivery address and review the server-calculated quote.
3. Place an order. The server revalidates products, price, address, availability, and applicable promotions.
4. Choose an available payment method. Online payment uses Razorpay; cash is represented by a separate payment method where supported. Payment confirmation must be accepted by the backend.
5. Track order and status updates through order screens and Socket.IO. The payment status and delivery status are distinct.
6. Cancellation and refund requests depend on order state and backend review; a refund request does not mean funds have already been returned.

Relevant screens: `CartScreen.jsx`, `OrderSummaryScreen.jsx`, `OrdersScreen.jsx`, `TrackOrderScreen.jsx`, and `PaymentMethodScreen.jsx`.

## Bookings

- **Table reservation:** choose a participating restaurant, date, slot, and guest count; submit a request and follow its status in booking history. The existing flow is free/no-payment.
- **Event booking:** choose an event type/package, date/time, duration, guest count, and requirements. A vendor sends the quote; approve it and pay the advance to confirm. Event booking is only visible for enabled vendors.
- **Tiffin:** discover nearby House Tiffin providers and use the available menu/plan and order flows. House Tiffin accounts are not the same model as standard restaurant Vendors.

Statuses, API routes, and known gaps are detailed in [Booking flows](./BOOKING_FLOWS.md).

## Profile and notifications

The profile stack includes personal information, saved addresses, favorites, settings, and notifications. Ratings/reviews are only described as implemented where a route and screen are present; do not assume every vendor supports every review action.

## Troubleshooting

- If nearby results are empty, check location permissions and address coordinates.
- If an image is unavailable, the source may have been removed or the deployment may not retain local upload files.
- If a payment returns pending/failure, use the app's order state and backend record; do not repeat payment attempts based only on a client error.
- Report a stuck booking with its booking ID and current status. Do not share payment secrets or authentication tokens.
