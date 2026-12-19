import bcrypt from 'bcryptjs';
import { batchSeedCollection, BatchSeedResult, db } from '../db.js';
import { getFirebaseAuth } from '../services/firebaseAdmin.js';

export type SeedProfile = 'minimal' | 'standard' | 'extended';

export interface ProfileCounts {
  patients: number;
  hospitals: number;
  departmentsPerHospital: number;
  doctors: number;
  scheduleDaysPerDoctor: number;
  appointments: number;
  consultations: number;
  prescriptions: number;
  pharmacies: number;
  medicines: number;
  batches: number;
  medicineOrders: number;
  dispensings: number;
  labs: number;
  diagnosticTests: number;
  diagnosticRequests: number;
  samples: number;
  diagnosticReports: number;
  suppliers: number;
  supplierProducts: number;
  purchaseOrders: number;
  shipments: number;
  hospitalStaff: number;
  beds: number;
  admissions: number;
  ambulances: number;
  emergencyRequests: number;
  invoices: number;
  notifications: number;
}

export const PROFILE_CONFIG: Record<SeedProfile, ProfileCounts> = {
  minimal: {
    patients: 5,
    hospitals: 5,
    departmentsPerHospital: 4,
    doctors: 20,
    scheduleDaysPerDoctor: 7,
    appointments: 20,
    consultations: 12,
    prescriptions: 12,
    pharmacies: 5,
    medicines: 20,
    batches: 40,
    medicineOrders: 12,
    dispensings: 10,
    labs: 5,
    diagnosticTests: 16,
    diagnosticRequests: 16,
    samples: 12,
    diagnosticReports: 10,
    suppliers: 4,
    supplierProducts: 20,
    purchaseOrders: 10,
    shipments: 6,
    hospitalStaff: 12,
    beds: 20,
    admissions: 6,
    ambulances: 6,
    emergencyRequests: 6,
    invoices: 20,
    notifications: 30,
  },
  standard: {
    patients: 50,
    hospitals: 10,
    departmentsPerHospital: 12,
    doctors: 40,
    scheduleDaysPerDoctor: 30,
    appointments: 150,
    consultations: 100,
    prescriptions: 100,
    pharmacies: 15,
    medicines: 100,
    batches: 250,
    medicineOrders: 80,
    dispensings: 60,
    labs: 10,
    diagnosticTests: 40,
    diagnosticRequests: 100,
    samples: 80,
    diagnosticReports: 70,
    suppliers: 10,
    supplierProducts: 100,
    purchaseOrders: 40,
    shipments: 25,
    hospitalStaff: 50,
    beds: 80,
    admissions: 30,
    ambulances: 15,
    emergencyRequests: 20,
    invoices: 150,
    notifications: 200,
  },
  extended: {
    patients: 100,
    hospitals: 12,
    departmentsPerHospital: 12,
    doctors: 60,
    scheduleDaysPerDoctor: 30,
    appointments: 250,
    consultations: 160,
    prescriptions: 160,
    pharmacies: 20,
    medicines: 120,
    batches: 320,
    medicineOrders: 120,
    dispensings: 90,
    labs: 12,
    diagnosticTests: 48,
    diagnosticRequests: 150,
    samples: 120,
    diagnosticReports: 100,
    suppliers: 12,
    supplierProducts: 120,
    purchaseOrders: 60,
    shipments: 40,
    hospitalStaff: 75,
    beds: 120,
    admissions: 45,
    ambulances: 20,
    emergencyRequests: 30,
    invoices: 220,
    notifications: 300,
  },
};

export interface ModuleSeedStat {
  module: string;
  collection: string;
  modelKey: string;
  created: number;
  updated: number;
  skipped: number;
  failed: number;
  totalDocs: number;
}

export class SeedTracker {
  stats: ModuleSeedStat[] = [];

  record(moduleName: string, res: BatchSeedResult) {
    this.stats.push({
      module: moduleName,
      collection: res.collection,
      modelKey: res.modelKey,
      created: res.created,
      updated: res.updated,
      skipped: res.skipped,
      failed: res.failed,
      totalDocs: res.docs.length,
    });
  }
}

