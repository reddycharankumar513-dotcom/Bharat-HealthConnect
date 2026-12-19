import { Router, Request, Response } from 'express';
import { z } from 'zod';
import { db, sendRouteError } from '../db.js';
import { authenticateToken, requireRole, AuthenticatedRequest } from '../middleware/auth.js';
import { validateBody } from '../middleware/validate.js';
import { computeDoctorAvailability, parseCsvOrJsonList, isValidIsoDate } from '../services/availabilityService.js';
import { ensureFirestoreSeeded, seedCategoryCatalog } from '../seedFirestore.js';

const router = Router();

const categoryCreateSchema = z.object({
  slug: z.string().trim().min(2).max(80).regex(/^[a-z0-9-]+$/).optional(),
  name: z.string().trim().min(2).max(120),
  nameEn: z.string().trim().min(2).max(120).optional(),
  nameHi: z.string().trim().min(1).max(160).optional(),
  nameTe: z.string().trim().min(1).max(160).optional(),
  description: z.string().trim().min(5).max(500),
  descriptionHi: z.string().trim().max(500).optional(),
  descriptionTe: z.string().trim().max(500).optional(),
  icon: z.string().trim().min(2).max(60).optional(),
  specialties: z.union([z.array(z.string().trim()), z.string()]).optional(),
  departments: z.union([z.array(z.string().trim()), z.string()]).optional(),
  keywords: z.union([z.array(z.string().trim()), z.string()]).optional(),
  displayOrder: z.number().int().min(0).max(999).optional(),
  isActive: z.boolean().optional(),
});

const categoryUpdateSchema = categoryCreateSchema.partial();

function serializeCategory(cat: any, doctorCount: number, hospitalCount: number) {
  return {
    id: cat.id,
    slug: cat.slug,
    name: cat.name,
    nameEn: cat.nameEn || cat.name,
    nameHi: cat.nameHi || cat.name,
    nameTe: cat.nameTe || cat.name,
    description: cat.description || '',
    descriptionHi: cat.descriptionHi || cat.description || '',
    descriptionTe: cat.descriptionTe || cat.description || '',
    icon: cat.icon || 'Stethoscope',
    specialties: parseCsvOrJsonList(cat.specialties),
    departments: parseCsvOrJsonList(cat.departments),
    keywords: parseCsvOrJsonList(cat.keywords),
    isActive: cat.isActive !== false,
    displayOrder: Number(cat.displayOrder ?? 99),
    doctorCount,
    hospitalCount,
    createdAt: cat.createdAt,
    updatedAt: cat.updatedAt,
  };
}

async function ensureCategoriesAvailable(): Promise<void> {
  await ensureFirestoreSeeded();
  const count = await db.medicalCategory.count();
  if (count === 0) {
    await seedCategoryCatalog();
  }
}

function doctorBelongsToCategory(doc: any, category: any): boolean {
  if (doc.categoryId && doc.categoryId === category.id) return true;
  if (!doc.categoryId && category) {
    const specs = parseCsvOrJsonList(category.specialties).map((s) => s.toLowerCase());
    const docSpec = String(doc.specialty || '').toLowerCase();
    return specs.some((s) => docSpec.includes(s) || s.includes(docSpec)) || docSpec.includes(String(category.name).toLowerCase());
  }
  return false;
}

// ==========================================
// 1. LIST MEDICAL CATEGORIES (WITH REAL DB COUNTS)
// ==========================================
router.get('/', async (req: Request, res: Response): Promise<void> => {
  try {
    await ensureCategoriesAvailable();

    const search = String(req.query.search || '').trim().toLowerCase();
    const includeInactive = req.query.includeInactive === 'true';

    const [categories, doctors, departments] = await Promise.all([
      db.medicalCategory.findMany({ orderBy: { displayOrder: 'asc' } }),
      db.doctorProfile.findMany({ where: { verified: true }, select: { id: true, hospitalId: true, categoryId: true, specialty: true } }),
      db.hospitalDepartment.findMany({ where: { isActive: true }, select: { id: true, hospitalId: true, categoryId: true } }),
    ]);

    const filtered = categories
      .filter((cat: any) => includeInactive || cat.isActive !== false)
      .map((cat: any) => {
        const matchedDocs = doctors.filter((d: any) => doctorBelongsToCategory(d, cat));
        const hospitalSet = new Set<string>();
        matchedDocs.forEach((d: any) => d.hospitalId && hospitalSet.add(d.hospitalId));
        departments
          .filter((dep: any) => dep.categoryId === cat.id && dep.hospitalId)
          .forEach((dep: any) => hospitalSet.add(dep.hospitalId));
        return serializeCategory(cat, matchedDocs.length, hospitalSet.size);
      })
      .filter((c: any) => {
        if (!search) return true;
        return (
          c.name.toLowerCase().includes(search) ||
          c.nameHi.toLowerCase().includes(search) ||
          c.nameTe.toLowerCase().includes(search) ||
          c.description.toLowerCase().includes(search) ||
          c.specialties.some((s: string) => s.toLowerCase().includes(search))
        );
      });

    res.json({ success: true, total: filtered.length, categories: filtered });
  } catch (err) {
    sendRouteError(res, err, 'Failed to retrieve medical categories.');
  }
});

