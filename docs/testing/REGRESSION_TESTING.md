# Regression testing

Before release:

1. Run `cd server && npm test`.
2. Build `web-panel/` with `npm run build`.
3. Build or launch each changed React Native app.
4. Re-run route authorization and financial tests after middleware/config changes.
5. Re-run upload tests after storage middleware changes.
6. Verify API mounts and migration scripts after model changes.
7. Reconcile this document and API/database docs with source diffs.

Provider/device tests remain separate from repository regressions.