export interface SeedContext {
  profile: SeedProfile;
  counts: ProfileCounts;
  defaultPasswordHash: string;
  tracker: SeedTracker;
  organizations: Record<string, any>[];
  coreUsers: Record<string, any>;
  hospitals: Record<string, any>[];
  departments: Record<string, any>[];
  categories: Record<string, any>[];
  doctors: Record<string, any>[];
  doctorUsers: Record<string, any>[];
  patients: Record<string, any>[];
  patientUsers: Record<string, any>[];
  appointments: Record<string, any>[];
  consultations: Record<string, any>[];
  prescriptions: Record<string, any>[];
  pharmacies: Record<string, any>[];
  medicines: Record<string, any>[];
  inventories: Record<string, any>[];
  batches: Record<string, any>[];
  medicineOrders: Record<string, any>[];
  dispensings: Record<string, any>[];
  labs: Record<string, any>[];
  diagnosticTests: Record<string, any>[];
  testBookings: Record<string, any>[];
  samples: Record<string, any>[];
  diagnosticReports: Record<string, any>[];
  suppliers: Record<string, any>[];
  supplierProducts: Record<string, any>[];
  purchaseOrders: Record<string, any>[];
  shipments: Record<string, any>[];
  hospitalStaffRecords: Record<string, any>[];
  beds: Record<string, any>[];
  admissions: Record<string, any>[];
  ambulances: Record<string, any>[];
  emergencyRequests: Record<string, any>[];
  invoices: Record<string, any>[];
  consents: Record<string, any>[];
}

export async function createSeedContext(profile: SeedProfile): Promise<SeedContext> {
  const defaultPasswordHash = await bcrypt.hash('Demo@1234', 10);
  return {
    profile,
    counts: PROFILE_CONFIG[profile],
    defaultPasswordHash,
    tracker: new SeedTracker(),
    organizations: [],
    coreUsers: {},
    hospitals: [],
    departments: [],
    categories: [],
    doctors: [],
    doctorUsers: [],
    patients: [],
    patientUsers: [],
    appointments: [],
    consultations: [],
    prescriptions: [],
    pharmacies: [],
    medicines: [],
    inventories: [],
    batches: [],
    medicineOrders: [],
    dispensings: [],
    labs: [],
    diagnosticTests: [],
    testBookings: [],
    samples: [],
    diagnosticReports: [],
    suppliers: [],
    supplierProducts: [],
    purchaseOrders: [],
    shipments: [],
    hospitalStaffRecords: [],
    beds: [],
    admissions: [],
    ambulances: [],
    emergencyRequests: [],
    invoices: [],
    consents: [],
  };
}

export async function seedCollection(
  ctx: SeedContext,
  moduleName: string,
  modelKey: string,
  items: Record<string, any>[],
  options?: { updateMissingFields?: boolean; batchSize?: number }
): Promise<Record<string, any>[]> {
  const res = await batchSeedCollection(modelKey, items, options);
  ctx.tracker.record(moduleName, res);
  return res.docs;
}

export function dateOffsetStr(daysOffset: number, baseDate = new Date('2026-12-19T12:00:00.000Z')): string {
  const d = new Date(baseDate.getTime() + daysOffset * 24 * 60 * 60 * 1000);
  return d.toISOString().slice(0, 10);
}

export function compactDateStr(isoDate: string): string {
  return isoDate.replace(/-/g, '');
}

export async function syncCounterFloor(entityType: string, dateKey: string, minSeq: number): Promise<void> {
  if (minSeq <= 0) return;
  const id = `${entityType}:${dateKey}`;
  const existing = await db.sequenceCounter.findUnique({ where: { id } });
  if (existing) {
    if (Number(existing.seq || 0) < minSeq) {
      await db.sequenceCounter.update({ where: { id }, data: { seq: minSeq } });
    }
  } else {
    await db.sequenceCounter.create({ data: { id, entityType, dateKey, seq: minSeq } });
  }
}

export async function syncDemoFirebaseAuthAccounts(users: Array<{ id: string; email: string; fullName: string; role: string }>): Promise<{ synced: number; skipped: number }> {
  const auth = getFirebaseAuth();
  if (!auth) return { synced: 0, skipped: users.length };

  let synced = 0;
  let skipped = 0;
  for (const u of users.slice(0, 15)) {
    try {
      await auth.getUserByEmail(u.email).catch(async () => {
        await auth.createUser({
          uid: u.id,
          email: u.email,
          password: 'Demo@1234',
          displayName: u.fullName,
        });
      });
      await auth.setCustomUserClaims(u.id, { role: u.role }).catch(() => {});
      synced++;
    } catch {
      skipped++;
    }
  }
  return { synced, skipped };
}
