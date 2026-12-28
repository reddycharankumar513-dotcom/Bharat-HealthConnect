# Bharat HealthConnect — Real-Time Event & Alert Architecture (`REALTIME_EVENT_ARCHITECTURE.md`)

Implemented in [`server/src/services/governmentEventService.ts`](file:///d:/Projects/health%20care/server/src/services/governmentEventService.ts) and [`src/components/common/ModuleOperationalStrip.tsx`](file:///d:/Projects/health%20care/src/components/common/ModuleOperationalStrip.tsx).

- **Event-Driven Outbox & Scoped SSE:** All 5 new modules (`MATERNAL_CHILD`, `MOBILE_MEDICAL_UNIT`, `SPECIALIST_CONSULTATION`, `HEALTHCARE_ACCESSIBILITY`, `PUBLIC_HEALTH_SURVEILLANCE`) publish deduplicated `operationalEvent` rows and stream updates across `/api/v1/monitoring/stream`.
- **Unified Alert Deduplication (`createOrDeduplicateAlert`):** Deduplicates active `healthcareAlert` entries via `dedupKey` (`occurrenceCount` increment) across maternal high-risk flags, MMU camp notices, MMU low medicine stock, pending specialist referrals, accessibility gaps, and surveillance signals.
- **PHI Minimization & Delivery Honesty:** Notification previews omit sensitive patient identifiers; in-app SSE records `DELIVERED_IN_APP` while unconfigured SMS/FCM channels report `NOT_CONFIGURED`.
