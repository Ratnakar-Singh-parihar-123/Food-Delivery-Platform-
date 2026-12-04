# Payment success sound

Place the user-provided MP3 at:

```text
customerApp/assets/sounds/payment-success.mp3
```

The app's reusable `usePaymentSuccessSound` hook loads `payment-success.mp3` only after backend payment verification succeeds. The file is intentionally not committed here yet.

For React Native / Expo native builds, the file may need to be included in Android resources and the iOS bundle depending on the final native build configuration. Do not configure a fallback to fake success audio or play it for failed/cancelled payments.