// ==========================================
// 2. ADMIN CREATE / UPDATE MEDICAL CATEGORIES
// ==========================================
router.post(
  '/',
  authenticateToken,
  requireRole(['CENTRAL_ADMIN', 'HOSPITAL_ADMIN'], { allowCentralAdmin: true }),
  validateBody(categoryCreateSchema),
  async (req: AuthenticatedRequest, res: Response): Promise<void> => {
    try {
      const payload = req.body;
      const slug =
        payload.slug ||
        payload.name
          .toLowerCase()
          .replace(/[^a-z0-9]+/g, '-')
          .replace(/(^-|-$)/g, '');
      const id = `cat-${slug}`;

      const existing = await db.medicalCategory.findFirst({
        where: { OR: [{ id }, { slug }] },
      });
      if (existing) {
        res.status(409).json({ success: false, message: `Category "${payload.name}" already exists.` });
        return;
      }

      const count = await db.medicalCategory.count();
      const created = await db.medicalCategory.create({
        data: {
          id,
          slug,
          name: payload.name,
          nameEn: payload.nameEn || payload.name,
          nameHi: payload.nameHi || payload.name,
          nameTe: payload.nameTe || payload.name,
          description: payload.description,
          descriptionHi: payload.descriptionHi || payload.description,
          descriptionTe: payload.descriptionTe || payload.description,
          icon: payload.icon || 'Stethoscope',
          specialties: JSON.stringify(parseCsvOrJsonList(payload.specialties, [payload.name])),
          departments: JSON.stringify(parseCsvOrJsonList(payload.departments, [payload.name])),
          keywords: JSON.stringify(parseCsvOrJsonList(payload.keywords, [payload.name.toLowerCase()])),
          displayOrder: payload.displayOrder ?? count + 1,
          isActive: payload.isActive ?? true,
        },
      });

      await db.auditLog.create({
        data: {
          userId: req.user!.id,
          userRole: req.user!.role,
          action: 'CATEGORY_CREATED',
          resource: 'MedicalCategory',
          resourceId: created.id,
          details: JSON.stringify({ slug: created.slug, name: created.name, outcome: 'SUCCESS' }),
        },
      });

      res.status(201).json({
        success: true,
        message: 'Medical category created.',
        category: serializeCategory(created, 0, 0),
      });
    } catch (err) {
      sendRouteError(res, err, 'Failed to create medical category.');
    }
  }
);

router.patch(
  '/:id',
  authenticateToken,
  requireRole(['CENTRAL_ADMIN', 'HOSPITAL_ADMIN'], { allowCentralAdmin: true }),
  validateBody(categoryUpdateSchema),
  async (req: AuthenticatedRequest, res: Response): Promise<void> => {
    try {
      const existing = await db.medicalCategory.findUnique({ where: { id: req.params.id } });
      if (!existing) {
        res.status(404).json({ success: false, message: 'Medical category not found.' });
        return;
      }

      const payload = req.body;
      const updateData: Record<string, unknown> = {};
      if (payload.name !== undefined) updateData.name = payload.name;
      if (payload.nameEn !== undefined) updateData.nameEn = payload.nameEn;
      if (payload.nameHi !== undefined) updateData.nameHi = payload.nameHi;
      if (payload.nameTe !== undefined) updateData.nameTe = payload.nameTe;
      if (payload.description !== undefined) updateData.description = payload.description;
      if (payload.descriptionHi !== undefined) updateData.descriptionHi = payload.descriptionHi;
      if (payload.descriptionTe !== undefined) updateData.descriptionTe = payload.descriptionTe;
      if (payload.icon !== undefined) updateData.icon = payload.icon;
      if (payload.displayOrder !== undefined) updateData.displayOrder = payload.displayOrder;
      if (payload.isActive !== undefined) updateData.isActive = payload.isActive;
      if (payload.specialties !== undefined) updateData.specialties = JSON.stringify(parseCsvOrJsonList(payload.specialties));
      if (payload.departments !== undefined) updateData.departments = JSON.stringify(parseCsvOrJsonList(payload.departments));
      if (payload.keywords !== undefined) updateData.keywords = JSON.stringify(parseCsvOrJsonList(payload.keywords));

      const updated = await db.medicalCategory.update({
        where: { id: existing.id },
        data: updateData,
      });

      await db.auditLog.create({
        data: {
          userId: req.user!.id,
          userRole: req.user!.role,
          action: 'CATEGORY_UPDATED',
          resource: 'MedicalCategory',
          resourceId: updated.id,
          details: JSON.stringify({ isActive: updated.isActive, name: updated.name, outcome: 'SUCCESS' }),
        },
      });

      res.json({
        success: true,
        message: 'Medical category updated.',
        category: serializeCategory(updated, 0, 0),
      });
    } catch (err) {
      sendRouteError(res, err, 'Failed to update medical category.');
    }
  }
);

