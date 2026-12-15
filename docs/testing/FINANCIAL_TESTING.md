# Financial testing

Automated coverage files include:

- `checkoutAndPayments.test.js`
- `financialConfiguration.test.js`
- `riderCodFinancial.test.js`
- `vendorSettlement.test.js`
- `adminFinanceCentre.test.js`
- `eventSettlement.test.js`
- `eventSettlement.integration.test.js`
- `roomReservation.test.js`
- `bankAccountEncryption.test.js`
- `receivingAccounts.test.js`

Required assertions:

- Paise totals remain integer and no float drift changes the payable.
- Commission snapshot survives later configuration changes.
- Duplicate ledger entries are not created.
- Partial COD handover only releases submitted amount.
- Settlement cannot process before delivery.
- Route settlement cannot process if disabled or linked account is unverified.
- Ambiguous provider transfer remains processing until reconciliation.
