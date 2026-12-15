# Admin Financial Reconciliation Audit

## Automated evidence

The backend test suite passed:

- Checkout and payment calculations.
- Razorpay signature and webhook validation logic.
- Refund and settlement logic.
- Financial configuration and paise handling.
- Vendor settlement tests.
- Rider COD financial tests.
- Vendor COD reconciliation tests.
- Registration fee tests.
- Admin finance-centre tests.
- Bank-account encryption and masking tests.
- Platform receiving-account tests.

## Dashboard financial correction

The Admin dashboard now presents backend values for gross order value and platform revenue. It no longer displays a randomized prior-week result or estimates payment/customer/hourly distributions.

Gross order value, commissions, delivery charges, registration fees, refunds, vendor payable, rider payable, and COD custody remain separate concepts and must be interpreted from their backend models and reports.

## Live financial blockers

- No live Razorpay payment, capture, refund, transfer, or webhook movement was executed.
- No live settlement or payout was created.
- No real COD handover was reconciled.
- No production MongoDB financial records were modified.