// ==========================================
// 3. HOSPITALS OFFERING A CATEGORY
// ==========================================
router.get('/:id/hospitals', async (req: Request, res: Response): Promise<void> => {
  try {
    await ensureCategoriesAvailable();
    const category = await db.medicalCategory.findFirst({
      where: { OR: [{ id: req.params.id }, { slug: req.params.id }] },
    });
    if (!category) {
      res.status(404).json({ success: false, message: 'Medical category not found.' });
      return;
    }
    if (category.isActive === false) {
      res.json({ success: true, category: serializeCategory(category, 0, 0), hospitals: [] });
      return;
    }

    const cityFilter = String(req.query.city || '').trim().toLowerCase();
    const search = String(req.query.search || '').trim().toLowerCase();

    const [hospitals, doctors, departments] = await Promise.all([
      db.hospital.findMany({ where: { verificationStatus: 'VERIFIED' }, orderBy: { rating: 'desc' } }),
      db.doctorProfile.findMany({ where: { verified: true }, select: { id: true, hospitalId: true, categoryId: true, specialty: true, consultationFee: true } }),
      db.hospitalDepartment.findMany({ where: { categoryId: category.id, isActive: true }, select: { id: true, hospitalId: true, name: true, code: true } }),
    ]);

    const categoryDocs = doctors.filter((d: any) => doctorBelongsToCategory(d, category));

    const results = hospitals
      .map((hosp: any) => {
        const hospDocs = categoryDocs.filter((d: any) => d.hospitalId === hosp.id);
        const hospDepts = departments.filter((dep: any) => dep.hospitalId === hosp.id);
        if (hospDocs.length === 0) return null;
        const fees = hospDocs.map((d: any) => Number(d.consultationFee || 500));
        return {
          ...hosp,
          doctorCount: hospDocs.length,
          departmentCount: hospDepts.length,
          matchingDepartments: hospDepts,
          minFee: Math.min(...fees),
          maxFee: Math.max(...fees),
        };
      })
      .filter(Boolean)
      .filter((h: any) => {
        if (cityFilter && !String(h.city || '').toLowerCase().includes(cityFilter)) return false;
        if (
          search &&
          !String(h.name || '').toLowerCase().includes(search) &&
          !String(h.city || '').toLowerCase().includes(search)
        ) {
          return false;
        }
        return true;
      });

    res.json({
      success: true,
      category: serializeCategory(category, categoryDocs.length, results.length),
      hospitals: results,
    });
  } catch (err) {
    sendRouteError(res, err, 'Failed to fetch hospitals for category.');
  }
});

