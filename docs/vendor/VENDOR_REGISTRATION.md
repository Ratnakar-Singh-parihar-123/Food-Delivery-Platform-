# Vendor registration

## Steps

1. Submit business identity, address, timing, bank, category, and registration document fields through `POST /api/2026/vendors/register`.
2. The route uses `uploadVendorRegistration` for registration files.
3. Verify email through `POST /api/2026/vendors/verify/email`.
4. Re-send OTP through `POST /api/2026/vendors/resend/otp` if needed.
5. Wait for Admin approval.
6. Login only after the account passes authentication/status rules.

## Registration fee

A registration-fee payment or fee-waiver workflow is not implemented in the inspected code. Do not enter QR, pay fee, or waiver steps as platform features.
