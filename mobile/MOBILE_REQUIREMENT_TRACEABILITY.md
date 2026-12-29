# Bharat HealthConnect Mobile — Comprehensive Deliverable & Traceability Index (`mobile/MOBILE_REQUIREMENT_TRACEABILITY.md`)

**Date:** 2026-12-29 · **Firebase Target:** `healthconnect-2773d` (`default` DB) · **App ID:** `com.bharathealthconnect.app`

---

## 1. Consolidated Mapping to Phase 39 Deliverable Topics

| Topic Area | Authoritative File(s) |
|---|---|
| **Audit & Status** | [`../MOBILE_PROJECT_AUDIT.md`](../MOBILE_PROJECT_AUDIT.md), [`MOBILE_IMPLEMENTATION_STATUS.md`](MOBILE_IMPLEMENTATION_STATUS.md), [`MOBILE_FEATURES.md`](MOBILE_FEATURES.md) |
| **Architecture & API** | [`MOBILE_ARCHITECTURE.md`](MOBILE_ARCHITECTURE.md), [`MOBILE_API_INTEGRATION.md`](MOBILE_API_INTEGRATION.md), [`MOBILE_ROLE_MATRIX.md`](MOBILE_ROLE_MATRIX.md) |
| **Firebase Integration** | [`../FIREBASE_CONFIGURATION_GUIDE.md`](../FIREBASE_CONFIGURATION_GUIDE.md), [`services/firebase/firebaseClient.ts`](services/firebase/firebaseClient.ts) |
| **Offline, Notifications & Sync** | [`MOBILE_OFFLINE_GUIDE.md`](MOBILE_OFFLINE_GUIDE.md), [`database/sqlite.ts`](database/sqlite.ts), [`services/sync/syncEngine.ts`](services/sync/syncEngine.ts), [`services/notifications/notificationService.ts`](services/notifications/notificationService.ts) |
| **Multi-Agent AI & MedVision** | [`app/assistant/index.tsx`](app/assistant/index.tsx), [`app/medvision/index.tsx`](app/medvision/index.tsx), [`app/settings/offline-models.tsx`](app/settings/offline-models.tsx) |
| **Rural PHC, Maternal, MMU, Specialist, GIS & Surveillance** | [`RURAL_AND_PUBLIC_HEALTH_MODULES.md`](RURAL_AND_PUBLIC_HEALTH_MODULES.md) |
| **Security, Accessibility & Privacy** | [`MOBILE_SECURITY_AUDIT.md`](MOBILE_SECURITY_AUDIT.md), [`locales/i18n.ts`](locales/i18n.ts), [`components/ui/ThemePrimitives.tsx`](components/ui/ThemePrimitives.tsx) |
| **Testing, Builds & Deployment** | [`MOBILE_TEST_REPORT.md`](MOBILE_TEST_REPORT.md), [`DEPLOYMENT_GUIDE.md`](DEPLOYMENT_GUIDE.md), [`README.md`](README.md) |

---

## 2. Architecture Flow Summary

```
React Native Mobile (Expo SDK 53 · com.bharathealthconnect.app)
  ├── Expo Router (29 RBAC Roles · 37 Workspaces + Deep-Link RBAC Guard)
  ├── Expo SecureStore (JWT + Biometric Unlock) & SQLite (48h Opt-In PHR Cache + Idempotent Outbox)
  ├── MobileApiClient (GET In-Flight Dedup · 401/403/409/429/503 Quota Handling · Error Redaction)
  └── Express API (/api/* · /api/v1/*) ──▶ Cloud Firestore (healthconnect-2773d / default)
```
