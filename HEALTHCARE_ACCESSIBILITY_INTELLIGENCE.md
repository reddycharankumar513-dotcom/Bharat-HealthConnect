# Bharat HealthConnect — Healthcare Accessibility Intelligence (`HEALTHCARE_ACCESSIBILITY_INTELLIGENCE.md`)

Implemented in [`server/src/services/accessibilityIntelligenceService.ts`](file:///d:/Projects/health%20care/server/src/services/accessibilityIntelligenceService.ts), [`server/src/routes/accessibility.routes.ts`](file:///d:/Projects/health%20care/server/src/routes/accessibility.routes.ts), [`server/scripts/spatial_clustering.py`](file:///d:/Projects/health%20care/server/scripts/spatial_clustering.py), and [`src/pages/advanced/HealthcareAccessibilityPage.tsx`](file:///d:/Projects/health%20care/src/pages/advanced/HealthcareAccessibilityPage.tsx) (`/healthcare-accessibility`).

## 1. Accessibility Model & Governance
- **Straight-Line vs Road Travel:** Computes both Haversine straight-line km and road-estimated distance (`x1.28` road factor, or Google Maps assisted when `GOOGLE_MAPS_SERVER_API_KEY` is configured).
- **Configurable Accessibility Index (`0-100`):** Default provisional engineering weights (`Travel 30%`, `Service Availability 25%`, `Workforce 20%`, `Emergency 15%`, `Diagnostics & Medicines 10%`) can be adjusted by authorized public health reviewers via `POST /api/v1/accessibility/analysis`.
- **Incomplete-Data Refusal:** Villages missing coordinates, facilities, or population estimates return `isComplete: false` and `overallIndex: null` instead of fabricating values.
- **Gap Detection & Resource Planning:** Flags `NO_NEARBY_PHC`, `EXCESSIVE_TRAVEL_TIME`, `INSUFFICIENT_STAFFING`, `DELAYED_EMERGENCY_COVERAGE`, and `INSUFFICIENT_DIAGNOSTICS`; creates `resourceAllocationRecommendations` marked `PENDING_GOVT_REVIEW` with assumptions and uncertainty disclosures.
- **Exports & Privacy:** Exports to CSV, Excel CSV (BOM), and PDF (`GET /api/v1/accessibility/export?format=...`) with zero individual patient home coordinates exposed.
