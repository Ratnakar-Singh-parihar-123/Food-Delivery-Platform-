# COD Global and Vendor Controls

Effective COD availability is:

1. Platform COD disabled: unavailable for every vendor.
2. Vendor override disabled: unavailable for that vendor.
3. Vendor override enabled: available only if the platform is enabled.
4. Inherit: use the platform default.

Checkout and multi-vendor order creation enforce the effective result. Existing orders and ledger records are not altered by configuration changes.
