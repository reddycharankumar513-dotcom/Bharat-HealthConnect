import { Router, Response } from 'express';
import { db, sendRouteError } from '../db.js';
import { authenticateToken, requireRole, AuthenticatedRequest } from '../middleware/auth.js';
import { discoverNearbyFacilities } from '../services/mapsService.js';

const router = Router();

const resolveHospitalScope = (req: AuthenticatedRequest): string => {
  if (req.user?.role !== 'CENTRAL_ADMIN' && req.user?.hospitalId) {
    return req.user.hospitalId;
  }
  return (req.query.hospitalId as string) || (req.body?.hospitalId as string) || 'hosp-aims-hyd';
};

// ==========================================
// 1. PUBLIC HOSPITAL DISCOVERY & OVERVIEW
// ==========================================
const handleHospitalDirectory = async (req: any, res: any): Promise<void> => {
  try {
    const { city, search, emergencyOnly, ayushmanOnly } = req.query;
    const where: any = { verificationStatus: 'VERIFIED' };
    if (city && city !== 'All') where.city = String(city);
    if (emergencyOnly === 'true') where.emergencyAvailable = true;
    if (ayushmanOnly === 'true') where.ayushmanEmpanelled = true;
    if (search) {
      where.OR = [
        { name: { contains: String(search) } },
        { city: { contains: String(search) } },
        { specialties: { contains: String(search) } }
      ];
    }

    const hospitals = await db.hospital.findMany({
      where,
      include: {
        branches: true,
        hospitalDepts: true,
        _count: { select: { doctors: true, beds: true, wards: true } }
      },
      orderBy: { rating: 'desc' }
    });

    res.json({ success: true, hospitals });
  } catch (error) {
    sendRouteError(res, error, 'Failed to load hospital directory.');
  }
};

router.get('/', handleHospitalDirectory);
router.get('/directory', handleHospitalDirectory);

// Unified Google Maps & Firestore nearby discovery across hospitals, pharmacies, diagnostic labs, and blood banks
router.get('/discover-nearby', async (req, res): Promise<void> => {
  try {
    const lat = req.query.lat != null ? Number(req.query.lat) : undefined;
    const lng = req.query.lng != null ? Number(req.query.lng) : undefined;
    const type = (String(req.query.type || 'ALL').toUpperCase()) as 'ALL' | 'HOSPITAL' | 'PHARMACY' | 'LAB' | 'BLOOD_BANK';
    const city = req.query.city ? String(req.query.city) : undefined;
    const limit = req.query.limit != null ? Number(req.query.limit) : 24;
    const result = await discoverNearbyFacilities({ lat, lng, type, city, limit });
    res.json({ success: true, ...result });
  } catch (error) {
    sendRouteError(res, error, 'Failed to discover nearby healthcare facilities.');
  }
});

// Live Hospital Overview Dashboard Metrics
router.get('/overview', authenticateToken, requireRole(['HOSPITAL_ADMIN', 'HOSPITAL_RECEPTIONIST', 'HOSPITAL_STAFF', 'DOCTOR', 'NURSE']), async (req: AuthenticatedRequest, res: Response): Promise<void> => {
  try {
    const hospitalId = resolveHospitalScope(req);
    const [
      hospital,
      branches,
      departments,
      totalBeds,
      occupiedBeds,
      icuBedsFree,
      activeAdmissions,
      waitingQueueCount,
      scheduledSurgeries,
      openComplaints,
      checkedInVisitors,
      lowStockConsumables,
      staffCount
    ] = await Promise.all([
      db.hospital.findUnique({ where: { id: hospitalId } }),
      db.hospitalBranch.findMany({ where: { hospitalId } }),
      db.hospitalDepartment.findMany({ where: { hospitalId } }),
      db.bed.count({ where: { hospitalId } }),
      db.bed.count({ where: { hospitalId, status: 'OCCUPIED' } }),
      db.bed.count({ where: { hospitalId, bedCategory: 'ICU', status: 'AVAILABLE' } }),
      db.admission.count({ where: { hospitalId, admissionStatus: 'ADMITTED' } }),
      db.queueToken.count({ where: { hospitalId, status: { in: ['WAITING', 'CALLED'] } } }),
      db.surgerySchedule.count({ where: { hospitalId, status: { in: ['SCHEDULED', 'PRE_OP', 'IN_PROGRESS'] } } }),
      db.hospitalComplaint.count({ where: { hospitalId, status: { in: ['OPEN', 'IN_REVIEW', 'ESCALATED'] } } }),
      db.visitorLog.count({ where: { hospitalId, status: 'CHECKED_IN' } }),
      db.consumableItem.count({ where: { hospitalId, status: { in: ['LOW_STOCK', 'OUT_OF_STOCK'] } } }),
      db.hospitalStaff.count({ where: { hospitalId } })
    ]);

    res.json({
      success: true,
      hospital,
      overview: {
        branchesCount: branches.length,
        departmentsCount: departments.length,
        totalBeds,
        occupiedBeds,
        availableBeds: Math.max(0, totalBeds - occupiedBeds),
        occupancyRate: totalBeds > 0 ? Number(((occupiedBeds / totalBeds) * 100).toFixed(1)) : 0,
        icuBedsFree,
        activeAdmissions,
        waitingQueueCount,
        scheduledSurgeries,
        openComplaints,
        checkedInVisitors,
        lowStockConsumables,
        staffCount
      }
    });
  } catch (error) {
    res.status(500).json({ success: false, message: 'Failed to load hospital overview.' });
  }
});

