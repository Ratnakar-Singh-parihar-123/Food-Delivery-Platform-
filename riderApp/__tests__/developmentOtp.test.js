import { execFileSync } from 'node:child_process';
import path from 'node:path';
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

  test('inlines the explicit development fallback flag into bundles', () => {
    const script = [
      "const babel = require('@babel/core');",
      "const plugin = require('./babel-plugin-public-env');",
      "process.env.EXPO_PUBLIC_RIDER_DEV_OTP_FALLBACK_ENABLED = 'true';",
      "process.stdout.write(babel.transformSync(",
      "'process.env.EXPO_PUBLIC_RIDER_DEV_OTP_FALLBACK_ENABLED',",
      "{ babelrc: false, configFile: false, plugins: [plugin] }",
      ").code);",
    ].join('\n');
    const code = execFileSync(process.execPath, ['-e', script], {
      cwd: path.resolve(__dirname, '..'),
      encoding: 'utf8',
    });
    expect(code).toContain('"true"');
  });
});
