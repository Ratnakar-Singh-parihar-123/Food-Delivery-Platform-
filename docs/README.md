# FoodMitra documentation

This index documents implementation present in the repository. It is not a feature-completeness promise for external providers or deployments.

## Platform

- [Project overview](./PROJECT_OVERVIEW.md)
- [System architecture](./SYSTEM_ARCHITECTURE.md)
- [Database schema](./DATABASE_SCHEMA.md)
- [Database relationships](./DATABASE_RELATIONSHIPS.md)
- [API documentation](./API_DOCUMENTATION.md)
- [API route reference](./API_REFERENCE.md)
- [Authentication and authorization](./AUTHENTICATION_AND_AUTHORIZATION.md)
- [Security guidelines](./SECURITY_GUIDELINES.md)
- [Environment variables](./ENVIRONMENT_VARIABLES.md)
- [Installation and setup](./INSTALLATION_AND_SETUP.md)
- [Deployment guide](./DEPLOYMENT_GUIDE.md)
- [Changelog](./CHANGELOG.md)

## Existing implementation guides

- [Project architecture](./PROJECT_ARCHITECTURE.md)
- [Vendor web panel](./VENDOR_WEB_PANEL.md)
- [Vendor mobile app](./VENDOR_MOBILE_APP.md)
- [Admin panel](./ADMIN_PANEL.md)
- [Customer guide](./CUSTOMER_GUIDE.md)
- [Vendor guide](./VENDOR_GUIDE.md)
- [COD workflow](./RIDER_COD_WORKFLOW.md)
- [Payment flows](./PAYMENT_AND_FINANCIAL_FLOWS.md)
- [Vendor settlements](./VENDOR_SETTLEMENTS.md)
- [Booking flows](./BOOKING_FLOWS.md)
- [Setup and deployment](./SETUP_AND_DEPLOYMENT.md)
- [Testing and known issues](./TESTING_AND_KNOWN_ISSUES.md)

## Admin

- [Admin panel guide](./admin/ADMIN_PANEL_GUIDE.md)
- [Vendor management](./admin/VENDOR_MANAGEMENT.md)
- [Registration fee management](./admin/REGISTRATION_FEE_MANAGEMENT.md)
- [Service area management](./admin/SERVICE_AREA_MANAGEMENT.md)
- [COD reconciliation](./admin/COD_RECONCILIATION.md)
- [Vendor settlements](./admin/VENDOR_SETTLEMENTS.md)
- [Audit logs](./admin/AUDIT_LOGS.md)
- [Reports and analytics](./admin/REPORTS_AND_ANALYTICS.md)

## Vendor

- [Vendor panel guide](./vendor/VENDOR_PANEL_GUIDE.md)
- [Vendor registration](./vendor/VENDOR_REGISTRATION.md)
- [Vendor payment guide](./vendor/VENDOR_PAYMENT_GUIDE.md)
- [Online/offline management](./vendor/ONLINE_OFFLINE_MANAGEMENT.md)
- [Gallery and image uploads](./vendor/GALLERY_AND_IMAGE_UPLOADS.md)
- [Service area guide](./vendor/SERVICE_AREA_GUIDE.md)
- [Bakery packages](./vendor/BAKERY_PACKAGES.md)
- [Booking management](./vendor/BOOKING_MANAGEMENT.md)

## Rider

- [Rider COD collection](./rider/RIDER_COD_COLLECTION.md)
- [Cash handover workflow](./rider/CASH_HANDOVER_WORKFLOW.md)
- [Rider financial ledger](./rider/RIDER_FINANCIAL_LEDGER.md)

## Finance

- [Financial architecture](./finance/FINANCIAL_ARCHITECTURE.md)
- [COD ledger](./finance/COD_LEDGER.md)
- [Payment flow](./finance/PAYMENT_FLOW.md)
- [Commission calculation](./finance/COMMISSION_CALCULATION.md)
- [Vendor payable calculation](./finance/VENDOR_PAYABLE_CALCULATION.md)
- [Reconciliation rules](./finance/RECONCILIATION_RULES.md)
- [Refund and reversal workflow](./finance/REFUND_AND_REVERSAL_WORKFLOW.md)

## Workflows

- [Vendor registration flow](./workflows/VENDOR_REGISTRATION_FLOW.md)
- [Order lifecycle](./workflows/ORDER_LIFECYCLE.md)
- [Bakery and celebration booking flow](./workflows/BAKERY_BOOKING_FLOW.md)
- [COD cash flow](./workflows/COD_CASH_FLOW.md)
- [Serviceability flow](./workflows/SERVICEABILITY_FLOW.md)
- [Image upload flow](./workflows/IMAGE_UPLOAD_FLOW.md)

## Testing

- [Testing strategy](./testing/TESTING_STRATEGY.md)
- [Test cases](./testing/TEST_CASES.md)
- [API testing](./testing/API_TESTING.md)
- [Financial testing](./testing/FINANCIAL_TESTING.md)
- [Security testing](./testing/SECURITY_TESTING.md)
- [Regression testing](./testing/REGRESSION_TESTING.md)
- [Implementation status](./testing/IMPLEMENTATION_STATUS.md)
- [Post-implementation audit](./testing/POST_IMPLEMENTATION_AUDIT.md)
- [Final UI implementation matrix](./testing/FINAL_UI_IMPLEMENTATION_MATRIX.md)
- [Production readiness audit](./production-readiness/FINAL_AUDIT_REPORT.md)
- [Financial reconciliation report](./production-readiness/FINANCIAL_RECONCILIATION.md)
- [Security audit](./production-readiness/SECURITY_AUDIT.md)
- [Release checklist](./production-readiness/RELEASE_CHECKLIST.md)
- [Known limitations](./production-readiness/KNOWN_LIMITATIONS.md)

## Verification principles

- No secret or private key belongs in documentation.
- No live provider result is inferred from code or mocks.
- No unimplemented registration-fee or waiver workflow is described as available.
- Source route/model files remain authoritative when implementation changes.
