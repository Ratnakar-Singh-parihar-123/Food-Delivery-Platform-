# MongoDB Test Setup

Use only an isolated local test database or replica set. Do not point tests at production.

Recommended variables:
- `MONGODB_TEST_URI=mongodb://127.0.0.1:27017/foodmitra_test`
- `MONGODB_REPLICA_URI=mongodb://127.0.0.1:27017/foodmitra_test?replicaSet=rs0`

The existing `eventSettlement.integration.test.js` requires `MONGODB_REPLICA_URI`. The main test suite is composed of contract/model tests and does not intentionally mutate production data.

Before running:
1. Start an isolated MongoDB instance.
2. Set only test variables.
3. Run `cd server && npm test`.
4. Run `cd server && node tests/eventSettlement.integration.test.js` only with a disposable replica-set database.

## Phase 13.2 automated isolated runner

Run:

```bash
cd server
npm run test:isolated
```

The runner starts `mongodb-memory-server` with a single-node replica set, uses database name `foodmitra_test_phase132`, drops and recreates the test database, runs the complete backend suite, runs the event settlement replica-set integration test, drops the database again and stops the server.
