import React, { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { api } from '../../services/api';
import { useApp } from '../../context/AppContext';
import { t } from '../../utils/i18n';
import { PdfViewerModal } from '../../components/common/PdfViewerModal';
import {
  FileText,
  Pill,
  ShieldAlert,
  Download,
  Lock,
  Calendar,
  Eye,
  Plus,
  CheckCircle2,
  History,
  ShieldCheck,
  Search
} from 'lucide-react';

export const PatientMedicalRecordsPage: React.FC = () => {
  const { patientProfile, showToast, language } = useApp();
  const navigate = useNavigate();
  const [activeTab, setActiveTab] = useState<'records' | 'appointments' | 'prescriptions' | 'dispensed' | 'consent' | 'fhir' | 'audit'>('records');
  const [phr, setPhr] = useState<any>(null);
  const [rxSearch, setRxSearch] = useState('');
  const [pdfModal, setPdfModal] = useState<{
    title: string;
    referenceNumber: string;
    pdfEndpoint: string;
    fileName: string;
    verificationToken?: string;
    reportId?: string;
  } | null>(null);
  const [loadError, setLoadError] = useState<{ message: string; retryable?: boolean } | null>(null);
  const [consents, setConsents] = useState<any[]>([]);
  const [doctors, setDoctors] = useState<any[]>([]);
  const [fhirBundleJson, setFhirBundleJson] = useState('');
  const [fhirImportJson, setFhirImportJson] = useState('');
  const [fhirValidationNote, setFhirValidationNote] = useState('');
  const [fhirLoading, setFhirLoading] = useState(false);
  const [selectedFhirTypes, setSelectedFhirTypes] = useState<string[]>([
    'Encounter',
    'Condition',
    'MedicationRequest',
    'DiagnosticReport',
    'Observation',
    'Immunization'
  ]);
  const [newRecord, setNewRecord] = useState({ title: '', summary: '', recordType: 'CLINICAL_NOTE', doctorName: '', hospitalName: '' });
  const [showAddForm, setShowAddForm] = useState(false);

  const loadData = async () => {
    setLoadError(null);
    const [phrRes, conRes] = await Promise.all([
      api.get('/records/phr'),
      api.get('/records/consent')
    ]);
    if (phrRes.success && phrRes.phr) {
      setPhr(phrRes.phr);
    } else if (!phrRes.success && phrRes.message) {
      setLoadError({ message: phrRes.message, retryable: Boolean(phrRes.retryable || phrRes.status === 503) });
    }
    if (conRes.success) {
      setConsents(conRes.consents || []);
      setDoctors(conRes.availableDoctors || []);
    }
  };

  useEffect(() => {
    loadData();
  }, []);

  const handleAddRecord = async (e: React.FormEvent) => {
    e.preventDefault();
    const res = await api.post('/records/phr', newRecord);
    if (res.success) {
      showToast('Personal health record added to ABHA Locker', 'success');
      setShowAddForm(false);
      setNewRecord({ title: '', summary: '', recordType: 'CLINICAL_NOTE', doctorName: '', hospitalName: '' });
      loadData();
    } else {
      showToast(res.message || 'Unable to save health record', 'error');
    }
  };

  const handleGrantConsent = async (doctorUserId: string) => {
    const res = await api.post('/records/consent', { doctorUserId, scope: 'ALL_RECORDS' });
    if (res.success) {
      showToast('ABHA consent granted', 'success');
      loadData();
    }
  };

  const handleRevokeConsent = async (consentId: string) => {
    const res = await api.patch(`/records/consent/${consentId}/revoke`, {});
    if (res.success) {
      showToast('Consent revoked immediately', 'warning');
      loadData();
    }
  };

  const handleExportFhir = async () => {
    const pid = phr?.id || patientProfile.id;
    if (!pid) return;
    setFhirLoading(true);
    try {
      const typesQs = selectedFhirTypes.length > 0 ? `?types=${encodeURIComponent(selectedFhirTypes.join(','))}` : '';
      const res = await api.get(`/v1/fhir/patient/${pid}${typesQs}`);
      if (res.success && res.fhirBundle) {
        const formatted = JSON.stringify(res.fhirBundle, null, 2);
        setFhirBundleJson(formatted);
        setFhirImportJson(formatted);
        showToast(`HL7 FHIR R4 Bundle exported (${res.fhirBundle.entry?.length || 0} resources)`, 'success');
      } else {
        showToast(res.message || 'Unable to export FHIR bundle', 'error');
      }
    } finally {
      setFhirLoading(false);
    }
  };

  const handleExchangeHapi = async () => {
    try {
      const parsed = JSON.parse(fhirBundleJson || fhirImportJson || '{}');
      setFhirLoading(true);
      const res = await api.post('/v1/fhir/hapi/exchange', { fhirBundle: parsed });
      if (res.success) {
        setFhirValidationNote(`HAPI Exchange: ${res.exchangeMode}${res.remoteId ? ` (Remote ID: ${res.remoteId})` : ''} on ${res.fhirBaseUrl}`);
        showToast(`HAPI FHIR response: ${res.exchangeMode}`, 'success');
      }
    } catch {
      showToast('Export or paste valid FHIR R4 Bundle JSON first', 'error');
    } finally {
      setFhirLoading(false);
    }
  };

  const handleDownloadFhir = () => {
    if (!fhirBundleJson) return;
    const blob = new Blob([fhirBundleJson], { type: 'application/fhir+json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `bharat-healthconnect-fhir-r4-${patientProfile.abhaId || 'bundle'}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleValidateFhir = async () => {
    try {
      const parsed = JSON.parse(fhirImportJson || fhirBundleJson || '{}');
      const res = await api.post('/v1/fhir/hapi/validate', { fhirBundle: parsed });
      if (res.success) {
        setFhirValidationNote(`Validated (${res.validationSource}) against ${res.fhirBaseUrl}`);
        showToast('FHIR R4 Bundle passed structural validation', 'success');
      } else {
        setFhirValidationNote(`Validation issues: ${(res.issues || []).join('; ')}`);
        showToast('FHIR R4 validation reported issues', 'warning');
      }
    } catch {
      showToast('Enter valid FHIR R4 Bundle JSON first', 'error');
    }
  };

  const handleImportFhir = async () => {
    try {
      const parsed = JSON.parse(fhirImportJson);
      setFhirLoading(true);
      const res = await api.post('/v1/fhir/import', { fhirBundle: parsed });
      if (res.success) {
        showToast(res.message || 'FHIR R4 records imported cleanly', 'success');
        loadData();
      } else {
        showToast(res.message || 'FHIR import failed', 'error');
      }
    } catch {
      showToast('Invalid JSON pasted in FHIR Import field', 'error');
    } finally {
      setFhirLoading(false);
    }
  };

  const records = phr?.medicalRecords || [];
  const appointments = phr?.appointments || [];
  const consultations = phr?.consultations || [];
  const prescriptions = phr?.prescriptionRecords || [];
  const dispensedMedicines = phr?.dispensedMedicines || [];
  const reports = phr?.diagnosticReports || [];
  const accessLogs = phr?.recordAccessLogs || [];
  const allergies = phr?.allergies || patientProfile.allergies.join(', ');
  const conditions = phr?.chronicConditions || patientProfile.chronicConditions.join('; ');
  const abhaId = phr?.user?.abhaId || patientProfile.abhaId;
  const patientCode = phr?.patientCode;

  const handleDownloadBinary = async (endpoint: string, fileName: string) => {
    const res = await api.fetchBlob(endpoint);
    if (!res.success || !res.blob) {
      showToast(res.message || 'Unable to download authorized document.', 'error');
      return;
    }
    const url = URL.createObjectURL(res.blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = fileName;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-6 pb-12 max-w-5xl mx-auto">
      <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 tracking-tight flex items-center gap-2">
            <FileText className="w-6 h-6 text-teal-600" />
            {t('abhaLockerTitle', language)}
          </h1>
          <p className="text-xs text-slate-500 mt-1">
            {patientCode && (
              <>
                Patient ID: <strong className="font-mono text-teal-700">{patientCode}</strong> &bull;{' '}
              </>
            )}
            Linked to ABHA: <strong className="text-slate-800">{abhaId}</strong> &bull; Consent-controlled patient records & audit history
          </p>
        </div>

        <div className="flex items-center gap-2">
          <button
            onClick={() => setShowAddForm(!showAddForm)}
            className="px-3.5 py-2 bg-teal-600 hover:bg-teal-700 text-white rounded-xl text-xs font-bold flex items-center gap-1.5"
          >
            <Plus className="w-4 h-4" />
            <span>Add Record</span>
          </button>
          <span className="px-3 py-2 rounded-xl text-xs font-bold bg-teal-50 text-teal-700 border border-teal-200 flex items-center gap-1.5">
            <Lock className="w-3.5 h-3.5" />
            Consent Controlled
          </span>
        </div>
      </div>

      {/* Allergy & Chronic Condition Banner */}
      <div className="bg-amber-50 border border-amber-200 rounded-2xl p-4 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <div className="p-2 bg-amber-100 text-amber-700 rounded-xl flex-shrink-0">
            <ShieldAlert className="w-5 h-5" />
          </div>
          <div>
            <h4 className="text-xs font-bold text-amber-900">Allergies & Chronic Conditions</h4>
            <p className="text-xs text-amber-800 mt-0.5">
              Allergies: <strong>{allergies || 'None'}</strong> | Conditions: {conditions || 'None'}
            </p>
          </div>
        </div>
        <span className="text-[10px] uppercase font-bold text-amber-700 bg-amber-100 px-2 py-0.5 rounded-md whitespace-nowrap">
          Clinician Flag
        </span>
      </div>

      {showAddForm && (
        <form onSubmit={handleAddRecord} className="bg-white rounded-3xl border border-teal-200 p-5 shadow-card space-y-3">
          <h3 className="text-sm font-bold text-slate-900">Upload / Log Personal Health Note</h3>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <input type="text" required placeholder="Record Title" value={newRecord.title} onChange={e => setNewRecord(p => ({ ...p, title: e.target.value }))} className="p-2.5 bg-slate-50 border border-slate-200 rounded-xl text-xs" />
            <select value={newRecord.recordType} onChange={e => setNewRecord(p => ({ ...p, recordType: e.target.value }))} className="p-2.5 bg-slate-50 border border-slate-200 rounded-xl text-xs font-semibold">
              <option value="CLINICAL_NOTE">Clinical Note</option>
              <option value="IMAGING">Imaging / Radiology Summary</option>
              <option value="DISCHARGE_SUMMARY">Discharge Summary</option>
              <option value="IMMUNIZATION">Immunization / Vaccine Record</option>
            </select>
            <input type="text" placeholder="Doctor Name" value={newRecord.doctorName} onChange={e => setNewRecord(p => ({ ...p, doctorName: e.target.value }))} className="p-2.5 bg-slate-50 border border-slate-200 rounded-xl text-xs" />
            <input type="text" placeholder="Hospital / Clinic Name" value={newRecord.hospitalName} onChange={e => setNewRecord(p => ({ ...p, hospitalName: e.target.value }))} className="p-2.5 bg-slate-50 border border-slate-200 rounded-xl text-xs" />
          </div>
          <textarea required rows={2} placeholder="Clinical Summary & Findings..." value={newRecord.summary} onChange={e => setNewRecord(p => ({ ...p, summary: e.target.value }))} className="w-full p-2.5 bg-slate-50 border border-slate-200 rounded-xl text-xs" />
          <div className="flex justify-end gap-2">
            <button type="button" onClick={() => setShowAddForm(false)} className="px-4 py-2 border border-slate-200 rounded-xl text-xs font-semibold">Cancel</button>
            <button type="submit" className="px-5 py-2 bg-teal-600 text-white font-bold text-xs rounded-xl">Save to PHR</button>
          </div>
        </form>
      )}

      {loadError && (
        <div role="alert" className="p-4 rounded-2xl border border-amber-200 bg-amber-50 text-amber-900 flex items-center justify-between gap-3 text-xs">
          <span>{loadError.message}</span>
          {loadError.retryable && (
            <button type="button" onClick={loadData} className="px-3 py-1.5 rounded-xl bg-amber-700 text-white font-bold hover:bg-amber-800 shrink-0">
              Retry
            </button>
          )}
        </div>
      )}

      {/* Tabs */}
      <div className="flex items-center gap-2 border-b border-slate-200 pb-2 overflow-x-auto">
        {[
          { id: 'records', label: `Clinical Timeline (${records.length + reports.length + consultations.length})` },
          { id: 'appointments', label: `Appointments (${appointments.length})` },
          { id: 'prescriptions', label: `Digital Prescriptions (${prescriptions.length})` },
          { id: 'dispensed', label: `Dispensed Medicines (${dispensedMedicines.length})` },
          { id: 'consent', label: `Consent Manager (${consents.filter(c => c.status === 'ACTIVE').length} Active)` },
          { id: 'fhir', label: 'HL7 FHIR R4 Exchange' },
          { id: 'audit', label: `Who Accessed My Records (${accessLogs.length})` }
        ].map(t => (
          <button
            key={t.id}
            onClick={() => setActiveTab(t.id as any)}
            className={`px-4 py-2 rounded-xl text-xs font-semibold whitespace-nowrap transition-colors ${
              activeTab === t.id ? 'bg-teal-600 text-white shadow-2xs' : 'text-slate-600 hover:bg-slate-100'
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {activeTab === 'records' && (
        <div className="space-y-4">
          {records.map((rec: any) => (
            <div key={rec.id} className="bg-white rounded-3xl border border-slate-200 p-6 shadow-card space-y-3">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-slate-100 pb-3">
                <div>
                  <span className="px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-teal-50 text-teal-700 border border-teal-200">{rec.recordType}</span>
                  <span className="ml-2 text-xs text-slate-400 inline-flex items-center gap-1"><Calendar className="w-3.5 h-3.5" />{rec.recordDate}</span>
                  <h3 className="font-bold text-base text-slate-900 mt-1">{rec.title}</h3>
                </div>
                <div className="text-right text-xs">
                  <span className="font-medium text-slate-700 block">{rec.doctorName || 'Clinician'}</span>
                  <span className="text-slate-400 text-[11px]">{rec.hospitalName || 'Network Facility'}</span>
                </div>
              </div>
              <div className="bg-slate-50 p-3.5 rounded-2xl border border-slate-100 text-xs text-slate-700 space-y-1">
                <p className="font-bold text-slate-900">{rec.summary}</p>
                {rec.details && <p className="text-slate-600">{rec.details}</p>}
              </div>
              <div className="flex flex-wrap gap-3 text-[11px] text-slate-400">
                <span>Source: <strong className="text-slate-600">{rec.recordSource || rec.hospitalName || 'Clinical Locker'}</strong></span>
                {rec.createdAt && <span>Created: {new Date(rec.createdAt).toLocaleString()}</span>}
                {rec.updatedAt && <span>Updated: {new Date(rec.updatedAt).toLocaleString()}</span>}
              </div>
            </div>
          ))}

          {consultations.map((con: any) => (
            <div key={con.id} className="bg-white rounded-3xl border border-slate-200 p-6 shadow-card space-y-2">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                <div>
                  <span className="px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-sky-50 text-sky-700 border border-sky-200">CONSULTATION</span>
                  <h3 className="font-bold text-base text-slate-900 mt-1">{con.diagnosis || con.chiefComplaint || 'OPD Clinical Consultation'}</h3>
                </div>
                <span className="text-xs font-medium text-slate-600">{con.recordSource || con.doctor?.user?.fullName || 'Physician'}</span>
              </div>
              {con.clinicalNotes && <p className="text-xs text-slate-700 bg-slate-50 p-3 rounded-xl">{con.clinicalNotes}</p>}
              <div className="flex flex-wrap gap-3 text-[11px] text-slate-400">
                <span>Source: <strong className="text-slate-600">{con.recordSource || 'OPD Consultation'}</strong></span>
                {con.createdAt && <span>Created: {new Date(con.createdAt).toLocaleString()}</span>}
                {con.updatedAt && <span>Updated: {new Date(con.updatedAt).toLocaleString()}</span>}
              </div>
            </div>
          ))}

          {reports.map((rep: any) => (
            <div key={rep.id} className="bg-white rounded-3xl border border-slate-200 p-6 shadow-card flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div className="space-y-1">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-amber-50 text-amber-800 border border-amber-200">DIAGNOSTIC REPORT</span>
                  {rep.reportNumber && <span className="font-mono text-[11px] font-bold text-teal-700">{rep.reportNumber}</span>}
                </div>
                <h3 className="font-bold text-base text-slate-900">{rep.testName}</h3>
                <p className="text-xs text-slate-500">{rep.laboratory?.name} &bull; {rep.reportDate} &bull; {rep.pathologistName}</p>
                {rep.summaryNotes && <p className="text-xs text-slate-700 bg-slate-50 p-2.5 rounded-xl mt-2">{rep.summaryNotes}</p>}
                <div className="flex flex-wrap gap-3 text-[11px] text-slate-400 pt-1">
                  <span>Source: <strong className="text-slate-600">{rep.recordSource || rep.laboratory?.name || 'Verified Lab'}</strong></span>
                  {rep.createdAt && <span>Created: {new Date(rep.createdAt).toLocaleString()}</span>}
                  {rep.updatedAt && <span>Updated: {new Date(rep.updatedAt).toLocaleString()}</span>}
                </div>
              </div>
              <div className="flex flex-wrap gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => setPdfModal({
                    title: `${rep.testName} — ${rep.reportNumber || rep.id}`,
                    referenceNumber: rep.reportNumber || rep.id,
                    pdfEndpoint: `/v1/labs/reports/${rep.id}/pdf`,
                    fileName: `${rep.reportNumber || rep.id}.pdf`,
                    verificationToken: rep.verificationToken || rep.reportNumber || rep.id,
                    reportId: rep.id,
                  })}
                  className="px-3.5 py-2 bg-slate-100 hover:bg-slate-200 text-slate-800 rounded-xl text-xs font-bold flex items-center gap-1.5"
                >
                  <Eye className="w-4 h-4" />
                  <span>View PDF</span>
                </button>
                <button
                  type="button"
                  onClick={() => handleDownloadBinary(`/v1/labs/reports/${rep.id}/pdf`, `${rep.reportNumber || rep.id}.pdf`)}
                  className="px-3.5 py-2 bg-teal-600 hover:bg-teal-700 text-white rounded-xl text-xs font-bold flex items-center gap-1.5"
                >
                  <Download className="w-4 h-4" />
                  <span>Download</span>
                </button>
              </div>
            </div>
          ))}
        </div>
      )}

      {activeTab === 'appointments' && (
        <div className="space-y-3">
          {appointments.length === 0 ? (
            <div className="bg-white rounded-3xl border border-slate-200 p-6 text-xs text-slate-500">No appointments recorded yet.</div>
          ) : (
            appointments.map((apt: any) => (
              <div key={apt.id} className="bg-white rounded-3xl border border-slate-200 p-5 shadow-card flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="space-y-1">
                  <div className="flex items-center gap-2">
                    <span className="px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-teal-50 text-teal-700 border border-teal-200">{apt.status}</span>
                    <span className="text-xs text-slate-500">{apt.date} &bull; {apt.timeSlot}</span>
                  </div>
                  <h3 className="text-sm font-bold text-slate-900">{apt.doctor?.user?.fullName || 'Doctor'} — {apt.hospital?.name || apt.recordSource}</h3>
                  <div className="flex flex-wrap gap-3 text-[11px] text-slate-400">
                    <span>Source: <strong className="text-slate-600">{apt.recordSource}</strong></span>
                    {apt.createdAt && <span>Created: {new Date(apt.createdAt).toLocaleString()}</span>}
                    {apt.updatedAt && <span>Updated: {new Date(apt.updatedAt).toLocaleString()}</span>}
                  </div>
                </div>
                <span className="text-xs font-semibold text-slate-700">{apt.type || 'In-Person'}</span>
              </div>
            ))
          )}
        </div>
      )}

      {activeTab === 'dispensed' && (
        <div className="space-y-3">
          {dispensedMedicines.length === 0 ? (
            <div className="bg-white rounded-3xl border border-slate-200 p-6 text-xs text-slate-500">No dispensed medicines recorded yet.</div>
          ) : (
            dispensedMedicines.map((dm: any) => (
              <div key={dm.id} className="bg-white rounded-3xl border border-slate-200 p-5 shadow-card space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <div>
                    <span className="font-mono text-xs font-bold text-emerald-700">{dm.referenceNumber}</span>
                    <h3 className="text-sm font-bold text-slate-900">{(dm.medicines || []).join(', ') || 'Dispensed Medication'}</h3>
                  </div>
                  <span className="px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-emerald-50 text-emerald-700 border border-emerald-200">{dm.status}</span>
                </div>
                <div className="flex flex-wrap gap-3 text-[11px] text-slate-400">
                  <span>Source: <strong className="text-slate-600">{dm.recordSource || dm.pharmacyName}</strong></span>
                  {dm.createdAt && <span>Created: {new Date(dm.createdAt).toLocaleString()}</span>}
                  {dm.updatedAt && <span>Updated: {new Date(dm.updatedAt).toLocaleString()}</span>}
                </div>
              </div>
            ))
          )}
        </div>
      )}

      {activeTab === 'prescriptions' && (
        <div className="space-y-4">
          <div className="relative">
            <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={rxSearch}
              onChange={(e) => setRxSearch(e.target.value)}
              placeholder="Search by Prescription ID (BHC-RX-...), medicine, or doctor..."
              className="w-full pl-10 pr-4 py-2.5 bg-white border border-slate-200 rounded-2xl text-xs"
            />
          </div>
          {prescriptions
            .filter((rx: any) => {
              const q = rxSearch.trim().toLowerCase();
              if (!q) return true;
              const meds = (rx.items || []).map((i: any) => i.medicineName).join(' ').toLowerCase();
              return (
                String(rx.prescriptionNumber || '').toLowerCase().includes(q) ||
                String(rx.diagnosis || '').toLowerCase().includes(q) ||
                String(rx.doctor?.user?.fullName || '').toLowerCase().includes(q) ||
                meds.includes(q)
              );
            })
            .map((rx: any) => (
            <div key={rx.id} className="bg-white rounded-3xl border border-slate-200 p-6 shadow-card space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-3">
                <div>
                  <span className="font-mono text-xs font-bold text-teal-700">{rx.prescriptionNumber}</span>
                  <h3 className="font-bold text-sm text-slate-900">{rx.diagnosis}</h3>
                  <p className="text-xs text-slate-500">Prescribed by {rx.doctor?.user?.fullName || 'Physician'}</p>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <span className="px-2.5 py-1 rounded-full text-[10px] font-bold bg-emerald-50 text-emerald-700 border border-emerald-200">{rx.status}</span>
                  <button
                    type="button"
                    onClick={() => setPdfModal({
                      title: `Digital Prescription — ${rx.prescriptionNumber}`,
                      referenceNumber: rx.prescriptionNumber,
                      pdfEndpoint: `/v1/prescriptions/${rx.id}/pdf`,
                      fileName: `${rx.prescriptionNumber}.pdf`,
                      verificationToken: rx.verificationToken || rx.prescriptionNumber,
                    })}
                    className="px-3 py-1.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-800 text-xs font-bold inline-flex items-center gap-1"
                  >
                    <Eye className="w-3.5 h-3.5" /> View PDF
                  </button>
                  <button
                    type="button"
                    onClick={() => handleDownloadBinary(`/v1/prescriptions/${rx.id}/pdf`, `${rx.prescriptionNumber}.pdf`)}
                    className="px-3 py-1.5 rounded-xl bg-teal-600 hover:bg-teal-700 text-white text-xs font-bold inline-flex items-center gap-1"
                  >
                    <Download className="w-3.5 h-3.5" /> Download PDF
                  </button>
                  <button
                    type="button"
                    onClick={() => navigate(`/verify/${encodeURIComponent(rx.verificationToken || rx.prescriptionNumber)}`)}
                    className="px-3 py-1.5 rounded-xl bg-emerald-50 hover:bg-emerald-100 text-emerald-700 text-xs font-bold inline-flex items-center gap-1"
                  >
                    <ShieldCheck className="w-3.5 h-3.5" /> Verify QR
                  </button>
                </div>
              </div>
              <div className="divide-y divide-slate-100">
                {(rx.items || []).map((item: any) => (
                  <div key={item.id} className="py-3 flex items-center justify-between text-xs">
                    <div>
                      <div className="font-bold text-slate-900 flex items-center gap-1.5"><Pill className="w-3.5 h-3.5 text-teal-600" />{item.medicineName}</div>
                      <p className="text-teal-700 font-semibold">{item.dosage} &bull; {item.frequency}{item.route ? ` (${item.route})` : ''}</p>
                      <p className="text-slate-500">{item.instructions}</p>
                    </div>
                    <span className="px-2.5 py-1 rounded-full bg-slate-100 font-semibold">{item.duration}</span>
                  </div>
                ))}
              </div>
            </div>
          ))}
        </div>
      )}

      {activeTab === 'consent' && (
        <div className="bg-white rounded-3xl border border-slate-200 p-6 shadow-card space-y-6">
          <div>
            <h3 className="text-base font-bold text-slate-900 flex items-center gap-2">
              <ShieldAlert className="w-4 h-4 text-teal-600" />
              DPDP & ABDM Clinical Consent Controls
            </h3>
            <p className="text-xs text-slate-500 mt-1">
              Doctors can view your longitudinal PHR and diagnostic files only while an ACTIVE consent record exists.
            </p>
          </div>

          <div className="space-y-3">
            {doctors.map(doc => {
              const activeConsent = consents.find(c => c.doctorId === doc.user.id && c.status === 'ACTIVE');
              return (
                <div key={doc.id} className="p-4 rounded-2xl bg-slate-50 border border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                  <div>
                    <h4 className="text-xs font-bold text-slate-900">{doc.user.fullName}</h4>
                    <p className="text-[11px] text-slate-500">{doc.specialty} &bull; {doc.hospital?.name || 'Network Hospital'}</p>
                    <p className="text-[10px] text-slate-400 mt-0.5">
                      Purpose: Clinical Review &bull; Records: All PHR &amp; Diagnostics &bull; Duration: {activeConsent ? '90 Days Active' : 'Pending Approval'}
                    </p>
                  </div>
                  {activeConsent ? (
                    <button
                      onClick={() => handleRevokeConsent(activeConsent.id)}
                      className="px-4 py-1.5 rounded-xl text-xs font-bold bg-emerald-600 hover:bg-rose-600 text-white transition-colors"
                    >
                      Granted (Click to Revoke)
                    </button>
                  ) : (
                    <button
                      onClick={() => handleGrantConsent(doc.user.id)}
                      className="px-4 py-1.5 rounded-xl text-xs font-bold bg-slate-200 hover:bg-teal-600 hover:text-white text-slate-700 transition-colors"
                    >
                      Grant Record Consent
                    </button>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      )}

      {activeTab === 'fhir' && (
        <div className="bg-white rounded-3xl border border-slate-200 p-6 shadow-card space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h3 className="text-base font-bold text-slate-900">HL7 FHIR R4 Interoperable Exchange</h3>
              <p className="text-xs text-slate-500">
                Export Patient, Encounter, Condition, MedicationRequest, DiagnosticReport, Observation & Immunization R4 resources or import external bundles safely with duplicate detection.
              </p>
            </div>
            <div className="flex flex-wrap gap-2">
              <button
                onClick={handleExportFhir}
                disabled={fhirLoading}
                className="px-4 py-2 bg-teal-600 hover:bg-teal-700 text-white rounded-xl text-xs font-bold flex items-center gap-1.5"
              >
                <Download className="w-3.5 h-3.5" />
                <span>{fhirLoading ? 'Generating...' : 'Export FHIR R4 Bundle'}</span>
              </button>
              <button
                onClick={handleValidateFhir}
                disabled={!fhirBundleJson && !fhirImportJson}
                className="px-4 py-2 bg-slate-100 hover:bg-slate-200 text-slate-800 rounded-xl text-xs font-bold disabled:opacity-40"
              >
                Validate HAPI R4
              </button>
              <button
                onClick={handleExchangeHapi}
                disabled={(!fhirBundleJson && !fhirImportJson) || fhirLoading}
                className="px-4 py-2 bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl text-xs font-bold disabled:opacity-40"
              >
                Submit to HAPI Test Server
              </button>
              <button
                onClick={handleDownloadFhir}
                disabled={!fhirBundleJson}
                className="px-4 py-2 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl text-xs font-bold disabled:opacity-40"
              >
                Download .json
              </button>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 text-xs">
            <span className="font-bold text-slate-700">Select FHIR Resources:</span>
            {['Encounter', 'Condition', 'MedicationRequest', 'DiagnosticReport', 'Observation', 'Immunization'].map((rtype) => {
              const checked = selectedFhirTypes.includes(rtype);
              return (
                <label key={rtype} className={`px-2.5 py-1 rounded-lg border cursor-pointer font-semibold text-[11px] ${checked ? 'bg-teal-50 border-teal-300 text-teal-800' : 'bg-slate-50 border-slate-200 text-slate-500'}`}>
                  <input
                    type="checkbox"
                    checked={checked}
                    onChange={() => setSelectedFhirTypes((prev) => checked ? prev.filter((x) => x !== rtype) : [...prev, rtype])}
                    className="mr-1.5"
                  />
                  {rtype}
                </label>
              );
            })}
          </div>

          {fhirValidationNote && (
            <div className="p-3 bg-emerald-50 border border-emerald-200 text-emerald-800 rounded-xl text-xs font-medium">
              {fhirValidationNote}
            </div>
          )}

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            <div className="space-y-2">
              <label className="text-xs font-bold text-slate-700 block">Exported FHIR R4 Bundle JSON Preview</label>
              <textarea
                readOnly
                value={fhirBundleJson}
                rows={10}
                placeholder="Click 'Export FHIR R4 Bundle' to preview your NDHM/HL7 FHIR R4 collection..."
                className="w-full p-3 bg-slate-50 border border-slate-200 rounded-2xl font-mono text-[11px]"
              />
            </div>
            <div className="space-y-2">
              <label className="text-xs font-bold text-slate-700 block">Import External HL7 FHIR R4 Bundle JSON</label>
              <textarea
                value={fhirImportJson}
                onChange={(e) => setFhirImportJson(e.target.value)}
                rows={10}
                placeholder='Paste {"resourceType":"Bundle","entry":[...]} to validate & import...'
                className="w-full p-3 bg-white border border-slate-200 rounded-2xl font-mono text-[11px]"
              />
              <button
                onClick={handleImportFhir}
                disabled={!fhirImportJson || fhirLoading}
                className="px-4 py-2 bg-sky-600 hover:bg-sky-700 text-white rounded-xl text-xs font-bold disabled:opacity-40"
              >
                Import Bundle (Duplicate-Safe)
              </button>
            </div>
          </div>
        </div>
      )}

      {activeTab === 'audit' && (
        <div className="bg-white rounded-3xl border border-slate-200 p-6 shadow-card space-y-4">
          <h3 className="text-base font-bold text-slate-900 flex items-center gap-2">
            <History className="w-4 h-4 text-teal-600" />
            Record Access Transparency Log
          </h3>
          <div className="divide-y divide-slate-100 text-xs">
            {accessLogs.length === 0 ? (
              <p className="py-6 text-center text-slate-400">No external clinician accesses recorded yet.</p>
            ) : (
              accessLogs.map((log: any) => (
                <div key={log.id} className="py-3 flex items-center justify-between gap-4">
                  <div>
                    <div className="font-bold text-slate-900 flex items-center gap-1.5">
                      <Eye className="w-3.5 h-3.5 text-teal-600" />
                      <span>{log.accessedByName} ({log.accessedByRole})</span>
                    </div>
                    <p className="text-slate-600 mt-0.5">{log.purpose}</p>
                  </div>
                  <div className="text-right text-[11px] text-slate-400">
                    <span className="block font-semibold text-teal-700">{log.resourceType}</span>
                    <span>{new Date(log.accessedAt).toLocaleString()}</span>
                  </div>
                </div>
              ))
            )}
          </div>
        </div>
      )}
      {pdfModal && (
        <PdfViewerModal
          isOpen={!!pdfModal}
          onClose={() => setPdfModal(null)}
          title={pdfModal.title}
          referenceNumber={pdfModal.referenceNumber}
          pdfEndpoint={pdfModal.pdfEndpoint}
          fileName={pdfModal.fileName}
          verificationToken={pdfModal.verificationToken}
          onVerifyClick={(tok) => navigate(`/verify/${encodeURIComponent(tok)}`)}
          onAnalyzeWithAi={
            pdfModal.reportId
              ? () => navigate(`/patient/report-analyzer?reportId=${encodeURIComponent(pdfModal.reportId!)}`)
              : undefined
          }
        />
      )}
    </div>
  );
};
