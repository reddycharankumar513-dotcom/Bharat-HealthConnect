# Bharat HealthConnect — Functional Demo Accounts Guide (`DEMO_ACCOUNTS_GUIDE.md`)

> [!NOTE]
> All accounts listed below are **fictional demonstration accounts** populated safely by `npm run seed:all` (`server/src/seeds/users.seed.ts`, `doctors.seed.ts`, `patients.seed.ts`, `suppliers.seed.ts`). Never use real patient information or real payment methods.

**Default Demonstration Password:** `Demo@1234`  
**Login Portal:** `https://bharat-healthconnect.vercel.app/login` (or quick role switcher at `/roles`)

---

## Mandatory Role Portals

| # | Portal / Role | Role Code | Email Identifier | Portal Route | Verified Database Entity |
|---|---|---|---|---|---|
| 1 | **Central Administrator** | `CENTRAL_ADMIN` | `admin@bharathealth.in` | `/admin` | `org-bhc-network` + Phase-2 Verification + Audit Logs |
| 2 | **Hospital Administrator** | `HOSPITAL_ADMIN` | `hospital@aiims-hyd.in` | `/hospital` | AIIMS Hyderabad Demo (`hosp-aims-hyd`) |
| 3 | **Doctor** | `DOCTOR` | `doctor@bharathealth.in` | `/doctor` | Dr. Arvind Swaminathan (Cardiology, `hosp-aims-hyd`) |
| 4 | **Hospital Staff** | `HOSPITAL_STAFF` | `staff@aiims-hyd.in` | `/staff/dashboard` | Outpatient Check-in & Triage (`hosp-aims-hyd`) |
| 5 | **Patient** | `PATIENT` | `patient@bharathealth.in` | `/patient` | Charan Kumar Reddy (`BHC-PAT-000001`) |
| 6 | **Pharmacist** | `PHARMACIST` | `pharmacy@bharathealth.in` | `/pharmacy` | Sanjeevani JanAushadhi Demo (`seed-pharm-001`) |
| 7 | **Laboratory Administrator** | `LAB_ADMIN` | `laboratory@bharathealth.in` | `/laboratory` | Vijaya Central NABL Demo Diagnostics (`seed-lab-001`) |
| 8 | **Laboratory Technician** | `LAB_STAFF` | `tech@bharathealth.in` | `/laboratory/samples` | Phlebotomy & Report Upload Desk (`seed-lab-001`) |
| 9 | **Medical Supplier** | `SUPPLIER` | `supplier@bharathealth.in` | `/supplier` | Bharat MedLogistics Demo Wholesale (`seed-sup-001`) |

## Additional Supported Ecosystem Roles (Same Password `Demo@1234`)

- **Receptionist** (`HOSPITAL_RECEPTIONIST`): `receptionist@aiims-hyd.in` (`/receptionist`)
- **Nurse** (`NURSE`): `nurse@aiims-hyd.in` (`/nurse`)
- **Pharmacy Admin** (`PHARMACY_ADMIN`): `pharmacy.admin@bharathealth.in` (`/pharmacy/admin`)
- **Ambulance Operator** (`AMBULANCE_OPERATOR`): `ambulance@bharathealth.in` (`/ambulance`)
- **Blood Bank Admin** (`BLOOD_BANK_ADMIN`): `bloodbank@bharathealth.in` (`/blood-bank`)
- **Insurance TPA Admin** (`INSURANCE_ADMIN`): `insurance@bharathealth.in` (`/insurance`)
- **Additional Patient (`en`/`te`/`hi`)**: `meera.sharma@bharathealth.in` & `demo.patient.03@bharathealth.in` .. `demo.patient.50@bharathealth.in`
- **Additional Specialists (20 Categories)**: `dr.ananya@bharathealth.in`, `dr.vikram@bharathealth.in`, `dr.meera@bharathealth.in`, `dr.rajiv@bharathealth.in`, `demo.doctor.06@bharathealth.in` .. `demo.doctor.40@bharathealth.in`
