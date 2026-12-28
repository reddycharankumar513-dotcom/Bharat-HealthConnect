# Bharat HealthConnect — Data Privacy & Access Control Report (`DATA_PRIVACY_REPORT.md`)

- **Maternal & Child PHI Protection:** `canAccessMaternalOrChildRecord` restricts individual maternal and child records to the assigned care team (`PHC_MEDICAL_OFFICER`, `CHC_MEDICAL_OFFICER`, `ASHA_WORKER`, `ANM_WORKER`, `DOCTOR`, `NURSE`) within their jurisdiction, or the consented beneficiary/guardian (`HTTP 403` for oversight government roles like `DISTRICT_MHO`, verified in [`advancedRural.test.ts`](file:///d:/Projects/health%20care/server/src/tests/advancedRural.test.ts)).
- **Small-Group Suppression (`< 3` Cases):** Both `getMaternalGovernmentSummary` (village coverage) and `getSurveillanceOverview` (mandal breakdown) suppress counts below `3` (`suppressedSmallGroup: true`, `null` count) to prevent re-identification.
- **Zero Patient Home Plots on GIS Maps:** [`accessibility.routes.ts`](file:///d:/Projects/health%20care/server/src/routes/accessibility.routes.ts) plots settlement centroids and facility coordinates only, never individual home coordinates.
- **MMU Duty-Hour Location Guard:** `POST /api/v1/mobile-units/:id/location` enforces `activeDutyShift === true` (`HTTP 403` outside working periods).
- **Mandatory Patient Consent for Referrals:** Specialist acceptance (`POST /api/v1/specialist-referrals/:id/accept`) returns `HTTP 403` if `consentGranted !== true`.
