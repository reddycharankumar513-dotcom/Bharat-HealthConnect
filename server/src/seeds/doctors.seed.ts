import { SeedContext, dateOffsetStr, seedCollection } from './seedUtils.js';
import { MEDICAL_CATEGORIES_SEED } from '../services/categoryCatalogSeed.js';

const CORE_DOCTORS = [
  {
    email: 'doctor@bharathealth.in',
    fullName: 'Dr. Arvind Swaminathan',
    phone: '+91 98765 00004',
    city: 'Hyderabad',
    state: 'Telangana',
    hospitalId: 'hosp-aims-hyd',
    categoryId: 'cat-cardiology',
    specialty: 'Cardiology',
    subSpecialty: 'Interventional Cardiology',
    qualification: 'MBBS, MD, DM (Cardiology)',
    registrationNumber: 'MCI-TS-2012-44912',
    experienceYears: 16,
    consultationFee: 700,
    languages: 'English, Telugu, Hindi, Tamil',
    treatedSymptoms: ['Chest tightness', 'High blood pressure', 'Palpitations', 'Dizziness'],
    conditions: ['Hypertension', 'Coronary Artery Disease'],
  },
  {
    email: 'dr.ananya@bharathealth.in',
    fullName: 'Dr. Ananya Reddy',
    phone: '+91 98765 00005',
    city: 'Hyderabad',
    state: 'Telangana',
    hospitalId: 'hosp-aims-hyd',
    categoryId: 'cat-pulmonology',
    specialty: 'Pulmonology',
    subSpecialty: 'Asthma & Sleep Disorders',
    qualification: 'MBBS, MD (Pulmonary Med)',
    registrationNumber: 'MCI-TS-2016-88219',
    experienceYears: 11,
    consultationFee: 600,
    languages: 'English, Telugu, Hindi',
    treatedSymptoms: ['Persistent cough', 'Wheezing', 'Chest congestion'],
    conditions: ['Bronchial Asthma', 'COPD'],
  },
  {
    email: 'dr.vikram@bharathealth.in',
    fullName: 'Dr. Vikramaditya Sen',
    phone: '+91 98765 00006',
    city: 'Bengaluru',
    state: 'Karnataka',
    hospitalId: 'hosp-apollo-blr',
    categoryId: 'cat-endocrinology',
    specialty: 'Endocrinology',
    subSpecialty: 'Diabetology & Thyroid',
    qualification: 'MBBS, MD, DM (Endocrinology)',
    registrationNumber: 'KMC-2014-99120',
    experienceYears: 14,
    consultationFee: 750,
    languages: 'English, Hindi, Kannada, Bengali',
    treatedSymptoms: ['Frequent urination', 'Excessive thirst', 'Fatigue'],
    conditions: ['Type-2 Diabetes', 'Hypothyroidism'],
  },
  {
    email: 'dr.meera@bharathealth.in',
    fullName: 'Dr. Meera Krishnan',
    phone: '+91 98765 00016',
    city: 'Gurugram',
    state: 'Haryana',
    hospitalId: 'hosp-fortis-del',
    categoryId: 'cat-gynecology-obstetrics',
    specialty: 'Obstetrics & Gynecology',
    subSpecialty: 'Maternal-Fetal Care',
    qualification: 'MBBS, MS (OBGYN)',
    registrationNumber: 'DMC-2015-88310',
    experienceYears: 12,
    consultationFee: 850,
    languages: 'English, Hindi, Tamil',
    treatedSymptoms: ['Pregnancy follow-up', 'PCOS', 'Pelvic discomfort'],
    conditions: ['Antenatal Care', 'PCOS'],
  },
  {
    email: 'dr.rajiv@bharathealth.in',
    fullName: 'Dr. Rajiv Menon',
    phone: '+91 98765 00017',
    city: 'Mumbai',
    state: 'Maharashtra',
    hospitalId: 'hosp-tata-mum',
    categoryId: 'cat-oncology',
    specialty: 'Oncology',
    subSpecialty: 'Surgical Oncology',
    qualification: 'MBBS, MS, MCh (Surgical Oncology)',
    registrationNumber: 'MMC-2011-77219',
    experienceYears: 18,
    consultationFee: 600,
    languages: 'English, Hindi, Marathi',
    treatedSymptoms: ['Unexplained weight loss', 'Persistent lump'],
    conditions: ['Oncologic Screening', 'Post-Op Follow-up'],
  },
];

