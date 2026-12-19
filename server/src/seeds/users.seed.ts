import { SeedContext, seedCollection, syncDemoFirebaseAuthAccounts } from './seedUtils.js';
import { ROLE_MATRIX } from '../config/rbac.js';

export async function seedUsersAndRbac(ctx: SeedContext): Promise<void> {
  // 1. Seed core role definitions
  const roleDefs = Object.values(ROLE_MATRIX).map((r) => ({
    id: `role-${r.code.toLowerCase()}`,
    code: r.code,
    name: r.name,
    description: r.description,
    isPrivileged: Boolean(r.isPrivileged),
    isSyntheticDemo: true,
  }));
  await seedCollection(ctx, 'RBAC', 'roleDefinition', roleDefs);

  // 2. Seed Organizations matching regional network
  const orgItems = [
    {
      id: 'org-bhc-network',
      name: 'Bharat HealthConnect Demo Network',
      type: 'GOVERNMENT_NETWORK',
      registrationNumber: 'DEMO-ORG-BHC-001',
      city: 'Hyderabad',
      state: 'Telangana',
      verificationStatus: 'VERIFIED',
      isActive: true,
    },
    {
      id: 'org-ap-andhra-health',
      name: 'Andhra Coastal Multispecialty Demo Trust',
      type: 'PRIVATE_HOSPITAL_GROUP',
      registrationNumber: 'DEMO-ORG-AP-002',
      city: 'Visakhapatnam',
      state: 'Andhra Pradesh',
      verificationStatus: 'VERIFIED',
      isActive: true,
    },
    {
      id: 'org-medlogistics-india',
      name: 'Bharat MedLogistics Demo Wholesale',
      type: 'SUPPLIER_NETWORK',
      registrationNumber: 'DEMO-ORG-SUP-003',
      city: 'Vijayawada',
      state: 'Andhra Pradesh',
      verificationStatus: 'VERIFIED',
      isActive: true,
    },
  ];
  ctx.organizations = await seedCollection(ctx, 'Users & Orgs', 'organization', orgItems);

  // 3. Seed All 9 Mandatory Role Demo Portals + Extended Portals (deterministic IDs, reuse existing emails cleanly)
  const coreAccounts = [
    {
      id: 'seed-user-admin',
      email: 'admin@bharathealth.in',
      phone: '+91 98765 00001',
      passwordHash: ctx.defaultPasswordHash,
      fullName: 'Dr. Rajeshwari Devi (Central Demo Admin)',
      role: 'CENTRAL_ADMIN',
      status: 'ACTIVE',
      city: 'New Delhi',
      state: 'Delhi',
      organizationId: 'org-bhc-network',
    },
    {
      id: 'seed-user-hosp-admin',
      email: 'hospital@aiims-hyd.in',
      phone: '+91 98765 00002',
      passwordHash: ctx.defaultPasswordHash,
      fullName: 'Suresh Verma (Demo Hospital Admin)',
      role: 'HOSPITAL_ADMIN',
      status: 'ACTIVE',
      city: 'Hyderabad',
      state: 'Telangana',
      organizationId: 'org-bhc-network',
    },
    {
      id: 'seed-user-staff',
      email: 'staff@aiims-hyd.in',
      phone: '+91 98765 00003',
      passwordHash: ctx.defaultPasswordHash,
      fullName: 'Priya Sundaram (Demo Hospital Staff)',
      role: 'HOSPITAL_STAFF',
      status: 'ACTIVE',
      city: 'Hyderabad',
      state: 'Telangana',
      organizationId: 'org-bhc-network',
    },
    {
      id: 'seed-user-receptionist',
      email: 'receptionist@aiims-hyd.in',
      phone: '+91 98765 00013',
      passwordHash: ctx.defaultPasswordHash,
      fullName: 'Kiran Deshmukh (Demo Receptionist)',
      role: 'HOSPITAL_RECEPTIONIST',
      status: 'ACTIVE',
      city: 'Hyderabad',
      state: 'Telangana',
      organizationId: 'org-bhc-network',
    },
    {
      id: 'seed-user-nurse',
      email: 'nurse@aiims-hyd.in',
      phone: '+91 98765 00014',
      passwordHash: ctx.defaultPasswordHash,
      fullName: 'Sister Anitha Joseph (Demo Nurse)',
      role: 'NURSE',
      status: 'ACTIVE',
      city: 'Hyderabad',
      state: 'Telangana',
      organizationId: 'org-bhc-network',
    },
    {
      id: 'seed-user-pharmacist',
      email: 'pharmacy@bharathealth.in',
      phone: '+91 98765 00009',
      passwordHash: ctx.defaultPasswordHash,
      fullName: 'Ramesh Agarwal (Demo Pharmacist)',
      role: 'PHARMACIST',
      status: 'ACTIVE',
      city: 'Hyderabad',
      state: 'Telangana',
      organizationId: 'org-bhc-network',
    },
    {
      id: 'seed-user-pharmacy-admin',
      email: 'pharmacy.admin@bharathealth.in',
      phone: '+91 98765 00015',
      passwordHash: ctx.defaultPasswordHash,
      fullName: 'Deepa Krishnan (Demo Pharmacy Admin)',
      role: 'PHARMACY_ADMIN',
      status: 'ACTIVE',
      city: 'Hyderabad',
      state: 'Telangana',
      organizationId: 'org-bhc-network',
    },
    {
      id: 'seed-user-lab-admin',
      email: 'laboratory@bharathealth.in',
      phone: '+91 98765 00010',
      passwordHash: ctx.defaultPasswordHash,
      fullName: 'Dr. Padma Rao (Demo Lab Admin)',
      role: 'LAB_ADMIN',
      status: 'ACTIVE',
      city: 'Hyderabad',
      state: 'Telangana',
      organizationId: 'org-bhc-network',
    },
    {
      id: 'seed-user-lab-tech',
      email: 'tech@bharathealth.in',
      phone: '+91 98765 00011',
      passwordHash: ctx.defaultPasswordHash,
      fullName: 'Venkatesh Murthy (Demo Lab Technician)',
      role: 'LAB_STAFF',
      status: 'ACTIVE',
      city: 'Hyderabad',
      state: 'Telangana',
      organizationId: 'org-bhc-network',
    },
    {
      id: 'seed-user-ambulance',
      email: 'ambulance@bharathealth.in',
      phone: '+91 98765 00012',
      passwordHash: ctx.defaultPasswordHash,
      fullName: 'Raju Yadav (Demo Ambulance Operator)',
      role: 'AMBULANCE_OPERATOR',
      status: 'ACTIVE',
      city: 'Hyderabad',
      state: 'Telangana',
      organizationId: 'org-bhc-network',
    },
    {
      id: 'seed-user-bloodbank',
      email: 'bloodbank@bharathealth.in',
      phone: '+91 98765 00018',
      passwordHash: ctx.defaultPasswordHash,
      fullName: 'Dr. Siddharth Rao (Demo Blood Bank Admin)',
      role: 'BLOOD_BANK_ADMIN',
      status: 'ACTIVE',
      city: 'Hyderabad',
      state: 'Telangana',
      organizationId: 'org-bhc-network',
    },
    {
      id: 'seed-user-insurance',
      email: 'insurance@bharathealth.in',
      phone: '+91 98765 00019',
      passwordHash: ctx.defaultPasswordHash,
      fullName: 'Nandini Kulkarni (Demo Insurance TPA)',
      role: 'INSURANCE_ADMIN',
      status: 'ACTIVE',
      city: 'Bengaluru',
      state: 'Karnataka',
      organizationId: 'org-bhc-network',
    },
  ];

  const createdUsers = await seedCollection(ctx, 'Users & Orgs', 'user', coreAccounts);
  for (const u of createdUsers) {
    ctx.coreUsers[u.email] = u;
  }

  // Optional Firebase Auth emulator/admin provisioning when configured
  if (process.env.SYNC_FIREBASE_AUTH === 'true' || process.env.FIREBASE_AUTH_EMULATOR_HOST) {
    await syncDemoFirebaseAuthAccounts(
      createdUsers.map((u) => ({
        id: String(u.id),
        email: String(u.email),
        fullName: String(u.fullName),
        role: String(u.role),
      }))
    );
  }

  // User Preferences & Onboarding Progress for demo accounts
  const prefItems = createdUsers.map((u, idx) => ({
    id: `pref-${u.id}`,
    userId: u.id,
    preferredLanguage: idx % 3 === 1 ? 'te' : idx % 3 === 2 ? 'hi' : 'en',
    onboardingCompleted: true,
    onboardingStepCompleted: 5,
    ruralMode: false,
    voiceEnabled: true,
    isSyntheticDemo: true,
  }));
  await seedCollection(ctx, 'Users & Orgs', 'userPreference', prefItems);
}
