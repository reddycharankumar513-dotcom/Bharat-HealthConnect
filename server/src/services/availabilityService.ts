import { db } from '../db.js';

export interface DoctorAvailabilityResult {
  doctorId: string;
  date: string;
  available: boolean;
  reason?: string;
  workingDays: string[];
  breakTimings: string;
  slotDurationMins: number;
  consultationTypes: string[];
  allConfiguredSlots: string[];
  bookedSlots: string[];
  availableSlots: string[];
}

const WEEKDAY_SHORT = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

export function getTodayISTDateStr(): string {
  const now = new Date();
  const istMs = now.getTime() + 5.5 * 60 * 60 * 1000;
  return new Date(istMs).toISOString().slice(0, 10);
}

export function isValidIsoDate(dateStr: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(dateStr)) return false;
  const parsed = new Date(`${dateStr}T00:00:00.000Z`);
  return !Number.isNaN(parsed.getTime()) && parsed.toISOString().slice(0, 10) === dateStr;
}

export function isPastDate(dateStr: string): boolean {
  return dateStr < getTodayISTDateStr();
}

export function parseCsvOrJsonList(raw: unknown, fallback: string[] = []): string[] {
  if (Array.isArray(raw)) {
    return raw.map((x) => String(x).trim()).filter(Boolean);
  }
  if (typeof raw === 'string') {
    const trimmed = raw.trim();
    if (!trimmed) return fallback;
    if (trimmed.startsWith('[')) {
      try {
        const parsed = JSON.parse(trimmed);
        if (Array.isArray(parsed)) return parsed.map((x) => String(x).trim()).filter(Boolean);
      } catch {
        // fallback to CSV split
      }
    }
    return trimmed
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);
  }
  return fallback;
}

function timeToMinutes(label: string): number | null {
  const m = label.trim().match(/^(\d{1,2}):(\d{2})\s*(AM|PM)?$/i);
  if (!m) return null;
  let hours = Number(m[1]);
  const mins = Number(m[2]);
  const mer = m[3]?.toUpperCase();
  if (mer === 'PM' && hours < 12) hours += 12;
  if (mer === 'AM' && hours === 12) hours = 0;
  return hours * 60 + mins;
}

function isSlotInBreakWindow(slot: string, breakTimings: string): boolean {
  if (!breakTimings) return false;
  const slotMin = timeToMinutes(slot);
  if (slotMin === null) return false;

  const ranges = breakTimings.split(',').map((s) => s.trim());
  for (const r of ranges) {
    const parts = r.split('-').map((p) => p.trim());
    if (parts.length !== 2) continue;
    const startMin = timeToMinutes(parts[0]);
    const endMin = timeToMinutes(parts[1]);
    if (startMin !== null && endMin !== null && slotMin >= startMin && slotMin < endMin) {
      return true;
    }
  }
  return false;
}

export async function computeDoctorAvailability(
  doctorId: string,
  date: string,
  excludeAppointmentId?: string
): Promise<{ status: number; message?: string; data?: DoctorAvailabilityResult }> {
  if (!date || !isValidIsoDate(date)) {
    return { status: 400, message: 'Valid date in YYYY-MM-DD format is required.' };
  }

  const doctor = await db.doctorProfile.findUnique({
    where: { id: doctorId },
    include: {
      user: { select: { id: true, fullName: true, status: true } },
      hospital: { select: { id: true, name: true, operatingHours: true, verificationStatus: true } },
    },
  });

  if (!doctor) {
    return { status: 404, message: 'Doctor not found.' };
  }

  const workingDays = parseCsvOrJsonList(doctor.availableDays, ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat']);
  const breakTimings = String(doctor.breakTimings || '01:00 PM - 02:00 PM');
  const slotDurationMins = Number(doctor.slotDurationMins || 30);
  const consultationTypes = parseCsvOrJsonList(doctor.consultationTypes, ['In-Person', 'Video Consultation', 'Follow-up']);
  const configuredSlots = parseCsvOrJsonList(doctor.availableSlots, [
    '09:00 AM',
    '10:00 AM',
    '11:30 AM',
    '02:00 PM',
    '04:00 PM',
  ]).filter((s) => !isSlotInBreakWindow(s, breakTimings));
  const leaveDates = parseCsvOrJsonList(doctor.leaveDates, []);

  if (!doctor.verified || doctor.user?.status === 'SUSPENDED') {
    return {
      status: 200,
      data: {
        doctorId,
        date,
        available: false,
        reason: 'Selected doctor is currently inactive or unavailable for booking.',
        workingDays,
        breakTimings,
        slotDurationMins,
        consultationTypes,
        allConfiguredSlots: configuredSlots,
        bookedSlots: [],
        availableSlots: [],
      },
    };
  }

  if (isPastDate(date)) {
    return {
      status: 200,
      data: {
        doctorId,
        date,
        available: false,
        reason: 'Cannot book appointments for past dates.',
        workingDays,
        breakTimings,
        slotDurationMins,
        consultationTypes,
        allConfiguredSlots: configuredSlots,
        bookedSlots: [],
        availableSlots: [],
      },
    };
  }

  if (leaveDates.includes(date)) {
    return {
      status: 200,
      data: {
        doctorId,
        date,
        available: false,
        reason: `Doctor is on scheduled leave on ${date}.`,
        workingDays,
        breakTimings,
        slotDurationMins,
        consultationTypes,
        allConfiguredSlots: configuredSlots,
        bookedSlots: [],
        availableSlots: [],
      },
    };
  }

  const parsedDate = new Date(`${date}T00:00:00.000Z`);
  const dayLabel = WEEKDAY_SHORT[parsedDate.getUTCDay()];
  const matchesWorkingDay = workingDays.some((d) => d.toLowerCase().startsWith(dayLabel.toLowerCase()));
  if (!matchesWorkingDay) {
    return {
      status: 200,
      data: {
        doctorId,
        date,
        available: false,
        reason: `Doctor OPD operates on ${workingDays.join(', ')} (not ${dayLabel}).`,
        workingDays,
        breakTimings,
        slotDurationMins,
        consultationTypes,
        allConfiguredSlots: configuredSlots,
        bookedSlots: [],
        availableSlots: [],
      },
    };
  }

  const existingBookings = await db.appointment.findMany({
    where: {
      doctorId,
      date,
      status: { notIn: ['Cancelled', 'No Show'] },
    },
    select: { id: true, timeSlot: true, status: true },
  });

  const bookedSlots = existingBookings
    .filter((b: any) => !excludeAppointmentId || b.id !== excludeAppointmentId)
    .map((b: any) => String(b.timeSlot));

  const availableSlots = configuredSlots.filter((slot) => !bookedSlots.includes(slot));

  return {
    status: 200,
    data: {
      doctorId,
      date,
      available: availableSlots.length > 0,
      ...(availableSlots.length === 0 ? { reason: `All consultation slots are booked for ${date}.` } : {}),
      workingDays,
      breakTimings,
      slotDurationMins,
      consultationTypes,
      allConfiguredSlots: configuredSlots,
      bookedSlots,
      availableSlots,
    },
  };
}
