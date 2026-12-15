# Release checklist

## Blockers

- [ ] Rotate all previously exposed database, JWT, Razorpay, webhook, Firebase, SMTP/Twilio and provider credentials.
- [ ] Configure staging environment secrets outside source control.
- [ ] Provision MongoDB replica set and run `eventSettlement.integration.test.js`.
- [ ] Create and restore-test MongoDB backups.
- [ ] Configure Razorpay test/production webhooks and verify registration fee, refund and transfer behavior.
- [ ] Enable and verify Razorpay Route only after merchant activation.
- [ ] Configure durable upload object storage and restore test.
- [ ] Configure Redis and validate cache bypass after Redis failure.
- [ ] Configure Firebase push credentials and test device delivery.
- [ ] Restrict Google Maps API keys by app/bundle/package and API.
- [ ] Add production `/ready` health check to deployment and load balancer.
- [ ] Verify HTTPS, CORS origins, cookie settings and domain names.
- [ ] Generate Android release signing; do not commit keystores.
- [ ] Generate iOS `.xcodeproj`/`.xcworkspace` and perform a real build.
- [ ] Complete physical Android/device test matrix.
- [ ] Complete iOS device/simulator test if Apple tooling/signing is available.
- [ ] Prepare rollback, migration and feature-disable procedures.

## Verified in this audit

- [x] Backend test suite
- [x] Web test suite and production build
- [x] Vendor Jest suite
- [x] Customer Jest suite
- [x] Rider Jest suite
- [x] Customer, Vendor and Rider Android debug APK assembly
- [x] Documentation relative-link verification
- [x] Registration fee provider-state unit regression
- [x] COD remittance and vendor COD unit regressions
- [x] Event cancellation model regression
- [x] Webhook duplicate lifecycle regression

## Deployment commands

```bash
cd server && npm test
cd server && npm start
cd web-panel && npm run build
cd customerApp/android && ./gradlew assembleRelease
cd vendorApp/android && ./gradlew assembleRelease
cd riderApp/android && ./gradlew assembleRelease
```
