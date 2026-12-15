# Registration fee management

## Implementation status

Vendor registration fee configuration and provider-verified payment records are implemented for the backend:

- Effective-dated global enable/disable and amount configuration
- QR URL and UPI details
- Supported payment methods
- Per-vendor exemptions
- Razorpay signature-verified registration payments
- Payment history and audit logs
- Approval gate for pending fee-paying vendors

Manual UPI screenshots are not accepted as verification. A fee becomes provider-verified only after Razorpay signature verification.

## Current registration behavior

Vendor registration accepts profile/business/document data, generates OTP verification, and creates a pending or approval-gated account according to the implemented vendor status. It does not collect a registration fee through the current API.

## Do not document as available

Do not use the UI or operations manual to claim that:

- Admin can enable or disable registration fees.
- Admin can upload/configure a QR payment method.
- Admin can waive an individual vendor fee.
- Payment updates vendor fee status.

See [vendor registration flow](../workflows/VENDOR_REGISTRATION_FLOW.md).
