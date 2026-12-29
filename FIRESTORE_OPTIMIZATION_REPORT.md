# Bharat HealthConnect — Firestore Quota Optimization Report (`FIRESTORE_OPTIMIZATION_REPORT.md`)

**Target Database:** `healthconnect-2773d` / `default` (`freeTier: true`)  
**Date:** 2026-12-28

---

## 1. Safeguards Verified & Preserved in `server/src/db.ts` & Middleware

- **Request-Scoped Cache & Deduplication:** Uses `AsyncLocalStorage` (`requestCacheAls`) to cache `docs`, `collections`, and deduplicate concurrent `inFlight` / `docInFlight` / `queryInFlight` reads within each request lifecycle.
- **Static Catalog Caching:** Non-sensitive catalog collections (`medicalCategories`, `diagnosticTests`, `medicines`, `hospitals`, `states`, `districts`, `mandals`, `villages`) use bounded TTL caching to prevent repeated collection scans.
- **Direct Lookups & Indexed Queries:** Queries prioritize `.doc(id)` lookups and indexed `.where()` constraints rather than full collection scans.
- **Graceful Quota & Transient Failure Handling:** `withFirestoreBackoff` handles transient failures with bounded exponential backoff, and Firestore quota errors (`code === 8` / `RESOURCE_EXHAUSTED`) map cleanly to HTTP `503` (`DATABASE_QUOTA_EXCEEDED`) instead of leaking stack traces or silently swapping production to volatile memory.
- **Telemetry Visibility:** `getGlobalDbMetrics()` and `getDbRequestMetrics()` report live `firestoreReads`, `firestoreWrites`, `cacheHits`, and `queriesExecuted` on `/api/health`.

---

## 2. Migration-Specific Optimizations Applied

1. **Bounded Aggregation Verification (`server/src/scripts/migrateFirebase.ts`):** Uses Firestore `.count().get()` aggregation in parallel batches of 12 collections (consuming 1 index aggregation unit per collection rather than downloading all documents) to verify `91` collections (~`4,634` documents) with minimal quota impact.
2. **Sanitized Paginated Backup Utility (`npm --prefix server run firebase:backup`):** Uses cursor-based pagination (`orderBy('__name__').limit(250).startAfter(lastDoc)`) instead of unbounded `.get()` reads.
3. **Expanded Composite Indexes (`firestore.indexes.json`):** Added 10 composite indexes covering `ruralHealthcareRequests`, `healthcareAlerts`, `serviceFeedback`, `grievances`, `maternalProfiles`, `mobileMedicalUnits`, `medicalCamps`, `specialistReferrals`, `publicHealthEvents`, and `publicHealthSignals`.
