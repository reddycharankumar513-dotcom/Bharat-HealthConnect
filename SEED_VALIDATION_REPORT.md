# Bharat HealthConnect — Seed Validation Report (`SEED_VALIDATION_REPORT.md`)

**Executed Command:** `npm run seed:validate` & `npm run seed:status`  
**Target Database:** `CLOUD_FIRESTORE_LIVE` (`ai-studio-e558d172-4a1d-4adc-b601-616d44a2dcdb`)  
**Timestamp:** `2026-12-19T13:12:32.085Z`  
**Overall Validation Result:** **`allPassed: true`** (`15 / 15` integrity checks passed)

---

## Live Validation Summary

- **Idempotent Repeat Execution (`npm run seed:all`):** `created=1, updated=0, skipped=4449, failed=0` (`32,130 ms`)
- **Zero Duplicate Creation:** Deterministic IDs + unique field lookup preserved all pre-existing valid Cloud Firestore documents while backfilling/seeding missing synthetic fixtures.
- **Cached Dashboard Summary Document:** `dashboardSummaries/summary-central-admin` persisted cleanly (`updatedAt: 2026-12-19T13:12:30.879Z`).

### Collection Counts Verified Live in Cloud Firestore

| Collection Metric | Live Count | Collection Metric | Live Count |
|---|---|---|---|
| `users` | 127 | `patients` | 50 |
| `hospitals` | 10 | `departments` | 142 |
| `medicalCategories` | 20 | `doctors` | 55 |
| `appointments` | 162 | `consultations` | 102 |
| `prescriptions` | 102 | `pharmacies` | 17 |
| `medicines` | 105 | `inventories` | 115 |
| `batches` | 255 | `labs` | 11 |
| `diagnosticRequests` | 103 | `diagnosticReports` | 72 |
| `suppliers` | 10 | `purchaseOrders` | 40 |
| `shipments` | 25 | `beds` | 105 |
| `admissions` | 35 | `ambulances` | 19 |
| `emergencyRequests` | 20 | `invoices` | 168 |
| `notifications` | 212 | `consents` | 30 |

All **15/15** foreign-key and active-bed-allocation uniqueness checks returned `brokenCount: 0` (`passed: true`).
