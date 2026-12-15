# Security testing

Relevant tests:

- `backendAuditSecurity.test.js`
- `socketAuth.test.js`
- `vendorAuthSessions.test.js`
- `vendorRouteAuthorization.test.js`
- `paymentSignature.test.js`
- `webhookSignature.test.js`
- `uploadPaths.test.js`
- `bankAccountEncryption.test.js`

Manual checks should verify CORS allowlist, secret absence, role denial, file MIME/size denial, registration document access, raw webhook body validation, and production stack suppression.