// ==========================================
// 2. BRANCHES, DEPARTMENTS & SERVICE PRICING
// ==========================================
router.get('/branches', authenticateToken, async (req: AuthenticatedRequest, res: Response): Promise<void> => {
  try {
    const hospitalId = resolveHospitalScope(req);
    const branches = await db.hospitalBranch.findMany({ where: { hospitalId }, orderBy: { createdAt: 'asc' } });
    res.json({ success: true, branches });
  } catch {
    res.status(500).json({ success: false, message: 'Failed to load branches.' });
  }
});

router.post('/branches', authenticateToken, requireRole(['HOSPITAL_ADMIN']), async (req: AuthenticatedRequest, res: Response): Promise<void> => {
  try {
    const hospitalId = resolveHospitalScope(req);
    const { name, code, address, city, state, pincode, phone, operatingHours } = req.body;
    if (!name || !code || !address || !phone) {
      res.status(400).json({ success: false, message: 'Branch name, code, address, and phone are required.' });
      return;
    }
    const branch = await db.hospitalBranch.create({
      data: { hospitalId, name, code, address, city: city || 'Hyderabad', state: state || 'Telangana', pincode, phone, operatingHours: operatingHours || '24x7' }
    });
    res.status(201).json({ success: true, branch });
  } catch (error: any) {
    res.status(400).json({ success: false, message: error.message || 'Failed to create branch.' });
  }
});

router.get('/departments', authenticateToken, async (req: AuthenticatedRequest, res: Response): Promise<void> => {
  try {
    const hospitalId = resolveHospitalScope(req);
    const departments = await db.hospitalDepartment.findMany({ where: { hospitalId }, orderBy: { name: 'asc' } });
    const services = await db.hospitalServicePricing.findMany({ where: { hospitalId }, orderBy: { department: 'asc' } });
    res.json({ success: true, departments, services });
  } catch {
    res.status(500).json({ success: false, message: 'Failed to load departments.' });
  }
});

router.post('/departments', authenticateToken, requireRole(['HOSPITAL_ADMIN']), async (req: AuthenticatedRequest, res: Response): Promise<void> => {
  try {
    const hospitalId = resolveHospitalScope(req);
    const { name, code, headDoctorName, floor, phone } = req.body;
    if (!name || !code) {
      res.status(400).json({ success: false, message: 'Department name and code are required.' });
      return;
    }
    const department = await db.hospitalDepartment.create({
      data: { hospitalId, name, code, headDoctorName, floor, phone }
    });
    res.status(201).json({ success: true, department });
  } catch (error: any) {
    res.status(400).json({ success: false, message: error.message || 'Failed to add department.' });
  }
});

router.post('/services', authenticateToken, requireRole(['HOSPITAL_ADMIN']), async (req: AuthenticatedRequest, res: Response): Promise<void> => {
  try {
    const hospitalId = resolveHospitalScope(req);
    const { department, serviceName, category, priceINR, taxRate } = req.body;
    if (!department || !serviceName || priceINR === undefined) {
      res.status(400).json({ success: false, message: 'Department, service name, and price are required.' });
      return;
    }
    const service = await db.hospitalServicePricing.create({
      data: { hospitalId, department, serviceName, category: category || 'OPD', priceINR: Number(priceINR), taxRate: Number(taxRate || 0) }
    });
    res.status(201).json({ success: true, service });
  } catch (error: any) {
    res.status(400).json({ success: false, message: error.message || 'Failed to add service pricing.' });
  }
});

