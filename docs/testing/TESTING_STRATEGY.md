# Testing strategy

## Automated

The server test suite runs standalone Node test files using `npm test`. It does not require a MongoDB replica for most unit tests, but integration tests may require external services.

## Test layers

- Contract/unit tests for money, payment signature, lifecycle, and route authorization.
- Integration tests for event/room settlement and MongoDB-backed flows.
- Security tests for auth, audit, uploads, and webhook signatures.
- Mobile/web build verification.
- Manual device/provider tests for external integrations.

## Evidence

Do not mark a feature passed because code exists. Record pass/fail/blocked in [implementation status](./IMPLEMENTATION_STATUS.md) and link to test files or command output.
