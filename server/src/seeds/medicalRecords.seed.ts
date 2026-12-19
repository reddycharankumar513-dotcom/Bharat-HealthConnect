import { dateOffsetStr, SeedContext, seedCollection } from './seedUtils.js';

const NOTIFICATION_TEMPLATES = [
  { cat: 'appointment', en: 'Appointment Confirmed', hi: 'अपॉइंटमेंट पुष्टि', te: 'అపాయింట్‌మెంట్ నిర్ధారణ', url: '/patient/appointments' },
  { cat: 'appointment', en: 'Appointment Cancelled', hi: 'अपॉइंटमेंट रद्द', te: 'అపాయింట్‌మెంట్ రద్దు', url: '/patient/appointments' },
  { cat: 'appointment', en: 'Upcoming Appointment Reminder', hi: 'आगामी अपॉइंटमेंट रिमाइंडर', te: 'అపాయింట్‌మెంట్ రిమైండర్', url: '/patient/appointments' },
  { cat: 'prescription', en: 'Digital Prescription Issued', hi: 'डिजिटल प्रिस्क्रिप्शन जारी', te: 'డిజిటల్ ప్రిస్క్రిప్షన్ జారీ', url: '/patient/records' },
  { cat: 'pharmacy', en: 'Prescription Medicines Dispensed', hi: 'प्रिस्क्रिप्शन दवाएं वितरित', te: 'మందులు పంపిణీ చేయబడ్డాయి', url: '/patient/records' },
  { cat: 'lab', en: 'Diagnostic Lab Request Created', hi: 'लैब जांच अनुरोध बना', te: 'ల్యాబ్ పరీక్ష అభ్యర్థన నమోదైంది', url: '/patient/reports' },
  { cat: 'lab', en: 'Laboratory Report Published', hi: 'लैब रिपोर्ट प्रकाशित', te: 'ల్యాబ్ రిపోర్ట్ ప్రచురించబడింది', url: '/patient/reports' },
  { cat: 'lab', en: 'Report Correction Published', hi: 'रिपोर्ट संशोधन प्रकाशित', te: 'రిపోర్ట్ సవరణ ప్రచురించబడింది', url: '/patient/reports' },
  { cat: 'pharmacy', en: 'Medicine Order Status Updated', hi: 'दवा ऑर्डर स्थिति अपडेट', te: 'మందుల ఆర్డర్ స్థితి నవీకరించబడింది', url: '/patient/orders' },
  { cat: 'inventory', en: 'Low Pharmacy Stock Alert', hi: 'कम स्टॉक चेतावनी', te: 'తక్కువ స్టాక్ హెచ్చరిక', url: '/pharmacy/inventory' },
  { cat: 'inventory', en: 'Batch Near-Expiry Alert', hi: 'समाप्ति चेतावनी', te: 'గడువు సమీప హెచ్చరిక', url: '/pharmacy/inventory' },
  { cat: 'supplier', en: 'Supplier Purchase Order Issued', hi: 'सप्लायर पीओ जारी', te: 'సప్లయర్ కొనుగోలు ఆర్డర్ జారీ', url: '/supplier' },
  { cat: 'consent', en: 'Doctor Consent Request', hi: 'डॉक्टर सहमति अनुरोध', te: 'డాక్టర్ సమ్మతి అభ్యర్థన', url: '/patient/records' },
  { cat: 'consent', en: 'Patient Consent Approved', hi: 'रोगी सहमति स्वीकृत', te: 'రోగి సమ్మతి ఆమోదించబడింది', url: '/patient/records' },
  { cat: 'consent', en: 'Patient Consent Revoked', hi: 'सहमति रद्द की गई', te: 'సమ్మతి రద్దు చేయబడింది', url: '/patient/records' },
  { cat: 'emergency', en: 'Simulated Emergency Request Logged', hi: 'सिम्युलेटेड आपातकालीन अनुरोध', te: 'అత్యవసర అభ్యర్థన (డెమో)', url: '/emergency' },
  { cat: 'admission', en: 'Hospital Admission Registered', hi: 'अस्पताल प्रवेश पंजीकृत', te: 'ఆసుపత్రి అడ్మిషన్ నమోదైంది', url: '/hospital/admissions' },
  { cat: 'admission', en: 'Discharge Summary Completed', hi: 'डिस्चार्ज सारांश पूर्ण', te: 'డిశ్చార్జ్ సారాంశం పూర్తయింది', url: '/patient/records' },
];