// ==========================================
// 3. OPERATION THEATRE & SURGERY SCHEDULING
// ==========================================
router.get('/ot', authenticateToken, requireRole(['HOSPITAL_ADMIN', 'DOCTOR', 'NURSE', 'HOSPITAL_STAFF']), async (req: AuthenticatedRequest, res: Response): Promise<void> => {
  try {
    const hospitalId = resolveHospitalScope(req);
    const [theatres, surgeries] = await Promise.all([
      db.operationTheatre.findMany({ where: { hospitalId }, orderBy: { code: 'asc' } }),
      db.surgerySchedule.findMany({
        where: { hospitalId },
        include: { theatre: true },
        orderBy: [{ scheduledDate: 'asc' }, { startTime: 'asc' }]
      })
    ]);
    res.json({ success: true, theatres, surgeries });
  } catch {
    res.status(500).json({ success: false, message: 'Failed to load operation theatre schedule.' });
  }
});

router.post('/ot', authenticateToken, requireRole(['HOSPITAL_ADMIN']), async (req: AuthenticatedRequest, res: Response): Promise<void> => {
  try {
    const hospitalId = resolveHospitalScope(req);
    const { name, code, floor, specialty, equipmentSummary } = req.body;
    if (!name || !code || !specialty) {
      res.status(400).json({ success: false, message: 'Theatre name, code, and specialty are required.' });
      return;
    }
    const theatre = await db.operationTheatre.create({
      data: { hospitalId, name, code, floor: floor || '2nd Floor Surgical Wing', specialty, equipmentSummary }
    });
    res.status(201).json({ success: true, theatre });
  } catch (error: any) {
    res.status(400).json({ success: false, message: error.message || 'Failed to create OT room.' });
  }
});

router.post('/surgeries', authenticateToken, requireRole(['HOSPITAL_ADMIN', 'DOCTOR']), async (req: AuthenticatedRequest, res: Response): Promise<void> => {
  try {
    const hospitalId = resolveHospitalScope(req);
    const { theatreId, patientName, patientId, surgeonName, surgeonId, anesthetistName, procedureName, scheduledDate, startTime, endTime, priority, preOpChecklist, equipmentNotes } = req.body;
    if (!theatreId || !patientName || !surgeonName || !procedureName || !scheduledDate || !startTime || !endTime) {
      res.status(400).json({ success: false, message: 'Theatre, patient, surgeon, procedure, date, and time window are required.' });
      return;
    }

    const conflict = await db.surgerySchedule.findFirst({
      where: {
        theatreId,
        scheduledDate,
        startTime,
        status: { notIn: ['CANCELLED', 'COMPLETED'] }
      }
    });
    if (conflict) {
      res.status(409).json({ success: false, message: `Operation Theatre is already booked at ${startTime} on ${scheduledDate}.` });
      return;
    }

    const surgery = await db.surgerySchedule.create({
      data: {
        hospitalId,
        theatreId,
        patientName,
        patientId,
        surgeonName,
        surgeonId,
        anesthetistName,
        procedureName,
        scheduledDate,
        startTime,
        endTime,
        priority: priority || 'ELECTIVE',
        preOpChecklist,
        equipmentNotes
      },
      include: { theatre: true }
    });
    res.status(201).json({ success: true, surgery });
  } catch (error: any) {
    res.status(400).json({ success: false, message: error.message || 'Failed to schedule surgery.' });
  }
});