const FIRST_NAMES = [
  'Srinivas', 'Lakshmi', 'Harsha', 'Divya', 'Praveen', 'Swathi', 'Karthik', 'Niharika',
  'Mahesh', 'Bhavana', 'Raghav', 'Sandhya', 'Aditya', 'Keerthi', 'Naveen', 'Shruti',
  'Sandeep', 'Pavani', 'Vamsi', 'Deepthi', 'Teja', 'Madhavi', 'Gautam', 'Anusha',
  'Tarun', 'Pallavi', 'Rohith', 'Sireesha', 'Chaitanya', 'Ramya', 'Kishore', 'Usha',
  'Nikhil', 'Sravani', 'Venkat',
];

const LAST_NAMES = [
  'Naidu', 'Rao', 'Sharma', 'Patel', 'Reddy', 'Chowdary', 'Varma', 'Kulkarni',
  'Subramanian', 'Bhat', 'Nair', 'Gupta', 'Iyer', 'Deshmukh', 'Murthy',
];

export async function seedDoctorsAndSchedules(ctx: SeedContext): Promise<void> {
  const targetCount = ctx.counts.doctors;
  const userPayloads: Record<string, any>[] = [];
  const draftDoctors: Array<{
    userId: string;
    email: string;
    hospitalId: string;
    categoryId: string;
    specialty: string;
    subSpecialty: string;
    qualification: string;
    registrationNumber: string;
    experienceYears: number;
    consultationFee: number;
    languages: string;
    treatedSymptoms: string[];
    conditions: string[];
    about: string;
  }> = [];

  for (let i = 0; i < targetCount; i++) {
    const core = CORE_DOCTORS[i];
    if (core) {
      const hosp = ctx.hospitals.find((h) => h.id === core.hospitalId) || ctx.hospitals[0];
      const uId = `seed-doc-user-${String(i + 1).padStart(3, '0')}`;
      userPayloads.push({
        id: uId,
        email: core.email,
        phone: core.phone,
        passwordHash: ctx.defaultPasswordHash,
        fullName: core.fullName,
        role: 'DOCTOR',
        status: 'ACTIVE',
        city: core.city,
        state: core.state,
        isSyntheticDemo: true,
      });
      draftDoctors.push({
        userId: uId,
        email: core.email,
        hospitalId: hosp.id,
        categoryId: core.categoryId,
        specialty: core.specialty,
        subSpecialty: core.subSpecialty,
        qualification: core.qualification,
        registrationNumber: core.registrationNumber,
        experienceYears: core.experienceYears,
        consultationFee: core.consultationFee,
        languages: core.languages,
        treatedSymptoms: core.treatedSymptoms,
        conditions: core.conditions,
        about: `Demonstration specialist in ${core.specialty} affiliated with ${hosp.name}.`,
      });
    } else {
      const cat = MEDICAL_CATEGORIES_SEED[i % MEDICAL_CATEGORIES_SEED.length];
      const hosp = ctx.hospitals[i % ctx.hospitals.length];
      const fn = FIRST_NAMES[(i * 3) % FIRST_NAMES.length];
      const ln = LAST_NAMES[(i * 5) % LAST_NAMES.length];
      const fullName = `Dr. ${fn} ${ln}`;
      const uId = `seed-doc-user-${String(i + 1).padStart(3, '0')}`;
      const email = `demo.doctor.${String(i + 1).padStart(2, '0')}@bharathealth.in`;
      const phone = `+91 98110 ${String(10000 + i).slice(-5)}`;
      const regNum = `DEMO-NMC-${2010 + (i % 14)}-${String(40000 + i)}`;
      const langByState =
        hosp.state === 'Andhra Pradesh' || hosp.state === 'Telangana'
          ? 'English, Telugu, Hindi'
          : hosp.state === 'Karnataka'
            ? 'English, Kannada, Hindi'
            : 'English, Hindi';

      userPayloads.push({
        id: uId,
        email,
        phone,
        passwordHash: ctx.defaultPasswordHash,
        fullName,
        role: 'DOCTOR',
        status: 'ACTIVE',
        city: hosp.city,
        state: hosp.state,
        isSyntheticDemo: true,
      });
      draftDoctors.push({
        userId: uId,
        email,
        hospitalId: hosp.id,
        categoryId: cat.id,
        specialty: cat.name,
        subSpecialty: cat.specialties[1] || cat.name,
        qualification: `MBBS, MD (${cat.name})`,
        registrationNumber: regNum,
        experienceYears: 5 + (i % 18),
        consultationFee: hosp.type === 'Government' || hosp.type.includes('Health Centre') ? 150 + (i % 3) * 50 : 450 + (i % 6) * 100,
        languages: langByState,
        treatedSymptoms: cat.keywords.slice(0, 4),
        conditions: cat.specialties,
        about: `Synthetic demonstration physician practicing ${cat.name} at ${hosp.name}.`,
      });
    }
  }

  ctx.doctorUsers = await seedCollection(ctx, 'Doctors', 'user', userPayloads);
  const userByEmail = new Map(ctx.doctorUsers.map((u) => [u.email, u]));

  const deptByHospCat = new Map<string, string>();
  const deptByHosp = new Map<string, string>();
  for (const d of ctx.departments) {
    if (d.categoryId && !deptByHospCat.has(`${d.hospitalId}:${d.categoryId}`)) {
      deptByHospCat.set(`${d.hospitalId}:${d.categoryId}`, d.id);
    }
    if (!deptByHosp.has(d.hospitalId)) {
      deptByHosp.set(d.hospitalId, d.id);
    }
  }

  const doctorPayloads = draftDoctors.map((d, idx) => {
    const actualUser = userByEmail.get(d.email);
    const actualUserId = actualUser?.id || d.userId;
    const deptId = deptByHospCat.get(`${d.hospitalId}:${d.categoryId}`) || deptByHosp.get(d.hospitalId) || null;
    return {
      id: `seed-doc-${String(idx + 1).padStart(3, '0')}`,
      userId: actualUserId,
      hospitalId: d.hospitalId,
      categoryId: d.categoryId,
      departmentId: deptId,
      specialty: d.specialty,
      subSpecialty: d.subSpecialty,
      qualification: d.qualification,
      registrationNumber: d.registrationNumber,
      experienceYears: d.experienceYears,
      consultationFee: d.consultationFee,
      languages: d.languages,
      consultationTypes: idx % 4 === 0 ? 'In-Person, Follow-up' : 'In-Person, Video Consultation, Follow-up',
      rating: Number((4.5 + (idx % 5) * 0.1).toFixed(1)),
      reviewCount: 25 + idx * 7,
      about: d.about,
      treatedSymptoms: JSON.stringify(d.treatedSymptoms),
      conditions: JSON.stringify(d.conditions),
      availableDays: 'Mon, Tue, Wed, Thu, Fri, Sat',
      availableSlots: '09:00 AM, 10:00 AM, 11:30 AM, 02:30 PM, 04:00 PM',
      slotDurationMins: 30,
      breakTimings: '01:00 PM - 02:00 PM',
      leaveDates: '',
      verified: true,
      isSyntheticDemo: true,
    };
  });

  ctx.doctors = await seedCollection(ctx, 'Doctors', 'doctorProfile', doctorPayloads);

  // Seed next 30 days of structured schedules per doctor using bounded batching
  const schedulePayloads: Record<string, any>[] = [];
  const daysToGenerate = ctx.counts.scheduleDaysPerDoctor;
  for (let i = 0; i < ctx.doctors.length; i++) {
    const doc = ctx.doctors[i];
    for (let dayOffset = 0; dayOffset < daysToGenerate; dayOffset++) {
      const dateStr = dateOffsetStr(dayOffset);
      const dayOfWeek = new Date(`${dateStr}T00:00:00.000Z`).getUTCDay();
      const isLeave = dayOfWeek === 0 || (i % 10 === 0 && dayOffset === 14);
      schedulePayloads.push({
        id: `sched-${doc.id}-${dateStr}`,
        doctorId: doc.id,
        hospitalId: doc.hospitalId,
        date: dateStr,
        workingHours: '09:00 AM - 05:00 PM',
        breakTimings: '01:00 PM - 02:00 PM',
        slots: isLeave ? JSON.stringify([]) : JSON.stringify(['09:00 AM', '10:00 AM', '11:30 AM', '02:30 PM', '04:00 PM']),
        slotDurationMins: 30,
        isLeave,
        leaveReason: isLeave ? (dayOfWeek === 0 ? 'Sunday Weekly Off' : 'CME Seminar Leave (Demo)') : null,
        isSyntheticDemo: true,
      });
    }
  }
  await seedCollection(ctx, 'Doctor Schedules', 'doctorSchedule', schedulePayloads);
}
