import React, { useEffect, useState } from 'react';
import { useParams, useNavigate, Link } from 'react-router-dom';
import {
  ShieldCheck,
  AlertTriangle,
  Search,
  Lock,
  FileText,
  Pill,
  FlaskConical,
  Building2,
  Calendar,
  CheckCircle2,
  XCircle,
  ExternalLink,
} from 'lucide-react';
import { api } from '../../services/api';
import { PdfViewerModal } from '../../components/common/PdfViewerModal';

export const VerifyRecordPage: React.FC = () => {
  const { token: paramToken } = useParams<{ token?: string }>();
  const navigate = useNavigate();

  const [lookupInput, setLookupInput] = useState(paramToken || '');
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState<any>(null);
  const [error, setError] = useState('');
  const [authRequired, setAuthRequired] = useState(false);
  const [pdfOpen, setPdfOpen] = useState(false);

  const runVerification = async (targetToken: string) => {
    const clean = targetToken.trim();
    if (!clean) return;
    const hasAuth = Boolean(localStorage.getItem('bhc_auth_token'));
    if (!hasAuth) {
      setAuthRequired(true);
      setResult(null);
      setError('');
      return;
    }

    setAuthRequired(false);
    setLoading(true);
    setError('');
    setResult(null);
    try {
      const res = await api.get(`/v1/records/verify/${encodeURIComponent(clean)}`);
      if (res.success) {
        setResult(res);
      } else {
        setError(res.message || 'Verification failed or access denied.');
      }
    } catch (err: any) {
      setError(err?.message || 'Unable to verify clinical record.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (paramToken) {
      setLookupInput(paramToken);
      runVerification(paramToken);
    }
  }, [paramToken]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!lookupInput.trim()) return;
    navigate(`/verify/${encodeURIComponent(lookupInput.trim())}`);
    runVerification(lookupInput.trim());
  };

  const meta = result?.metadata;
  const clinical = result?.clinicalRecord;
  const isPrescription = result?.recordType === 'PRESCRIPTION';

  return (
    <div className="max-w-3xl mx-auto px-4 py-8 sm:py-12 space-y-6">
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 sm:p-8 shadow-sm space-y-5">
        <div className="flex items-start gap-3">
          <div className="w-11 h-11 rounded-2xl bg-teal-600/10 text-teal-600 dark:text-teal-400 flex items-center justify-center shrink-0">
            <ShieldCheck className="w-6 h-6" />
          </div>
          <div>
            <h1 className="text-xl sm:text-2xl font-bold text-slate-900 dark:text-white">
              Bharat HealthConnect Clinical Record Verification
            </h1>
            <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400 mt-1">
              Authenticate digital prescriptions (<code className="font-mono">BHC-RX-...</code>), diagnostic reports (<code className="font-mono">BHC-LAB-...</code>), or QR verification tokens (<code className="font-mono">BHC-VRF-...</code>). Clinical details are protected by RBAC and patient consent.
            </p>
          </div>
        </div>

        <form onSubmit={handleSubmit} className="flex flex-col sm:flex-row gap-2.5">
          <div className="relative flex-1">
            <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={lookupInput}
              onChange={(e) => setLookupInput(e.target.value)}
              placeholder="Enter BHC-VRF-..., BHC-RX-YYYYMMDD-000001, or BHC-LAB-..."
              className="w-full pl-10 pr-4 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-sm focus:ring-2 focus:ring-teal-500 outline-none"
            />
          </div>
          <button
            type="submit"
            disabled={loading || !lookupInput.trim()}
            className="px-5 py-2.5 rounded-xl bg-teal-600 text-white text-sm font-semibold hover:bg-teal-700 disabled:opacity-50"
          >
            {loading ? 'Verifying...' : 'Verify Record'}
          </button>
        </form>

        {authRequired && (
          <div className="bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800 rounded-xl p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="flex items-start gap-3">
              <Lock className="w-5 h-5 text-amber-600 shrink-0 mt-0.5" />
              <div>
                <h3 className="text-sm font-bold text-amber-900 dark:text-amber-200">
                  Authorized Sign-In Required
                </h3>
                <p className="text-xs text-amber-800 dark:text-amber-300 mt-0.5">
                  QR codes never embed sensitive patient health information publicly. Sign in as the patient, authorized pharmacist, consented clinician, or laboratory staff to verify and view this record.
                </p>
              </div>
            </div>
            <Link
              to={`/login?redirect=${encodeURIComponent(`/verify/${encodeURIComponent(lookupInput.trim())}`)}`}
              className="px-4 py-2 rounded-xl bg-amber-600 text-white text-xs font-semibold hover:bg-amber-700 whitespace-nowrap text-center"
            >
              Sign In to Verify
            </Link>
          </div>
        )}

        {error && (
          <div className="bg-rose-50 dark:bg-rose-950/30 border border-rose-200 dark:border-rose-800 rounded-xl p-4 flex items-center gap-3 text-rose-800 dark:text-rose-200 text-sm">
            <XCircle className="w-5 h-5 text-rose-600 shrink-0" />
            <span>{error}</span>
          </div>
        )}

        {result && meta && (
          <div className="space-y-4 pt-2">
            <div
              className={`rounded-xl p-4 border flex flex-wrap items-center justify-between gap-3 ${
                result.verified && !result.revoked
                  ? 'bg-emerald-50 dark:bg-emerald-950/30 border-emerald-200 dark:border-emerald-800'
                  : 'bg-rose-50 dark:bg-rose-950/30 border-rose-200 dark:border-rose-800'
              }`}
            >
              <div className="flex items-center gap-3">
                {result.verified && !result.revoked ? (
                  <CheckCircle2 className="w-6 h-6 text-emerald-600 shrink-0" />
                ) : (
                  <AlertTriangle className="w-6 h-6 text-rose-600 shrink-0" />
                )}
                <div>
                  <p className="text-sm font-bold text-slate-900 dark:text-white">
                    {meta.verificationStatus} — {isPrescription ? 'Digital Prescription' : 'Diagnostic Laboratory Report'}
                  </p>
                  <p className="text-xs font-mono text-slate-600 dark:text-slate-300">
                    Reference: {meta.referenceNumber} | Version: v{meta.recordVersion} | Status: {meta.status}
                  </p>
                </div>
              </div>

              <button
                type="button"
                onClick={() => setPdfOpen(true)}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-teal-600 text-white text-xs font-semibold hover:bg-teal-700"
              >
                <FileText className="w-4 h-4" />
                View / Download PDF
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
              <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 space-y-1">
                <div className="flex items-center gap-1.5 text-slate-500 font-semibold">
                  <Building2 className="w-3.5 h-3.5" /> Issuing Organization
                </div>
                <p className="text-sm font-bold text-slate-900 dark:text-white">{meta.issuingOrganization}</p>
              </div>
              <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 space-y-1">
                <div className="flex items-center gap-1.5 text-slate-500 font-semibold">
                  <Calendar className="w-3.5 h-3.5" /> Issuance Date & Revocation Check
                </div>
                <p className="text-sm font-bold text-slate-900 dark:text-white">
                  {new Date(meta.issuedAt).toLocaleString('en-IN')} ({meta.revocationStatus})
                </p>
              </div>
            </div>

            {clinical && isPrescription && (
              <div className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 space-y-3">
                <div className="flex items-center gap-2 text-sm font-bold text-slate-900 dark:text-white">
                  <Pill className="w-4 h-4 text-teal-600" />
                  Authorized Prescription Details — {clinical.patient?.user?.fullName || 'Patient'}
                </div>
                <p className="text-xs text-slate-600 dark:text-slate-300">
                  Doctor: <span className="font-semibold">{clinical.doctor?.user?.fullName || 'Authorized Physician'}</span> | Diagnosis:{' '}
                  <span className="font-semibold">{clinical.diagnosis || 'Clinical Assessment'}</span>
                </p>
                <div className="overflow-x-auto">
                  <table className="w-full text-xs text-left border-collapse">
                    <thead>
                      <tr className="border-b border-slate-200 dark:border-slate-800 text-slate-500">
                        <th className="py-1.5 pr-3">Medicine</th>
                        <th className="py-1.5 pr-3">Dosage</th>
                        <th className="py-1.5 pr-3">Frequency</th>
                        <th className="py-1.5 pr-3">Duration</th>
                        <th className="py-1.5">Instructions</th>
                      </tr>
                    </thead>
                    <tbody>
                      {(clinical.items || []).map((item: any, idx: number) => (
                        <tr key={item.id || idx} className="border-b border-slate-100 dark:border-slate-800/60">
                          <td className="py-1.5 pr-3 font-semibold">{item.medicineName}</td>
                          <td className="py-1.5 pr-3">{item.dosage}</td>
                          <td className="py-1.5 pr-3">{item.frequency}</td>
                          <td className="py-1.5 pr-3">{item.duration}</td>
                          <td className="py-1.5">{item.instructions || 'As directed'}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            )}

            {clinical && !isPrescription && (
              <div className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 space-y-3">
                <div className="flex items-center gap-2 text-sm font-bold text-slate-900 dark:text-white">
                  <FlaskConical className="w-4 h-4 text-teal-600" />
                  {clinical.testName} — {clinical.patient?.user?.fullName || 'Patient'}
                </div>
                <p className="text-xs text-slate-600 dark:text-slate-300">
                  Verifying Pathologist: <span className="font-semibold">{clinical.verifiedBy || clinical.pathologistName || 'Authorized Pathologist'}</span>
                </p>
                {Array.isArray(clinical.results) && clinical.results.length > 0 && (
                  <div className="overflow-x-auto">
                    <table className="w-full text-xs text-left border-collapse">
                      <thead>
                        <tr className="border-b border-slate-200 dark:border-slate-800 text-slate-500">
                          <th className="py-1.5 pr-3">Parameter</th>
                          <th className="py-1.5 pr-3">Observed Value</th>
                          <th className="py-1.5 pr-3">Unit</th>
                          <th className="py-1.5 pr-3">Reference Range</th>
                          <th className="py-1.5">Flag</th>
                        </tr>
                      </thead>
                      <tbody>
                        {clinical.results.map((r: any, idx: number) => (
                          <tr key={r.id || idx} className="border-b border-slate-100 dark:border-slate-800/60">
                            <td className="py-1.5 pr-3 font-semibold">{r.parameterName}</td>
                            <td className="py-1.5 pr-3">{r.observedValue}</td>
                            <td className="py-1.5 pr-3">{r.unit || '-'}</td>
                            <td className="py-1.5 pr-3">{r.referenceRange || '-'}</td>
                            <td className="py-1.5 font-semibold">{r.flag || 'NORMAL'}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            )}

            <div className="flex justify-end">
              <Link to="/" className="inline-flex items-center gap-1 text-xs font-semibold text-teal-600 hover:underline">
                Return to Portal <ExternalLink className="w-3.5 h-3.5" />
              </Link>
            </div>
          </div>
        )}
      </div>

      {result && meta && (
        <PdfViewerModal
          isOpen={pdfOpen}
          onClose={() => setPdfOpen(false)}
          title={isPrescription ? `Prescription ${meta.referenceNumber}` : `Diagnostic Report ${meta.referenceNumber}`}
          referenceNumber={meta.referenceNumber}
          pdfEndpoint={
            isPrescription
              ? `/v1/prescriptions/${clinical.id}/pdf`
              : `/v1/labs/reports/${clinical.id}/pdf`
          }
          fileName={`${meta.referenceNumber}.pdf`}
          verificationToken={clinical?.verificationToken || meta.referenceNumber}
        />
      )}
    </div>
  );
};