router.patch('/surgeries/:id/status', authenticateToken, requireRole(['HOSPITAL_ADMIN', 'DOCTOR', 'NURSE']), async (req: AuthenticatedRequest, res: Response): Promise<void> => {
  try {
    const { id } = req.params;
    const { status, postOpNotes } = req.body;
    const existing = await db.surgerySchedule.findUnique({ where: { id } });
    if (!existing) {
      res.status(404).json({ success: false, message: 'Surgery record not found.' });
      return;
    }
    if (req.user?.role !== 'CENTRAL_ADMIN' && req.user?.hospitalId && existing.hospitalId !== req.user.hospitalId) {
      res.status(403).json({ success: false, message: 'Forbidden: Surgery belongs to another hospital.' });
      return;
    }

    const updated = await db.$transaction(async (tx) => {
      const surg = await tx.surgerySchedule.update({
        where: { id },
        data: { status, ...(postOpNotes ? { postOpNotes } : {}) }
      });

      let otStatus = 'AVAILABLE';
      if (status === 'IN_PROGRESS') otStatus = 'IN_SURGERY';
      else if (status === 'POST_OP') otStatus = 'STERILIZATION';
      else if (status === 'COMPLETED' || status === 'CANCELLED') otStatus = 'AVAILABLE';
      else if (status === 'PRE_OP') otStatus = 'AVAILABLE';

      await tx.operationTheatre.update({
        where: { id: existing.theatreId },
        data: { status: otStatus }
      });

      return surg;
    });

    res.json({ success: true, surgery: updated });
  } catch (error: any) {
    res.status(400).json({ success: false, message: error.message || 'Failed to update surgery status.' });
  }
});

// ==========================================
// 4. STAFF ROSTER, ATTENDANCE & NURSE TASKS
// ==========================================
router.get('/staff', authenticateToken, requireRole(['HOSPITAL_ADMIN', 'HOSPITAL_RECEPTIONIST', 'HOSPITAL_STAFF', 'NURSE', 'DOCTOR']), async (req: AuthenticatedRequest, res: Response): Promise<void> => {
  try {
    const hospitalId = resolveHospitalScope(req);
    const [staff, doctors, attendance] = await Promise.all([
      db.hospitalStaff.findMany({
        where: { hospitalId },
        include: { user: { select: { id: true, fullName: true, email: true, phone: true, role: true, status: true } } }
      }),
      db.doctorProfile.findMany({
        where: { hospitalId },
        include: { user: { select: { id: true, fullName: true, email: true, phone: true, status: true } } }
      }),
      db.staffAttendance.findMany({
        where: { hospitalId },
        orderBy: { checkedInAt: 'desc' },
        take: 50
      })
    ]);
    res.json({ success: true, staff, doctors, attendance });
  } catch {
    res.status(500).json({ success: false, message: 'Failed to load staff roster.' });
  }
});

router.post('/attendance', authenticateToken, requireRole(['HOSPITAL_ADMIN', 'HOSPITAL_STAFF', 'HOSPITAL_RECEPTIONIST', 'NURSE']), async (req: AuthenticatedRequest, res: Response): Promise<void> => {
  try {
    const hospitalId = resolveHospitalScope(req);
    const { staffName, role, department, shift, status } = req.body;
    const today = new Date().toISOString().split('T')[0];
    const record = await db.staffAttendance.create({
      data: {
        hospitalId,
        staffName: staffName || req.user!.fullName,
        role: role || req.user!.role,
        department: department || 'General Operations',
        shift: shift || 'Morning (08:00 - 16:00)',
        date: today,
        status: status || 'ON_DUTY'
      }
    });
    res.status(201).json({ success: true, record });
  } catch {
    res.status(500).json({ success: false, message: 'Failed to log attendance.' });
  }
});

router.get('/nurse-tasks', authenticateToken, requireRole(['HOSPITAL_ADMIN', 'NURSE', 'DOCTOR', 'HOSPITAL_STAFF']), async (req: AuthenticatedRequest, res: Response): Promise<void> => {
  try {
    const hospitalId = resolveHospitalScope(req);
    const tasks = await db.nurseTask.findMany({
      where: { hospitalId },
      orderBy: [{ status: 'asc' }, { createdAt: 'desc' }]
    });
    res.json({ success: true, tasks });
  } catch {
    res.status(500).json({ success: false, message: 'Failed to load nursing tasks.' });
  }
});

router.post('/nurse-tasks', authenticateToken, requireRole(['HOSPITAL_ADMIN', 'NURSE', 'DOCTOR']), async (req: AuthenticatedRequest, res: Response): Promise<void> => {
  try {
    const hospitalId = resolveHospitalScope(req);
    const { patientName, patientId, bedNumber, assignedNurse, title, category, priority, vitalsSnapshot, dueTime } = req.body;
    if (!patientName || !title) {
      res.status(400).json({ success: false, message: 'Patient name and task title are required.' });
      return;
    }
    const task = await db.nurseTask.create({
      data: {
        hospitalId,
        patientName,
        patientId,
        bedNumber,
        assignedNurse: assignedNurse || req.user!.fullName,
        title,
        category: category || 'VITALS',
        priority: priority || 'NORMAL',
        vitalsSnapshot: vitalsSnapshot ? (typeof vitalsSnapshot === 'string' ? vitalsSnapshot : JSON.stringify(vitalsSnapshot)) : null,
        dueTime
      }
    });
    res.status(201).json({ success: true, task });
  } catch {
    res.status(500).json({ success: false, message: 'Failed to create nursing task.' });
  }
});