// ==========================================
// 4. DOCTORS OFFERING A CATEGORY (MULTI-FILTER + REAL AVAILABILITY)
// ==========================================
router.get('/:id/doctors', async (req: Request, res: Response): Promise<void> => {
  try {
    await ensureCategoriesAvailable();
    const category = await db.medicalCategory.findFirst({
      where: { OR: [{ id: req.params.id }, { slug: req.params.id }] },
    });
    if (!category) {
      res.status(404).json({ success: false, message: 'Medical category not found.' });
      return;
    }

    const hospitalId = String(req.query.hospitalId || '').trim();
    const city = String(req.query.city || req.query.location || '').trim().toLowerCase();
    const specialty = String(req.query.specialty || req.query.specialization || '').trim().toLowerCase();
    const maxFee = req.query.maxFee ? Number(req.query.maxFee) : null;
    const minExperience = req.query.minExperience ? Number(req.query.minExperience) : null;
    const date = String(req.query.date || '').trim();
    const languageFilter = String(req.query.language || '').trim().toLowerCase();
    const consultationType = String(req.query.consultationType || '').trim().toLowerCase();
    const search = String(req.query.search || '').trim().toLowerCase();
    const symptom = String(req.query.symptom || '').trim().toLowerCase();
    const page = Math.max(1, Number(req.query.page || 1));
    const limit = Math.min(50, Math.max(1, Number(req.query.limit || 25)));

    if (date && !isValidIsoDate(date)) {
      res.status(400).json({ success: false, message: 'Invalid date format. Expected YYYY-MM-DD.' });
      return;
    }

    const allDoctors = await db.doctorProfile.findMany({
      where: { verified: true, ...(hospitalId ? { hospitalId } : {}) },
      include: {
        user: { select: { id: true, fullName: true, city: true, state: true, status: true, avatarUrl: true } },
        hospital: { select: { id: true, name: true, city: true, state: true, type: true, operatingHours: true } },
        department: { select: { id: true, name: true, code: true } },
      },
      orderBy: { rating: 'desc' },
    });

    let matched = allDoctors.filter((d: any) => doctorBelongsToCategory(d, category) && d.user?.status !== 'SUSPENDED');

    if (city) {
      matched = matched.filter(
        (d: any) =>
          String(d.hospital?.city || d.user?.city || '').toLowerCase().includes(city) ||
          String(d.hospital?.state || d.user?.state || '').toLowerCase().includes(city)
      );
    }
    if (specialty) {
      matched = matched.filter(
        (d: any) =>
          String(d.specialty || '').toLowerCase().includes(specialty) ||
          String(d.subSpecialty || '').toLowerCase().includes(specialty)
      );
    }
    if (maxFee !== null && !Number.isNaN(maxFee)) {
      matched = matched.filter((d: any) => Number(d.consultationFee) <= maxFee);
    }
    if (minExperience !== null && !Number.isNaN(minExperience)) {
      matched = matched.filter((d: any) => Number(d.experienceYears) >= minExperience);
    }
    if (languageFilter) {
      matched = matched.filter((d: any) => String(d.languages || '').toLowerCase().includes(languageFilter));
    }
    if (consultationType) {
      matched = matched.filter((d: any) =>
        String(d.consultationTypes || 'In-Person, Video Consultation, Follow-up').toLowerCase().includes(consultationType)
      );
    }
    if (search) {
      matched = matched.filter(
        (d: any) =>
          String(d.user?.fullName || '').toLowerCase().includes(search) ||
          String(d.hospital?.name || '').toLowerCase().includes(search) ||
          String(d.specialty || '').toLowerCase().includes(search)
      );
    }
    if (symptom) {
      matched = matched.filter(
        (d: any) =>
          String(d.treatedSymptoms || '').toLowerCase().includes(symptom) ||
          String(d.conditions || '').toLowerCase().includes(symptom) ||
          String(d.specialty || '').toLowerCase().includes(symptom)
      );
    }

    let formatted = await Promise.all(
      matched.map(async (d: any) => {
        const availability = date ? await computeDoctorAvailability(d.id, date) : null;
        return {
          ...d,
          categoryId: d.categoryId || category.id,
          categoryName: category.name,
          languagesList: parseCsvOrJsonList(d.languages),
          consultationTypesList: parseCsvOrJsonList(d.consultationTypes, ['In-Person', 'Video Consultation', 'Follow-up']),
          availableDaysList: parseCsvOrJsonList(d.availableDays),
          availableSlotsList: parseCsvOrJsonList(d.availableSlots),
          treatedSymptomsList: parseCsvOrJsonList(d.treatedSymptoms),
          conditionsList: parseCsvOrJsonList(d.conditions),
          ...(availability?.data ? { availabilityForDate: availability.data } : {}),
        };
      })
    );

    if (date) {
      formatted = formatted.filter((d: any) => d.availabilityForDate?.available === true);
    }

    const total = formatted.length;
    const paged = formatted.slice((page - 1) * limit, page * limit);

    res.json({
      success: true,
      category: serializeCategory(category, matched.length, new Set(matched.map((m: any) => m.hospitalId)).size),
      total,
      page,
      limit,
      doctors: paged,
    });
  } catch (err) {
    sendRouteError(res, err, 'Failed to filter doctors by medical category.');
  }
});

// ==========================================
// 5. REAL-TIME DOCTOR AVAILABILITY HANDLER
// ==========================================
export async function getDoctorAvailabilityHandler(req: Request, res: Response): Promise<void> {
  try {
    const doctorId = req.params.id;
    const date = String(req.query.date || '').trim();
    const excludeAppointmentId = req.query.excludeAppointmentId ? String(req.query.excludeAppointmentId) : undefined;
    const outcome = await computeDoctorAvailability(doctorId, date, excludeAppointmentId);
    if (outcome.status !== 200 || !outcome.data) {
      res.status(outcome.status).json({ success: false, message: outcome.message || 'Unable to check availability.' });
      return;
    }
    res.json({ success: true, ...outcome.data });
  } catch (err) {
    sendRouteError(res, err, 'Failed to compute doctor availability.');
  }
}

export default router;
