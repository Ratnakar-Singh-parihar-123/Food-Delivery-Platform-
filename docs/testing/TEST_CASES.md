# Test cases

| Test ID | Feature | Automated test | Status |
|---|---|---|---|
| TC-001 | Order lifecycle | `server/tests/orderLifecycle.test.js` | Automated suite entry; result only recorded after current run |
| TC-002 | Payment signature | `server/tests/paymentSignature.test.js` | Automated suite entry |
| TC-003 | Webhook signature/lifecycle | `webhookSignature.test.js`, `webhookLifecycle.test.js` | Automated suite entry |
| TC-004 | Rider COD finance | `riderCodFinancial.test.js` | Automated suite entry |
| TC-005 | Vendor settlement | `vendorSettlement.test.js` | Automated suite entry |
| TC-006 | Financial configuration | `financialConfiguration.test.js` | Automated suite entry |
| TC-007 | Vendor route authorization | `vendorRouteAuthorization.test.js` | Automated suite entry |
| TC-008 | Gallery moderation | `vendorGalleryModeration.test.js` | Automated suite entry |
| TC-009 | Event settlement | `eventSettlement.test.js`, `eventSettlement.integration.test.js` | Unit entry; integration conditional |
| TC-010 | Room reservation | `roomReservation.test.js` | Automated suite entry |
| TC-011 | Live Razorpay capture/Route transfer | Not present | Not executed/provider required |
| TC-012 | Android physical device delivery | Not present | Manual pending |
| TC-013 | Production upload persistence | Not present | Pending deployment verification |

Actual pass/fail values are maintained in [implementation status](./IMPLEMENTATION_STATUS.md).
