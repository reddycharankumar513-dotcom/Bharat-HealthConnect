import React, { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { useApp } from '../../context/AppContext';
import { t } from '../../utils/i18n';
import { api } from '../../services/api';
import { mockDoctors } from '../../data/mockDoctors';
import { mockDiagnosticTests } from '../../data/mockLabTests';
import { mockMedicalRecords } from '../../data/mockRecords';
import { Appointment, PrescriptionItem } from '../../types';
import { StatusBadge } from '../../components/common/StatusBadge';
import { DoctorConsultationModal } from './DoctorConsultationModal';
import { PdfViewerModal } from '../../components/common/PdfViewerModal';
import {
  Users,
  Calendar,
  Clock,
  Stethoscope,
  CheckCircle2,
  FileText,
  Activity,
  Search,
  Sparkles,
  ScanEye,
  FlaskConical,
  Pill,
  ShieldCheck,
  Plus,
  Trash2,
  AlertTriangle,
  Save,
  XCircle,
  Eye,
} from 'lucide-react';

type ClinicalTab = 'consultation' | 'history' | 'reports' | 'diagnostics' | 'prescription' | 'followup' | 'fhir';

export const DoctorDashboard: React.FC = () => {
  const { appointments, isAuthenticated, updateAppointmentStatus, showToast, language } = useApp();
  const doctor = mockDoctors[0];

  const [activeConsultation, setActiveConsultation] = useState<Appointment | null>(null);
  const [patientFilter, setPatientFilter] = useState('');
  const [statusFilter, setStatusFilter] = useState<'ALL' | 'PENDING' | 'COMPLETED'>('ALL');
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [centerTab, setCenterTab] = useState<ClinicalTab>('consultation');
  const [consentedRecords, setConsentedRecords] = useState<{ reports: any[]; prescriptions: any[]; medicalRecords?: any[]; error?: string } | null>(null);
  const [docPdfModal, setDocPdfModal] = useState<{ title: string; ref: string; endpoint: string; fileName: string; token?: string } | null>(null);
  const [fhirJsonInput, setFhirJsonInput] = useState('');
  const [fhirPreviewEntries, setFhirPreviewEntries] = useState<any[]>([]);
  const [fhirDoctorStatus, setFhirDoctorStatus] = useState<string | null>(null);
  const [consentPurpose, setConsentPurpose] = useState('Specialist Clinical Continuity & Prior Record Review');
  const [consentDays, setConsentDays] = useState(30);

  const loadConsentedRecords = async (patientId?: string) => {
    if (!patientId || !isAuthenticated) return;
    const res = await api.get(`/v1/patients/${encodeURIComponent(patientId)}/records`);
    if (res.success && res.records) {
      setConsentedRecords({
        reports: res.records.diagnosticReports || [],
        prescriptions: res.records.prescriptionRecords || [],
        medicalRecords: res.records.medicalRecords || [],
      });
    } else {
      setConsentedRecords({ reports: [], prescriptions: [], error: res.message || 'Active ABHA patient consent required to load clinical records.' });
    }
  };

  const handleUploadFhirFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const text = String(reader.result || '');
      setFhirJsonInput(text);
      try {
        const parsed = JSON.parse(text);
        setFhirPreviewEntries(Array.isArray(parsed?.entry) ? parsed.entry.map((x: any) => x.resource).filter(Boolean) : []);
      } catch {
        setFhirPreviewEntries([]);
      }
    };
    reader.readAsText(file);
  };

  const handleRequestPatientConsent = async (patientId?: string) => {
    if (!patientId) return;
    const res = await api.post('/records/consent/request', {
      patientId,
      categories: ['MEDICAL_HISTORY', 'CONSULTATIONS', 'PRESCRIPTIONS', 'DIAGNOSTIC_REPORTS'],
      purpose: consentPurpose,
      durationDays: consentDays,
    });
    if (res.success) {
      showToast('Patient consent request sent and notification delivered.', 'success');
      setFhirDoctorStatus(`Consent request sent (${consentDays} days, status: PENDING). Patient approval required before FHIR import.`);
    } else {
      showToast(res.message || 'Unable to request patient consent.', 'error');
    }
  };

  const handleValidateAndImportFhir = async (patientId?: string) => {
    if (!patientId || !fhirJsonInput.trim()) return;
    try {
      const parsed = JSON.parse(fhirJsonInput);
      setFhirPreviewEntries(Array.isArray(parsed?.entry) ? parsed.entry.map((x: any) => x.resource).filter(Boolean) : []);
      const vRes = await api.post('/v1/fhir/hapi/validate', { fhirBundle: parsed });
      if (!vRes.success || vRes.valid === false) {
        setFhirDoctorStatus(`FHIR Validation failed: ${(vRes.issues || []).join('; ')}`);
        return;
      }
      const iRes = await api.post('/v1/fhir/import', { patientId, fhirBundle: parsed });
      if (iRes.success) {
        setFhirDoctorStatus(iRes.message || `Imported ${iRes.importedCount} record(s), skipped ${iRes.skippedDuplicatesCount} duplicate(s).`);
        showToast(`Imported ${iRes.importedCount} FHIR record(s)`, 'success');
        loadConsentedRecords(patientId);
      } else {
        setFhirDoctorStatus(iRes.message || 'Consent required or import rejected.');
        showToast(iRes.message || 'FHIR import blocked', 'error');
      }
    } catch {
      showToast('Invalid FHIR JSON bundle syntax.', 'error');
    }
  };

  // Interactive clinical & Rx state for the selected appointment
  const [clinicalNotes, setClinicalNotes] = useState('');
  const [medSearch, setMedSearch] = useState('');
  const [rxItems, setRxItems] = useState<PrescriptionItem[]>([
    {
      id: 'rx-1',
      medicineName: 'Paracetamol 650mg Tablet',
      dosage: '1 Tablet',
      frequency: 'SOS (max 3/day)',
      duration: '3 Days',
      instructions: 'Take after meals if fever > 100°F',
    },
  ]);
  const [rxApprovedByDoc, setRxApprovedByDoc] = useState(false);
  const [selectedLabs, setSelectedLabs] = useState<string[]>([]);
  const [followUpDate, setFollowUpDate] = useState('');

  // Right panel AI findings review status (Approve / Edit / Reject)
  const [aiDecision, setAiDecision] = useState<Record<string, 'PENDING' | 'APPROVED' | 'EDITED' | 'REJECTED'>>({});
  const [aiEditedText, setAiEditedText] = useState<Record<string, string>>({});
  const [editingAi, setEditingAi] = useState(false);

  const doctorAppointments = useMemo(
    () => appointments.filter((a) => a.doctorId === doctor.id || a.doctorName.includes('Rajeshwar')),
    [appointments, doctor.id]
  );

  const filteredQueue = useMemo(() => {
    const q = patientFilter.trim().toLowerCase();
    return doctorAppointments.filter((a) => {
      const textOk =
        !q ||
        a.patientName.toLowerCase().includes(q) ||
        (a.symptoms || '').toLowerCase().includes(q);
      const statusOk =
        statusFilter === 'ALL'
          ? true
          : statusFilter === 'COMPLETED'
            ? a.status === 'Completed'
            : a.status !== 'Completed';
      return textOk && statusOk;
    });
  }, [doctorAppointments, patientFilter, statusFilter]);

  const activePatient =
    filteredQueue.find((a) => a.id === selectedId) ||
    doctorAppointments.find((a) => a.id === selectedId) ||
    filteredQueue[0] ||
    doctorAppointments[0] ||
    null;

  const scheduledCount = doctorAppointments.filter((a) => a.status === 'Scheduled').length;
  const inConsultationCount = doctorAppointments.filter(
    (a) => a.status === 'In Consultation' || a.status === 'Checked In'
  ).length;
  const completedCount = doctorAppointments.filter((a) => a.status === 'Completed').length;

  const addRxRow = () => {
    setRxItems((prev) => [
      ...prev,
      {
        id: `rx-${Date.now()}`,
        medicineName: medSearch.trim() || '',
        dosage: '1 Tablet',
        frequency: 'Once daily',
        duration: '5 Days',
        instructions: 'After meals',
      },
    ]);
    setMedSearch('');
  };

  const updateRxField = (id: string, field: keyof PrescriptionItem, value: string) => {
    setRxItems((prev) => prev.map((r) => (r.id === id ? { ...r, [field]: value } : r)));
  };

  const removeRxRow = (id: string) => {
    setRxItems((prev) => prev.filter((r) => r.id !== id));
  };

  const handleSaveDraft = () => {
    showToast(`Draft notes saved for ${activePatient?.patientName || 'active patient'}.`, 'info');
  };

  const handleCompleteInline = async () => {
    if (!activePatient) return;
    if (!rxApprovedByDoc && rxItems.some((r) => r.medicineName.trim())) {
      showToast('Doctor approval checkbox is required before issuing prescription.', 'error');
      setCenterTab('prescription');
      return;
    }

    const summary = `${clinicalNotes || 'Clinical exam completed.'}\nRx: ${rxItems
      .map((r) => r.medicineName)
      .filter(Boolean)
      .join(', ')}${selectedLabs.length ? `\nLabs: ${selectedLabs.join(', ')}` : ''}${
      followUpDate ? `\nFollow-up: ${followUpDate}` : ''
    }`;

    if (isAuthenticated && !activePatient.id.startsWith('apt-')) {
      const res = await api.patch(`/appointments/${activePatient.id}/status`, {
        status: 'Completed',
        clinicalNotes: summary,
        diagnosis: clinicalNotes.slice(0, 120) || 'OPD Clinical Consultation',
        prescriptions: rxItems,
        labReferrals: selectedLabs,
        followUpDate,
      });
      if (!res.success) {
        showToast(res.message || 'Unable to commit consultation.', 'error');
        return;
      }
    } else {
      updateAppointmentStatus(activePatient.id, 'Completed', summary);
    }
    showToast(`Consultation finalized for ${activePatient.patientName}.`, 'success');
  };

  const currentDecision = activePatient ? aiDecision[activePatient.id] || 'PENDING' : 'PENDING';
  const defaultInsight = activePatient
    ? `Symptom context: ${activePatient.symptoms || 'Routine follow-up'}. Check known allergies before prescribing antibiotics or NSAIDs.`
    : 'Select a patient from the queue to inspect AI-assisted clinical context.';

  return (
    <div className="space-y-5 pb-12">
      {/* Header Banner */}
      <div className="bg-white dark:bg-[#101C26] rounded-2xl border border-slate-200 dark:border-slate-800 p-5 shadow-subtle flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 min-w-0">
        <div className="flex items-center gap-4 min-w-0">
          <img
            src={doctor.avatar}
            alt={doctor.name}
            className="w-14 h-14 rounded-2xl object-cover border border-blue-200 dark:border-slate-700 shrink-0"
          />
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <span className="px-2.5 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wider bg-blue-50 dark:bg-blue-950/60 text-[#2563EB] dark:text-[#22D3EE] border border-blue-200 dark:border-blue-800">
                {t('doctorDashboard', language)}
              </span>
              <span className="text-xs font-mono text-[#475569] dark:text-slate-400">MCI-REG: 44102</span>
            </div>
            <h1 className="font-display text-xl sm:text-2xl font-extrabold text-[#080F20] dark:text-white mt-0.5 truncate">
              {doctor.name}
            </h1>
            <p className="text-xs text-[#475569] dark:text-slate-400 truncate">
              {doctor.specialty} &bull; {doctor.hospitalName} &bull; Queue: {scheduledCount} Scheduled / {inConsultationCount} Waiting / {completedCount} Done
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <Link
            to="/doctor/inpatients"
            className="px-3.5 py-2 bg-[#F5F7FA] dark:bg-[#080F20] border border-slate-200 dark:border-slate-700 text-[#080F20] dark:text-white font-bold text-xs rounded-xl flex items-center gap-1.5"
          >
            <Activity className="w-3.5 h-3.5 text-[#0D9488]" />
            <span>Ward Rounds</span>
          </Link>
          <Link
            to="/doctor/appointments"
            className="px-4 py-2 bg-[#2563EB] hover:bg-[#1D4ED8] text-white font-bold text-xs rounded-xl flex items-center gap-1.5"
          >
            <Calendar className="w-4 h-4" />
            <span>Full Schedule</span>
          </Link>
        </div>
      </div>

      {/* THREE-PANEL WORKSTATION */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        {/* LEFT PANEL: Patient Queue & Token Status */}
        <section className="lg:col-span-3 bg-white dark:bg-[#101C26] rounded-2xl border border-slate-200 dark:border-slate-800 p-4 shadow-subtle space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="text-xs font-extrabold uppercase tracking-wider text-[#2563EB] flex items-center gap-1.5">
              <Users className="w-3.5 h-3.5" />
              <span>Patient Queue ({filteredQueue.length})</span>
            </h2>
          </div>

          <div className="relative">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={patientFilter}
              onChange={(e) => setPatientFilter(e.target.value)}
              placeholder="Search patient or symptom..."
              className="w-full pl-8 pr-3 py-2 rounded-xl bg-[#F5F7FA] dark:bg-[#080F20] border border-slate-200 dark:border-slate-700 text-xs"
            />
          </div>

          <div className="flex gap-1 text-[10px]">
            {(['ALL', 'PENDING', 'COMPLETED'] as const).map((f) => (
              <button
                key={f}
                type="button"
                onClick={() => setStatusFilter(f)}
                className={`flex-1 py-1 rounded-lg font-bold ${
                  statusFilter === f
                    ? 'bg-[#2563EB] text-white'
                    : 'bg-[#F5F7FA] dark:bg-[#080F20] text-[#475569] dark:text-slate-300'
                }`}
              >
                {f}
              </button>
            ))}
          </div>

          <div className="space-y-2 max-h-[490px] overflow-y-auto pr-1">
            {filteredQueue.map((apt, idx) => {
              const isSelected = activePatient?.id === apt.id;
              return (
                <button
                  key={apt.id}
                  type="button"
                  onClick={() => setSelectedId(apt.id)}
                  className={`w-full text-left p-3 rounded-xl border transition-all space-y-1 ${
                    isSelected
                      ? 'bg-blue-50/70 dark:bg-blue-950/40 border-[#2563EB]'
                      : 'bg-[#F5F7FA] dark:bg-[#080F20] border-slate-200/80 dark:border-slate-800 hover:border-slate-300'
                  }`}
                >
                  <div className="flex items-center justify-between gap-1">
                    <span className="font-mono text-[10px] font-bold text-[#2563EB]">OPD-{101 + idx}</span>
                    <StatusBadge status={apt.status} />
                  </div>
                  <div className="font-bold text-xs text-[#080F20] dark:text-white truncate">{apt.patientName}</div>
                  <div className="flex items-center gap-1.5 text-[10px] text-slate-500">
                    <Clock className="w-3 h-3 text-[#0D9488]" />
                    <span>{apt.timeSlot} &bull; {apt.type}</span>
                  </div>
                </button>
              );
            })}
          </div>
        </section>

        {/* CENTER PANEL: Tabbed Consultation, History, Reports, Diagnostics, Rx Editor, Follow-Up */}
        <section className="lg:col-span-6 bg-white dark:bg-[#101C26] rounded-2xl border border-slate-200 dark:border-slate-800 p-5 shadow-subtle space-y-4">
          {activePatient ? (
            <>
              {/* Patient Header Strip */}
              <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-slate-100 dark:border-slate-800">
                <div>
                  <div className="flex items-center gap-2">
                    <h2 className="text-base font-bold text-[#080F20] dark:text-white">{activePatient.patientName}</h2>
                    <span className="font-mono text-[10px] px-2 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300">
                      MRN: #{activePatient.id.slice(0, 8)}
                    </span>
                  </div>
                  <p className="text-[11px] text-[#475569] dark:text-slate-400">
                    {activePatient.date} &bull; {activePatient.timeSlot} &bull; {activePatient.type}
                  </p>
                </div>
                <div className="px-2.5 py-1 rounded-lg bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800 text-[11px] font-bold text-amber-900 dark:text-amber-200 flex items-center gap-1">
                  <AlertTriangle className="w-3.5 h-3.5 text-amber-600" />
                  <span>Allergies: Penicillin, Sulfa</span>
                </div>
              </div>

              {/* 6 Clinical Workspace Tabs */}
              <div className="flex flex-wrap gap-1.5 text-[11px] border-b border-slate-100 dark:border-slate-800 pb-3">
                {[
                  { id: 'consultation', label: 'Consultation' },
                  { id: 'history', label: 'Medical History' },
                  { id: 'reports', label: 'Reports' },
                  { id: 'diagnostics', label: 'Diagnostics' },
                  { id: 'prescription', label: 'Prescription' },
                  { id: 'followup', label: 'Follow-up' },
                  { id: 'fhir', label: 'FHIR Import & Consent' },
                ].map((t) => (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => setCenterTab(t.id as ClinicalTab)}
                    className={`px-3 py-1.5 rounded-xl font-bold transition-colors ${
                      centerTab === t.id
                        ? 'bg-[#2563EB] text-white'
                        : 'bg-[#F5F7FA] dark:bg-[#080F20] text-[#475569] dark:text-slate-300 hover:bg-slate-200/70'
                    }`}
                  >
                    {t.label}
                  </button>
                ))}
              </div>

              {/* Tab Content */}
              {centerTab === 'consultation' && (
                <div className="space-y-3 text-xs">
                  <div className="p-3 rounded-xl bg-[#F5F7FA] dark:bg-[#080F20] border border-slate-200/80 dark:border-slate-800">
                    <span className="text-[10px] font-bold uppercase text-slate-400 block">Chief Complaint</span>
                    <p className="font-semibold text-[#080F20] dark:text-white mt-0.5">
                      {activePatient.symptoms || 'Routine outpatient assessment'}
                    </p>
                  </div>
                  <div>
                    <label className="text-[11px] font-bold text-[#080F20] dark:text-white block mb-1">
                      Clinical Examination &amp; Diagnosis Notes
                    </label>
                    <textarea
                      rows={4}
                      value={clinicalNotes}
                      onChange={(e) => setClinicalNotes(e.target.value)}
                      placeholder="Enter subjective symptoms, vitals assessment, and provisional clinical notes..."
                      className="w-full p-3 rounded-xl bg-[#F5F7FA] dark:bg-[#080F20] border border-slate-200 dark:border-slate-700 text-xs"
                    />
                  </div>
                </div>
              )}

              {centerTab === 'history' && (
                <div className="space-y-2.5 text-xs">
                  {mockMedicalRecords.slice(0, 3).map((rec) => (
                    <div key={rec.id} className="p-3 rounded-xl bg-[#F5F7FA] dark:bg-[#080F20] border border-slate-200 dark:border-slate-800">
                      <div className="flex justify-between font-bold">
                        <span>{rec.title}</span>
                        <span className="text-[10px] text-slate-500">{rec.date}</span>
                      </div>
                      <p className="text-[11px] text-[#475569] dark:text-slate-400 mt-1">{rec.summary}</p>
                    </div>
                  ))}
                </div>
              )}

              {centerTab === 'reports' && (
                <div className="space-y-3 text-xs">
                  <div className="p-4 rounded-xl bg-[#F5F7FA] dark:bg-[#080F20] border border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <div className="font-bold">Diagnostic &amp; Imaging Results</div>
                      <p className="text-[11px] text-slate-500">Fetch consent-authorized lab reports &amp; past prescriptions or open Medical Vision.</p>
                    </div>
                    <div className="flex gap-2">
                      {isAuthenticated && activePatient?.patientId && (
                        <button
                          type="button"
                          onClick={() => loadConsentedRecords(activePatient.patientId)}
                          className="px-3 py-1.5 rounded-lg bg-teal-600 text-white font-bold text-[11px]"
                        >
                          Load Consented Records
                        </button>
                      )}
                      <Link to="/vision" className="px-3 py-1.5 rounded-lg bg-[#2563EB] text-white font-bold text-[11px]">
                        Open Imaging
                      </Link>
                    </div>
                  </div>
                  {consentedRecords?.error && (
                    <div className="p-3 rounded-xl bg-amber-50 border border-amber-200 text-amber-900 text-[11px] font-medium">
                      {consentedRecords.error}
                    </div>
                  )}
                  {(consentedRecords?.reports || []).map((rep: any) => (
                    <div key={rep.id} className="p-3 rounded-xl border border-slate-200 dark:border-slate-800 flex items-center justify-between gap-2">
                      <div>
                        <span className="font-mono text-[10px] font-bold text-teal-700">{rep.reportNumber || rep.id}</span>
                        <div className="font-bold">{rep.testName}</div>
                        <div className="text-[11px] text-slate-500">{rep.reportDate} &bull; {rep.status}</div>
                      </div>
                      <button
                        type="button"
                        onClick={() => setDocPdfModal({
                          title: `${rep.testName} (${rep.reportNumber || rep.id})`,
                          ref: rep.reportNumber || rep.id,
                          endpoint: `/v1/labs/reports/${rep.id}/pdf`,
                          fileName: `${rep.reportNumber || rep.id}.pdf`,
                          token: rep.verificationToken || rep.reportNumber,
                        })}
                        className="px-3 py-1.5 rounded-lg bg-teal-600 text-white font-bold text-[11px] inline-flex items-center gap-1"
                      >
                        <Eye className="w-3.5 h-3.5" /> View PDF
                      </button>
                    </div>
                  ))}
                  {(consentedRecords?.prescriptions || []).map((rx: any) => (
                    <div key={rx.id} className="p-3 rounded-xl border border-slate-200 dark:border-slate-800 flex items-center justify-between gap-2">
                      <div>
                        <span className="font-mono text-[10px] font-bold text-indigo-700">{rx.prescriptionNumber}</span>
                        <div className="font-bold">{rx.diagnosis || 'Prescription'}</div>
                        <div className="text-[11px] text-slate-500">{rx.status}</div>
                      </div>
                      <button
                        type="button"
                        onClick={() => setDocPdfModal({
                          title: `Prescription ${rx.prescriptionNumber}`,
                          ref: rx.prescriptionNumber,
                          endpoint: `/v1/prescriptions/${rx.id}/pdf`,
                          fileName: `${rx.prescriptionNumber}.pdf`,
                          token: rx.verificationToken || rx.prescriptionNumber,
                        })}
                        className="px-3 py-1.5 rounded-lg bg-slate-800 text-white font-bold text-[11px] inline-flex items-center gap-1"
                      >
                        <Eye className="w-3.5 h-3.5" /> View Rx PDF
                      </button>
                    </div>
                  ))}
                </div>
              )}

              {centerTab === 'diagnostics' && (
                <div className="space-y-2 text-xs">
                  <div className="font-bold text-[#080F20] dark:text-white">Select Diagnostic Lab Referrals</div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 max-h-52 overflow-y-auto">
                    {mockDiagnosticTests.slice(0, 6).map((test) => {
                      const checked = selectedLabs.includes(test.name);
                      return (
                        <button
                          key={test.id}
                          type="button"
                          onClick={() =>
                            setSelectedLabs((p) => (checked ? p.filter((x) => x !== test.name) : [...p, test.name]))
                          }
                          className={`p-2.5 rounded-xl border text-left transition-colors ${
                            checked
                              ? 'bg-blue-50 dark:bg-blue-950/50 border-[#2563EB] font-bold'
                              : 'bg-[#F5F7FA] dark:bg-[#080F20] border-slate-200 dark:border-slate-800'
                          }`}
                        >
                          <div className="truncate">{test.name}</div>
                          <div className="text-[10px] text-slate-500">{test.category}</div>
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}

              {centerTab === 'prescription' && (
                <div className="space-y-3 text-xs">
                  <div className="flex gap-2">
                    <input
                      type="text"
                      value={medSearch}
                      onChange={(e) => setMedSearch(e.target.value)}
                      placeholder="Search or enter medicine formulation..."
                      className="flex-1 p-2 rounded-xl bg-[#F5F7FA] dark:bg-[#080F20] border border-slate-200 dark:border-slate-700"
                    />
                    <button
                      type="button"
                      onClick={addRxRow}
                      className="px-3 py-2 rounded-xl bg-[#0D9488] text-white font-bold inline-flex items-center gap-1"
                    >
                      <Plus className="w-3.5 h-3.5" /> Add
                    </button>
                  </div>

                  <div className="space-y-2 max-h-56 overflow-y-auto">
                    {rxItems.map((row) => (
                      <div key={row.id} className="p-2.5 rounded-xl bg-[#F5F7FA] dark:bg-[#080F20] border border-slate-200 dark:border-slate-800 grid grid-cols-1 sm:grid-cols-12 gap-2 items-center">
                        <input
                          value={row.medicineName}
                          onChange={(e) => updateRxField(row.id, 'medicineName', e.target.value)}
                          placeholder="Medicine name"
                          className="sm:col-span-4 p-1.5 rounded-lg bg-white dark:bg-[#101C26] border border-slate-200 dark:border-slate-700 font-semibold"
                        />
                        <input
                          value={row.dosage}
                          onChange={(e) => updateRxField(row.id, 'dosage', e.target.value)}
                          placeholder="Dosage"
                          className="sm:col-span-2 p-1.5 rounded-lg bg-white dark:bg-[#101C26] border border-slate-200 dark:border-slate-700"
                        />
                        <input
                          value={row.frequency}
                          onChange={(e) => updateRxField(row.id, 'frequency', e.target.value)}
                          placeholder="Frequency"
                          className="sm:col-span-3 p-1.5 rounded-lg bg-white dark:bg-[#101C26] border border-slate-200 dark:border-slate-700"
                        />
                        <input
                          value={row.duration}
                          onChange={(e) => updateRxField(row.id, 'duration', e.target.value)}
                          placeholder="Days"
                          className="sm:col-span-2 p-1.5 rounded-lg bg-white dark:bg-[#101C26] border border-slate-200 dark:border-slate-700"
                        />
                        <button
                          type="button"
                          onClick={() => removeRxRow(row.id)}
                          aria-label="Remove medicine"
                          className="sm:col-span-1 text-rose-600 flex justify-center"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    ))}
                  </div>

                  <label className="flex items-center gap-2 pt-1 cursor-pointer font-semibold text-[#080F20] dark:text-white">
                    <input
                      type="checkbox"
                      checked={rxApprovedByDoc}
                      onChange={(e) => setRxApprovedByDoc(e.target.checked)}
                      className="rounded text-[#0D9488]"
                    />
                    <span>I verify medication dosage, allergies, and approve this e-Prescription</span>
                  </label>
                </div>
              )}

              {centerTab === 'followup' && (
                <div className="space-y-3 text-xs">
                  <label className="font-bold text-[#080F20] dark:text-white block">Schedule Next Follow-Up Date</label>
                  <input
                    type="date"
                    value={followUpDate}
                    onChange={(e) => setFollowUpDate(e.target.value)}
                    className="p-2.5 rounded-xl bg-[#F5F7FA] dark:bg-[#080F20] border border-slate-200 dark:border-slate-700"
                  />
                </div>
              )}

              {centerTab === 'fhir' && (
                <div className="space-y-3 text-xs">
                  <div className="p-3 rounded-xl bg-blue-50/70 dark:bg-blue-950/30 border border-blue-200 dark:border-blue-800 space-y-2">
                    <div className="font-bold text-slate-900 dark:text-white">
                      Request Patient Record Access Consent ({activePatient.patientName})
                    </div>
                    <div className="flex flex-wrap gap-2">
                      <input
                        type="text"
                        value={consentPurpose}
                        onChange={(e) => setConsentPurpose(e.target.value)}
                        placeholder="Clinical purpose for access..."
                        className="flex-1 min-w-[180px] p-2 rounded-xl border border-slate-200 bg-white dark:bg-[#080F20]"
                      />
                      <select
                        value={consentDays}
                        onChange={(e) => setConsentDays(Number(e.target.value))}
                        className="p-2 rounded-xl border border-slate-200 bg-white dark:bg-[#080F20] font-semibold"
                      >
                        <option value={7}>7 Days</option>
                        <option value={30}>30 Days</option>
                        <option value={90}>90 Days</option>
                      </select>
                      <button
                        type="button"
                        onClick={() => handleRequestPatientConsent(activePatient.patientId || activePatient.id)}
                        className="px-3.5 py-2 rounded-xl bg-teal-600 text-white font-bold"
                      >
                        Request Consent
                      </button>
                    </div>
                  </div>

                  <div className="space-y-2">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <label className="font-bold text-[#080F20] dark:text-white">
                        Import External HL7 FHIR R4 Bundle (.json)
                      </label>
                      <input
                        type="file"
                        accept=".json,application/json,application/fhir+json"
                        onChange={handleUploadFhirFile}
                        className="text-[11px]"
                      />
                    </div>
                    <textarea
                      rows={5}
                      value={fhirJsonInput}
                      onChange={(e) => {
                        const val = e.target.value;
                        setFhirJsonInput(val);
                        try {
                          const p = JSON.parse(val);
                          setFhirPreviewEntries(Array.isArray(p?.entry) ? p.entry.map((x: any) => x.resource).filter(Boolean) : []);
                        } catch {
                          setFhirPreviewEntries([]);
                        }
                      }}
                      placeholder='Upload or paste {"resourceType":"Bundle","entry":[...]}'
                      className="w-full p-2.5 rounded-xl bg-[#F5F7FA] dark:bg-[#080F20] border border-slate-200 dark:border-slate-700 font-mono text-[11px]"
                    />
                    {fhirPreviewEntries.length > 0 && (
                      <div className="p-2.5 rounded-xl bg-slate-50 border border-slate-200 max-h-28 overflow-y-auto space-y-1">
                        <div className="font-bold text-[10px] uppercase text-slate-500">
                          Bundle Preview ({fhirPreviewEntries.length} Resources)
                        </div>
                        {fhirPreviewEntries.slice(0, 8).map((resItem: any, i: number) => (
                          <div key={i} className="text-[11px] flex justify-between gap-2">
                            <span className="font-mono font-bold text-teal-700">
                              {resItem.resourceType}/{resItem.id || 'ext'}
                            </span>
                            <span className="truncate text-slate-600">
                              {resItem.code?.text || resItem.medicationCodeableConcept?.text || resItem.name?.[0]?.text || resItem.status || 'Resource'}
                            </span>
                          </div>
                        ))}
                      </div>
                    )}
                    {fhirDoctorStatus && (
                      <div className="p-2.5 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-900 text-[11px] font-medium">
                        {fhirDoctorStatus}
                      </div>
                    )}
                    <button
                      type="button"
                      onClick={() => handleValidateAndImportFhir(activePatient.patientId || activePatient.id)}
                      disabled={!fhirJsonInput.trim()}
                      className="px-4 py-2 rounded-xl bg-[#2563EB] text-white font-bold disabled:opacity-40"
                    >
                      Validate &amp; Import Consented FHIR Bundle
                    </button>
                  </div>

                  {(consentedRecords?.medicalRecords || []).length > 0 && (
                    <div className="space-y-1.5 pt-2">
                      <div className="font-bold text-[11px] text-slate-600">Consented &amp; Imported Clinical Provenance</div>
                      {(consentedRecords?.medicalRecords || []).slice(0, 5).map((mr: any) => (
                        <div key={mr.id} className="p-2.5 rounded-xl bg-slate-50 border border-slate-200 text-[11px]">
                          <div className="font-bold text-slate-900">{mr.title}</div>
                          <div className="text-slate-500">
                            ID: {mr.uniqueRecordId || mr.id} &bull; Source: {mr.recordSource || mr.hospitalName} &bull; Date: {mr.recordDate}
                            {mr.importedAt ? ` • Imported: ${new Date(mr.importedAt).toLocaleDateString('en-IN')}` : ''}
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}

              {/* Bottom Clinical Action Bar */}
              <div className="pt-3 border-t border-slate-100 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2 text-[11px]">
                <div className="flex flex-wrap gap-1.5">
                  <button
                    type="button"
                    onClick={handleSaveDraft}
                    className="px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 font-bold inline-flex items-center gap-1"
                  >
                    <Save className="w-3.5 h-3.5" /> Save Draft
                  </button>
                  <button
                    type="button"
                    onClick={() => setCenterTab('diagnostics')}
                    className="px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 font-bold inline-flex items-center gap-1"
                  >
                    <FlaskConical className="w-3.5 h-3.5 text-[#2563EB]" /> Request Lab
                  </button>
                  <button
                    type="button"
                    onClick={() => setActiveConsultation(activePatient)}
                    className="px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 font-bold inline-flex items-center gap-1"
                  >
                    <Pill className="w-3.5 h-3.5 text-[#0D9488]" /> Full Rx Modal
                  </button>
                  <button
                    type="button"
                    onClick={() => setCenterTab('followup')}
                    className="px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 font-bold"
                  >
                    Follow-up
                  </button>
                </div>

                {activePatient.status !== 'Completed' ? (
                  <button
                    type="button"
                    onClick={handleCompleteInline}
                    className="px-4 py-2 rounded-xl bg-[#0D9488] hover:bg-[#0F766E] text-white font-bold inline-flex items-center gap-1.5"
                  >
                    <CheckCircle2 className="w-3.5 h-3.5" />
                    <span>Complete Consultation</span>
                  </button>
                ) : (
                  <span className="px-3 py-1.5 rounded-lg bg-emerald-50 text-emerald-700 font-bold">
                    Completed ✓
                  </span>
                )}
              </div>
            </>
          ) : (
            <div className="p-8 text-center text-xs text-slate-400">No appointments in OPD queue.</div>
          )}
        </section>

        {/* RIGHT PANEL: AI Clinical Insights with Approve / Edit / Reject Controls */}
        <section className="lg:col-span-3 bg-white dark:bg-[#101C26] rounded-2xl border border-slate-200 dark:border-slate-800 p-4 shadow-subtle space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="text-xs font-extrabold uppercase tracking-wider text-[#2563EB] flex items-center gap-1.5">
              <Sparkles className="w-3.5 h-3.5 text-[#0D9488]" />
              <span>AI Clinical Insights</span>
            </h2>
            <span className="px-2 py-0.5 rounded-full bg-amber-100 text-amber-900 text-[10px] font-bold">
              {currentDecision}
            </span>
          </div>

          <div className="p-3 rounded-xl bg-[#F5F7FA] dark:bg-[#080F20] border border-slate-200 dark:border-slate-800 text-[11px] space-y-2">
            <div className="flex items-center gap-1.5 font-bold text-[#080F20] dark:text-white">
              <ShieldCheck className="w-3.5 h-3.5 text-[#0D9488]" />
              <span>Preliminary AI Context (Clinician Review Required)</span>
            </div>
            {editingAi && activePatient ? (
              <textarea
                rows={3}
                value={aiEditedText[activePatient.id] ?? defaultInsight}
                onChange={(e) =>
                  setAiEditedText((p) => ({ ...p, [activePatient.id]: e.target.value }))
                }
                className="w-full p-2 rounded-lg bg-white dark:bg-[#101C26] border border-slate-300 dark:border-slate-700 text-[11px]"
              />
            ) : (
              <p className="text-[#475569] dark:text-slate-300 leading-relaxed">
                {activePatient ? aiEditedText[activePatient.id] || defaultInsight : defaultInsight}
              </p>
            )}

            {activePatient && (
              <div className="grid grid-cols-3 gap-1.5 pt-1 text-[10px]">
                <button
                  type="button"
                  onClick={() => {
                    setEditingAi(false);
                    setAiDecision((p) => ({ ...p, [activePatient.id]: 'APPROVED' }));
                    showToast('AI insight verified by clinician.', 'success');
                  }}
                  className="py-1.5 rounded-lg bg-[#16A34A] text-white font-bold"
                >
                  Approve
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setEditingAi((e) => !e);
                    setAiDecision((p) => ({ ...p, [activePatient.id]: 'EDITED' }));
                  }}
                  className="py-1.5 rounded-lg bg-[#2563EB] text-white font-bold"
                >
                  Edit
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setEditingAi(false);
                    setAiDecision((p) => ({ ...p, [activePatient.id]: 'REJECTED' }));
                    showToast('AI consideration dismissed by clinician.', 'info');
                  }}
                  className="py-1.5 rounded-lg bg-rose-600 text-white font-bold inline-flex items-center justify-center gap-0.5"
                >
                  <XCircle className="w-3 h-3" /> Reject
                </button>
              </div>
            )}
          </div>

          <div className="space-y-2 pt-1 text-xs">
            <Link
              to="/vision"
              className="flex items-center justify-between p-2.5 rounded-xl bg-[#F5F7FA] dark:bg-[#080F20] border border-slate-200 dark:border-slate-800 font-semibold hover:border-[#2563EB]"
            >
              <span className="inline-flex items-center gap-2">
                <ScanEye className="w-4 h-4 text-[#2563EB]" /> Medical Vision Findings
              </span>
            </Link>
            <Link
              to="/assistant"
              className="flex items-center justify-between p-2.5 rounded-xl bg-[#F5F7FA] dark:bg-[#080F20] border border-slate-200 dark:border-slate-800 font-semibold hover:border-[#0D9488]"
            >
              <span className="inline-flex items-center gap-2">
                <Stethoscope className="w-4 h-4 text-[#0D9488]" /> AI Clinical Copilot
              </span>
            </Link>
            <Link
              to="/doctor/telemedicine"
              className="flex items-center justify-between p-2.5 rounded-xl bg-[#F5F7FA] dark:bg-[#080F20] border border-slate-200 dark:border-slate-800 font-semibold hover:border-[#2563EB]"
            >
              <span className="inline-flex items-center gap-2">
                <FileText className="w-4 h-4 text-[#16A34A]" /> Telemedicine Room
              </span>
            </Link>
          </div>
        </section>
      </div>

      {/* Preserved Full Consultation Modal */}
      <DoctorConsultationModal
        isOpen={!!activeConsultation}
        onClose={() => setActiveConsultation(null)}
        appointment={activeConsultation}
      />
      {docPdfModal && (
        <PdfViewerModal
          isOpen={!!docPdfModal}
          onClose={() => setDocPdfModal(null)}
          title={docPdfModal.title}
          referenceNumber={docPdfModal.ref}
          pdfEndpoint={docPdfModal.endpoint}
          fileName={docPdfModal.fileName}
          verificationToken={docPdfModal.token}
        />
      )}
    </div>
  );
};
