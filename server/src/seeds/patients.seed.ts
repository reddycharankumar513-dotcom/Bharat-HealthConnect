import { SeedContext, seedCollection, syncCounterFloor } from './seedUtils.js';

const FIRST_NAMES = [
  'Charan Kumar', 'Meera', 'Ramesh', 'Sita', 'Kiran', 'Lakshmi', 'Venkatesh', 'Anjali',
  'Surya', 'Padma', 'Ravi', 'Kavitha', 'Mahesh', 'Deepika', 'Suresh', 'Neha',
  'Arjun', 'Pooja', 'Harish', 'Lavanya', 'Prakash', 'Divya', 'Santosh', 'Gayatri',
  'Narasimha',
];

const LAST_NAMES = [
  'Reddy', 'Sharma', 'Naidu', 'Devi', 'Rao', 'Varma', 'Kulkarni', 'Patel',
  'Goud', 'Yadav', 'Murthy', 'Prasad', 'Babu', 'Chowdary', 'Iyer',
];

const BLOOD_GROUPS = ['O+', 'B+', 'A+', 'AB+', 'O-', 'A-', 'B-'];
const CHRONIC_POOL = [
  'Type-2 Diabetes (Synthetic)',
  'Mild Hypertension (Synthetic)',
  'Seasonal Allergic Rhinitis (Synthetic)',
  'Hypothyroidism (Synthetic)',
  'Osteoarthritis Knee (Synthetic)',
  'None recorded',
];
const ALLERGIES_POOL = ['None recorded', 'Penicillin (Demo)', 'Sulfa drugs (Demo)', 'Dust mites (Demo)', 'Pollen (Demo)'];
const CITIES = [
  { city: 'Hyderabad', state: 'Telangana' },
  { city: 'Visakhapatnam', state: 'Andhra Pradesh' },
  { city: 'Vijayawada', state: 'Andhra Pradesh' },
  { city: 'Tirupati', state: 'Andhra Pradesh' },
  { city: 'Guntur', state: 'Andhra Pradesh' },
  { city: 'Bengaluru', state: 'Karnataka' },
  { city: 'Gurugram', state: 'Haryana' },
  { city: 'Mumbai', state: 'Maharashtra' },
];

export async function seedPatients(ctx: SeedContext): Promise<void> {
  const target = ctx.counts.patients;
  const userPayloads: Record<string, any>[] = [];

  for (let i = 0; i < target; i++) {
    const num = i + 1;
    const loc = CITIES[i % CITIES.length];
    const isPrimary = i === 0;
    const isSecond = i === 1;
    const email = isPrimary
      ? 'patient@bharathealth.in'
      : isSecond
        ? 'meera.sharma@bharathealth.in'
        : `demo.patient.${String(num).padStart(2, '0')}@bharathealth.in`;
    const phone = isPrimary
      ? '+91 98765 43210'
      : isSecond
        ? '+91 98765 43211'
        : `+91 97010 ${String(40000 + num).slice(-5)}`;
    const fullName = isPrimary
      ? 'Charan Kumar Reddy'
      : isSecond
        ? 'Meera Sharma'
        : `${FIRST_NAMES[i % FIRST_NAMES.length]} ${LAST_NAMES[(i * 3) % LAST_NAMES.length]} (Demo)`;

    userPayloads.push({
      id: `seed-pat-user-${String(num).padStart(3, '0')}`,
      email,
      phone,
      passwordHash: ctx.defaultPasswordHash,
      fullName,
      role: 'PATIENT',
      status: 'ACTIVE',
      city: loc.city,
      state: loc.state,
      abhaId: `ABHA-DEMO-${2400 + num}-${9000 + num}-${7000 + num}`,
      isSyntheticDemo: true,
    });
  }

  ctx.patientUsers = await seedCollection(ctx, 'Patients', 'user', userPayloads);
  const byEmail = new Map(ctx.patientUsers.map((u) => [u.email, u]));

  const profilePayloads = userPayloads.map((up, idx) => {
    const actualUser = byEmail.get(up.email) || up;
    const num = idx + 1;
    const birthYear = 1962 + (idx % 45);
    const langs = ['en', 'te', 'hi'];
    const prefLang = idx < 2 ? 'en' : langs[idx % 3];
    return {
      id: `seed-pat-${String(num).padStart(3, '0')}`,
      userId: actualUser.id,
      patientCode: `BHC-PAT-${String(num).padStart(6, '0')}`,
      dateOfBirth: `${birthYear}-${String((idx % 12) + 1).padStart(2, '0')}-${String((idx % 28) + 1).padStart(2, '0')}`,
      gender: idx % 2 === 0 ? 'Male' : 'Female',
      bloodGroup: BLOOD_GROUPS[idx % BLOOD_GROUPS.length],
      address: `Plot ${20 + num}, Synthetic Health Colony Sector ${(idx % 9) + 1}, ${up.city}`,
      emergencyContact: `+91 98000 ${String(50000 + num).slice(-5)} (Family Contact - Demo)`,
      preferredLanguage: prefLang,
      allergies: ALLERGIES_POOL[idx % ALLERGIES_POOL.length],
      chronicConditions: CHRONIC_POOL[idx % CHRONIC_POOL.length],
      dependents: JSON.stringify(
        idx % 3 === 0
          ? [
              { id: `dep-${num}-a`, name: `Aarav Demo (${num})`, relation: 'Child', age: 6 + (idx % 8), gender: 'Male' },
              { id: `dep-${num}-b`, name: `Narayana Demo (${num})`, relation: 'Parent', age: 64 + (idx % 10), gender: 'Male' },
            ]
          : []
      ),
      isSyntheticDemo: true,
    };
  });

  ctx.patients = await seedCollection(ctx, 'Patients', 'patientProfile', profilePayloads);

  // Family Member dependents records for cross-module caregivers
  const familyPayloads: Record<string, any>[] = [];
  for (let i = 0; i < Math.min(15, ctx.patients.length); i++) {
    const pat = ctx.patients[i];
    familyPayloads.push({
      id: `fam-dep-${i + 1}`,
      userId: pat.userId,
      fullName: `Ananya Dependent ${i + 1} (Demo)`,
      relationship: i % 2 === 0 ? 'Child' : 'Parent',
      dateOfBirth: i % 2 === 0 ? '2019-06-15' : '1958-03-10',
      gender: 'Female',
      bloodGroup: 'B+',
      allergies: 'None recorded',
      chronicConditions: i % 2 === 0 ? 'None' : 'Borderline Hypertension (Synthetic)',
      isSyntheticDemo: true,
    });
  }
  await seedCollection(ctx, 'Patients', 'familyMember', familyPayloads);
  await syncCounterFloor('PATIENT', 'GLOBAL', Math.max(100, ctx.patients.length + 10));
}
