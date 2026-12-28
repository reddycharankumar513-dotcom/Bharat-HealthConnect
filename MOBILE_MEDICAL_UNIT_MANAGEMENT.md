# Bharat HealthConnect — Mobile Medical Unit Management (`MOBILE_MEDICAL_UNIT_MANAGEMENT.md`)

Implemented in [`server/src/services/mobileUnitService.ts`](file:///d:/Projects/health%20care/server/src/services/mobileUnitService.ts), [`server/src/routes/mobileUnits.routes.ts`](file:///d:/Projects/health%20care/server/src/routes/mobileUnits.routes.ts), and [`src/pages/advanced/MobileMedicalUnitPage.tsx`](file:///d:/Projects/health%20care/src/pages/advanced/MobileMedicalUnitPage.tsx) (`/mobile-medical-units`).

## 1. Key Capabilities
- **Verified Synthetic MMU Fleet Registry (`BHC-MMU-YYYYMMDD-NNNNNN`):** Tracks registration numbers (`SIM-*` marked synthetic), operating organization, driver/team rosters, equipment, and operational availability without registering fictional vehicles as live government fleets.
- **Village Healthcare Camp Scheduling (`BHC-CMP-YYYYMMDD-NNNNNN`):** Schedules/reschedules underserved village camps with multilingual citizen notices (`inApp: 'DELIVERED'`, `sms`/`fcm` marked `'NOT_CONFIGURED'` unless external keys exist).
- **Route Optimization & Duty-Hour Tracking:** Multi-stop nearest-neighbor route builder (`HAVERSINE_ROAD_FACTOR_1.28` or Google Maps when keyed) clearly marking `etaType: 'ESTIMATED'` vs `confirmedArrivalAt`. `POST /api/v1/mobile-units/:id/location` rejects location tracking outside active shift (`activeDutyShift: false` -> `HTTP 403`).
- **Transactional Camp Visits & Inventory:** `POST /api/v1/medical-camps/:id/visits` issues queue token (`MMU-*`), atomically decrements batch inventory inside Firestore transactions (blocking expired batches and negative stock with `HTTP 400`), triggers `MMU_MEDICINE_SHORTAGE` low-stock alerts, and deduplicates offline visits via `clientOfflineId`.
- **Government Reporting Honesty:** Dashboard summaries explicitly report `incompleteReportingCamps` when closed camps lack visit logs.
