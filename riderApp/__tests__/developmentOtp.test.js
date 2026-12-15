import {
  isDevelopmentOtpEnabled,
  isSixDigitOtp,
} from '../src/utils/developmentOtp';

describe('development OTP display gate', () => {
  test('is disabled unless both the development build and explicit flag are enabled', () => {
    expect(isDevelopmentOtpEnabled(false, 'true')).toBe(false);
    expect(isDevelopmentOtpEnabled(true, 'false')).toBe(false);
    expect(isDevelopmentOtpEnabled(true, undefined)).toBe(false);
    expect(isDevelopmentOtpEnabled(true, 'true')).toBe(true);
  });

  test('accepts only six decimal digits for display', () => {
    expect(isSixDigitOtp('012345')).toBe(true);
    expect(isSixDigitOtp('12345')).toBe(false);
    expect(isSixDigitOtp('12345x')).toBe(false);
  });
});