export async function seedMedicalRecordsAndNotifications(ctx: SeedContext): Promise<void> {
  // 1. Consolidated medical records linked directly to consultations and lab reports
  const docNameMap = new Map(ctx.doctorUsers.map((u) => [u.id, u.fullName]));
  const docById = new Map(ctx.doctors.map((d) => [d.id, d]));
  const hospNameMap = new Map(ctx.hospitals.map((h) => [h.id, h.name]));
  const labNameMap = new Map(ctx.labs.map((l) => [l.id, l.name]));

  const recordPayloads: Record<string, any>[] = [];
  for (let i = 0; i < ctx.consultations.length; i++) {
    const con = ctx.consultations[i];
    const doc = docById.get(con.doctorId);
    const docName = doc ? docNameMap.get(doc.userId) || 'Demo Doctor' : 'Demo Doctor';
    const hospName = hospNameMap.get(con.hospitalId) || 'Demo Hospital';
    recordPayloads.push({
      id: `seed-mrec-con-${String(i + 1).padStart(3, '0')}`,
      uniqueRecordId: con.consultationNumber || `BHC-CON-DEMO-${i + 1}`,
      patientId: con.patientId,
      recordType: 'CLINICAL_NOTE',
      title: `OPD Consultation — ${doc?.specialty || 'General'}`,
      summary: con.diagnosis,
      details: con.clinicalNotes,
      doctorName: docName,
      hospitalName: hospName,
      sourceOrganization: hospName,
      recordDate: dateOffsetStr(-1 - (i % 20)),
      recordVersion: 1,
      status: 'VERIFIED',
      isSyntheticDemo: true,
    });
  }

  for (let i = 0; i < Math.min(ctx.diagnosticReports.length, 40); i++) {
    const rep = ctx.diagnosticReports[i];
    const labName = labNameMap.get(rep.laboratoryId) || 'Demo Diagnostic Lab';
    recordPayloads.push({
      id: `seed-mrec-lab-${String(i + 1).padStart(3, '0')}`,
      uniqueRecordId: rep.reportNumber,
      patientId: rep.patientId,
      recordType: 'DIAGNOSTIC_REPORT',
      title: `Lab Report — ${rep.testName}`,
      summary: rep.summaryNotes,
      details: `Published diagnostic report ${rep.reportNumber} (${rep.sampleType})`,
      doctorName: rep.verifiedBy || 'Demo Pathologist',
      hospitalName: labName,
      sourceOrganization: labName,
      recordDate: rep.reportDate,
      recordVersion: rep.recordVersion || 1,
      status: 'PUBLISHED',
      isSyntheticDemo: true,
    });
  }
  await seedCollection(ctx, 'Medical Records', 'medicalRecord', recordPayloads);

  // 2. Seed 200 synthetic multilingual notifications across all 18 categories
  const notifPayloads: Record<string, any>[] = [];
  const targetRecipients = [
    ...ctx.patientUsers.slice(0, 10),
    ...ctx.doctorUsers.slice(0, 5),
    ctx.coreUsers['pharmacy@bharathealth.in'],
    ctx.coreUsers['laboratory@bharathealth.in'],
    ctx.coreUsers['hospital@aiims-hyd.in'],
    ctx.coreUsers['admin@bharathealth.in'],
  ].filter(Boolean);

  for (let i = 0; i < ctx.counts.notifications; i++) {
    const num = i + 1;
    const tpl = NOTIFICATION_TEMPLATES[i % NOTIFICATION_TEMPLATES.length];
    const recipient = targetRecipients[i % targetRecipients.length];
    const refHint = i % 2 === 0 ? `BHC-APT-DEMO-${num}` : `BHC-RX-DEMO-${num}`;

    notifPayloads.push({
      id: `seed-notif-${String(num).padStart(3, '0')}`,
      userId: recipient.id,
      title: `${tpl.en} (#${num})`,
      message: `Synthetic event alert (${refHint}): ${tpl.en} recorded cleanly in Bharat HealthConnect.`,
      category: tpl.cat,
      actionUrl: tpl.url,
      read: i % 3 === 0,
      translationsJson: JSON.stringify({
        en: { title: `${tpl.en} (#${num})`, message: `Event ${refHint}: ${tpl.en}.` },
        hi: { title: `${tpl.hi} (#${num})`, message: `ईवेंट ${refHint}: ${tpl.hi}।` },
        te: { title: `${tpl.te} (#${num})`, message: `ఈవెంట్ ${refHint}: ${tpl.te}.` },
      }),
      isSyntheticDemo: true,
    });
  }
  await seedCollection(ctx, 'Notifications', 'notification', notifPayloads);
}
