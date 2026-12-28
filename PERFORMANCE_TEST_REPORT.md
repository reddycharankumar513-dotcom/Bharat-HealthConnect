# Bharat HealthConnect — Performance & Reliability Test Report (`PERFORMANCE_TEST_REPORT.md`)

- **Frontend Vite Bundle (`npm run build`):** `tsc -b && vite build` transformed `3153` modules cleanly in `5.50s` with lazy-loaded module chunks (`12.88 kB`–`20.83 kB` uncompressed for the 5 new dashboards) so landing route `/` stays isolated from advanced module code.
- **Backend `/index` Root Fast-Path ([`server/src/index.ts`](file:///d:/Projects/health%20care/server/src/index.ts)):** Added explicit `GET ['/', '/index']` fast response and bypassed `ensureFirestoreSeeded()` on `/`, `/index`, and `/api/health`, eliminating serverless cold-start Firestore scan hangs when probes hit `/`.
- **Static Catalog Caching (`server/src/db.ts`):** Added GIS, MMU, specialist, accessibility, and surveillance baseline collections to `STATIC_CATALOG_COLLECTIONS` (30s TTL + write invalidation + AsyncLocalStorage request deduplication).
- **Automated Test Execution Time (`NODE_ENV=test`):** Full 63-test server backend suite completed in `18.26s` (`advancedRural.test.ts` completed in `2.00s`); Vitest frontend suite (7 tests) completed in `1.66s`.