router.patch('/nurse-tasks/:id', authenticateToken, requireRole(['HOSPITAL_ADMIN', 'NURSE', 'DOCTOR']), async (req: AuthenticatedRequest, res: Response): Promise<void> => {
  try {
    const { id } = req.params;
    const { status, vitalsSnapshot } = req.body;
    const existingTask = await db.nurseTask.findUnique({ where: { id }, select: { id: true, hospitalId: true } });
    if (!existingTask) {
      res.status(404).json({ success: false, message: 'Nursing task not found.' });
      return;
    }
    if (req.user?.role !== 'CENTRAL_ADMIN' && req.user?.hospitalId && existingTask.hospitalId !== req.user.hospitalId) {
      res.status(403).json({ success: false, message: 'Forbidden: Nursing task belongs to another hospital.' });
      return;
    }
    const task = await db.nurseTask.update({
      where: { id },
      data: {
        ...(status ? { status } : {}),
        ...(status === 'COMPLETED' ? { completedAt: new Date() } : {}),
        ...(vitalsSnapshot ? { vitalsSnapshot: typeof vitalsSnapshot === 'string' ? vitalsSnapshot : JSON.stringify(vitalsSnapshot) } : {})
      }
    });
    res.json({ success: true, task });
  } catch {
    res.status(500).json({ success: false, message: 'Failed to update nursing task.' });
  }
});

// ==========================================
// 5. CONSUMABLES, COMPLAINTS & VISITOR PASSES
// ==========================================
router.get('/consumables', authenticateToken, requireRole(['HOSPITAL_ADMIN', 'HOSPITAL_STAFF', 'NURSE']), async (req: AuthenticatedRequest, res: Response): Promise<void> => {
  try {
    const hospitalId = resolveHospitalScope(req);
    const items = await db.consumableItem.findMany({ where: { hospitalId }, orderBy: { name: 'asc' } });
    res.json({ success: true, items });
  } catch {
    res.status(500).json({ success: false, message: 'Failed to load consumables.' });
  }
});

router.patch('/consumables/:id', authenticateToken, requireRole(['HOSPITAL_ADMIN', 'HOSPITAL_STAFF', 'NURSE']), async (req: AuthenticatedRequest, res: Response): Promise<void> => {
  try {
    const { id } = req.params;
    const quantity = Math.max(0, Number(req.body.quantity));
    const current = await db.consumableItem.findUnique({ where: { id } });
    if (!current) {
      res.status(404).json({ success: false, message: 'Consumable not found.' });
      return;
    }
    const status = quantity === 0 ? 'OUT_OF_STOCK' : quantity <= current.minThreshold ? 'LOW_STOCK' : 'IN_STOCK';
    const item = await db.consumableItem.update({
      where: { id },
      data: { quantity, status }
    });
    res.json({ success: true, item });
  } catch {
    res.status(500).json({ success: false, message: 'Failed to update consumable stock.' });
  }
});

router.get('/complaints', authenticateToken, async (req: AuthenticatedRequest, res: Response): Promise<void> => {
  try {
    const hospitalId = resolveHospitalScope(req);
    const complaints = await db.hospitalComplaint.findMany({
      where: { hospitalId },
      orderBy: { createdAt: 'desc' }
    });
    res.json({ success: true, complaints });
  } catch {
    res.status(500).json({ success: false, message: 'Failed to load complaints.' });
  }
});

router.post('/complaints', authenticateToken, async (req: AuthenticatedRequest, res: Response): Promise<void> => {
  try {
    const hospitalId = resolveHospitalScope(req);
    const { patientName, patientPhone, department, category, description, priority } = req.body;
    if (!description || !department) {
      res.status(400).json({ success: false, message: 'Department and complaint description are required.' });
      return;
    }
    const ticketNumber = `GRV-${new Date().getFullYear()}-${String(Math.floor(1000 + Math.random() * 9000))}`;
    const complaint = await db.hospitalComplaint.create({
      data: {
        hospitalId,
        ticketNumber,
        patientName: patientName || req.user!.fullName,
        patientPhone,
        department,
        category: category || 'FACILITY',
        description,
        priority: priority || 'MEDIUM'
      }
    });
    res.status(201).json({ success: true, complaint });
  } catch {
    res.status(500).json({ success: false, message: 'Failed to register complaint.' });
  }
});

