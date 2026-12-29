# Bharat HealthConnect Mobile — 29-Role Matrix & Navigation (`mobile/MOBILE_ROLE_MATRIX.md`)

**Deep-Link Guard:** `canRoleAccessRouteGroup(role, segment)` in [`types/index.ts`](types/index.ts) enforced inside [`app/_layout.tsx`](app/_layout.tsx).

| Backend Role (`ALL_ROLES`) | Primary Entry Route | Allowed Workspace Groups |
|---|---|---|
| `PATIENT` | `/(patient)/home` | `(patient)`, `(community-health)`, `(specialist)`, `(mobile-medical-unit)`, `(emergency)`, `assistant`, `medvision`, `notifications` |
| `DOCTOR` | `/(doctor)/dashboard` | `(doctor)`, `(specialist)`, `(community-health)`, `(mobile-medical-unit)`, `(hospital)`, `(emergency)` |
| `HOSPITAL_ADMIN` | `/(hospital)/dashboard` | `(hospital)`, `(emergency)`, `(admin)` |
| `HOSPITAL_RECEPTIONIST` | `/(hospital)/reception` | `(hospital)`, `(emergency)` |
| `NURSE` | `/(hospital)/nursing` | `(hospital)`, `(community-health)`, `(mobile-medical-unit)`, `(emergency)` |
| `HOSPITAL_STAFF` | `/(hospital)/ipd-beds` | `(hospital)`, `(mobile-medical-unit)`, `(emergency)` |
| `PHARMACIST` | `/(pharmacy)/dashboard` | `(pharmacy)`, `(mobile-medical-unit)` |
| `PHARMACY_ADMIN` | `/(pharmacy)/dashboard` | `(pharmacy)`, `(admin)` |
| `LAB_ADMIN` | `/(laboratory)/dashboard` | `(laboratory)`, `(admin)` |
| `LAB_STAFF` | `/(laboratory)/dashboard` | `(laboratory)`, `(mobile-medical-unit)` |
| `SUPPLIER` | `/(pharmacy)/supplier` | `(pharmacy)`, `(hospital)` |
| `AMBULANCE_OPERATOR` | `/(emergency)/ambulance` | `(emergency)` |
| `BLOOD_BANK_ADMIN` | `/(hospital)/blood-bank` | `(hospital)` |
| `INSURANCE_ADMIN` | `/(hospital)/insurance` | `(hospital)` |
| `CENTRAL_ADMIN` | `/(admin)/dashboard` | All platform & audit workspaces (clinical PHI still gated by backend consent) |
| `NATIONAL_HEALTH_ADMIN`, `STATE_HEALTH_ADMIN`, `DISTRICT_MHO`, `DISTRICT_HEALTH_ADMIN`, `MANDAL_HEALTH_OFFICER`, `GOVT_PHARMACY_ADMIN`, `GOVT_HEALTHCARE_AUDITOR` | `/(government)/overview` | `(government)` (jurisdiction-scoped aggregated statistics; HTTP 403 on patient PHI) |
| `PUBLIC_HEALTH_OFFICER` | `/(government)/alerts` | `(government)` |
| `GOVT_GRIEVANCE_OFFICER` | `/(government)/grievances` | `(government)` |
| `EMERGENCY_COORDINATION_OFFICER` | `/(emergency)/control-room` | `(emergency)`, `(government)` |
| `PHC_MEDICAL_OFFICER`, `CHC_MEDICAL_OFFICER` | `/(community-health)/phc` | `(community-health)`, `(specialist)`, `(mobile-medical-unit)` |
| `ASHA_WORKER`, `ANM_WORKER` | `/(community-health)/asha` | `(community-health)`, `(mobile-medical-unit)` |
