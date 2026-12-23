export const isDevelopmentOtpEnabled = (
  isDev = typeof __DEV__ !== 'undefined' && __DEV__,
  publicFlag =
    process.env.EXPO_PUBLIC_RIDER_DEV_OTP_FALLBACK_ENABLED ??
    process.env.EXPO_PUBLIC_SHOW_TEST_OTP,
) => isDev && publicFlag === 'true';

export const isSixDigitOtp = value => /^\d{6}$/.test(String(value || ''));