router.patch('/complaints/:id', authenticateToken, requireRole(['HOSPITAL_ADMIN', 'HOSPITAL_STAFF', 'HOSPITAL_RECEPTIONIST']), async (req: AuthenticatedRequest, res: Response): Promise<void> => {
  try {
    const { id } = req.params;
    const { status, resolutionNotes } = req.body;
    const existingComplaint = await db.hospitalComplaint.findUnique({ where: { id }, select: { id: true, hospitalId: true } });
    if (!existingComplaint) {
      res.status(404).json({ success: false, message: 'Complaint not found.' });
      return;
    }
    if (req.user?.role !== 'CENTRAL_ADMIN' && req.user?.hospitalId && existingComplaint.hospitalId !== req.user.hospitalId) {
      res.status(403).json({ success: false, message: 'Forbidden: Complaint belongs to another hospital.' });
      return;
    }
    const complaint = await db.hospitalComplaint.update({
      where: { id },
      data: {
        status,
        ...(resolutionNotes ? { resolutionNotes } : {}),
        ...(status === 'RESOLVED' ? { resolvedBy: req.user!.fullName, resolvedAt: new Date() } : {})
      }
    });
    res.json({ success: true, complaint });
  } catch {
    res.status(500).json({ success: false, message: 'Failed to update complaint.' });
  }
});

router.get('/visitors', authenticateToken, requireRole(['HOSPITAL_ADMIN', 'HOSPITAL_RECEPTIONIST', 'HOSPITAL_STAFF', 'NURSE']), async (req: AuthenticatedRequest, res: Response): Promise<void> => {
  try {
    const hospitalId = resolveHospitalScope(req);
    const visitors = await db.visitorLog.findMany({
      where: { hospitalId },
      orderBy: { checkedInAt: 'desc' },
      take: 100
    });
    res.json({ success: true, visitors });
  } catch {
    res.status(500).json({ success: false, message: 'Failed to load visitor logs.' });
  }
});

router.post('/visitors', authenticateToken, requireRole(['HOSPITAL_ADMIN', 'HOSPITAL_RECEPTIONIST', 'HOSPITAL_STAFF']), async (req: AuthenticatedRequest, res: Response): Promise<void> => {
  try {
    const hospitalId = resolveHospitalScope(req);
    const { visitorName, visitorPhone, relation, patientName, wardOrBed } = req.body;
    if (!visitorName || !visitorPhone || !patientName || !wardOrBed) {
      res.status(400).json({ success: false, message: 'Visitor details, patient name, and ward/bed are required.' });
      return;
    }
    const passCode = `VIS-${String(Math.floor(10000 + Math.random() * 90000))}`;
    const visitor = await db.visitorLog.create({
      data: { hospitalId, visitorName, visitorPhone, relation: relation || 'Family', patientName, wardOrBed, passCode }
    });
    res.status(201).json({ success: true, visitor });
  } catch {
    res.status(500).json({ success: false, message: 'Failed to issue visitor pass.' });
  }
});

router.patch('/visitors/:id/checkout', authenticateToken, requireRole(['HOSPITAL_ADMIN', 'HOSPITAL_RECEPTIONIST', 'HOSPITAL_STAFF']), async (req: AuthenticatedRequest, res: Response): Promise<void> => {
  try {
    const existingVisitor = await db.visitorLog.findUnique({ where: { id: req.params.id }, select: { id: true, hospitalId: true } });
    if (!existingVisitor) {
      res.status(404).json({ success: false, message: 'Visitor pass not found.' });
      return;
    }
    if (req.user?.role !== 'CENTRAL_ADMIN' && req.user?.hospitalId && existingVisitor.hospitalId !== req.user.hospitalId) {
      res.status(403).json({ success: false, message: 'Forbidden: Visitor pass belongs to another hospital.' });
      return;
    }
    const visitor = await db.visitorLog.update({
      where: { id: req.params.id },
      data: { status: 'CHECKED_OUT', checkedOutAt: new Date() }
    });
    res.json({ success: true, visitor });
  } catch {
    res.status(500).json({ success: false, message: 'Failed to check out visitor.' });
  }
});

export default router;
