import React, { useEffect, useState } from 'react';
import { CheckCircle2, Phone, ShieldCheck, Stethoscope, Video, Sparkles } from 'lucide-react';
import { api } from '../../services/api';
import { useApp } from '../../context/AppContext';

export const SpecialistConsultationPage: React.FC = () => {
  const { isAuthenticated, showToast } = useApp();
  const [directory, setDirectory] = useState<any>(null);
  const [referrals, setReferrals] = useState<any[]>([]);
  const [consultations, setConsultations] = useState<any[]>([]);

  const [department, setDepartment] = useState('Obstetrics and Gynaecology');
  const [specialistId, setSpecialistId] = useState('');
  const [chiefComplaint, setChiefComplaint] = useState('');
  const [consentGranted, setConsentGranted] = useState(true);
  const [aiDraft, setAiDraft] = useState<any>(null);

  const loadAll = async () => {
    if (!isAuthenticated) return;
    const [dirRes, refRes, conRes]: any[] = await Promise.all([
      api.get('/v1/specialists').catch(() => null),
      api.get('/v1/specialist-referrals').catch(() => null),
      api.get('/v1/remote-consultations').catch(() => null),
    ]);
    if (dirRes?.success) {
      setDirectory(dirRes);
      if (!specialistId && dirRes.specialists?.[0]) setSpecialistId(dirRes.specialists[0].id);
    }
    if (refRes?.success) setReferrals(refRes.referrals || []);
    if (conRes?.success) setConsultations(conRes.consultations || []);
  };

  useEffect(() => {
    loadAll();
  }, [isAuthenticated]);

  const handleAiSummary = async () => {
    const res: any = await api.post('/v1/specialist-referrals/ai-summary', { department, chiefComplaint });
    if (res.success) setAiDraft(res.draft);
  };

  const handleCreateReferral = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!chiefComplaint.trim()) return;
    const res: any = await api.post('/v1/specialist-referrals', {
      department,
      specialistId: specialistId || undefined,
      chiefComplaint,
      clinicianApprovedNotes: aiDraft?.administrativeSummary || chiefComplaint,
      consentGranted,
      urgency: 'URGENT',
    });
    if (res.success) {
      showToast(`Created PHC specialist referral ${res.referral.referralCode}.`, 'success');
      setChiefComplaint('');
      setAiDraft(null);
      loadAll();
    } else {
      showToast(res.message || 'Unable to submit referral.', 'error');
    }
  };

  const handleWorkflowStep = async (refId: string, action: 'consent' | 'accept' | 'schedule') => {
    const res: any = await api.post(`/v1/specialist-referrals/${refId}/${action}`, {});
    if (res.success) {
      showToast(`Referral ${action} step completed.`, 'success');
      loadAll();
    } else {
      showToast(res.message || `Action ${action} blocked.`, 'error');
    }
  };

  const handleCompleteConsult = async (consultId: string) => {
    const res: any = await api.post(`/v1/remote-consultations/${consultId}/complete`, {
      recommendations: 'Continue antihypertensive monitoring at PHC; repeat Hb in 2 weeks.',
      followUpRequired: true,
      followUpDate: '2027-01-12',
    });
    if (res.success) {
      showToast('Remote consultation completed & returned to PHC Medical Officer.', 'success');
      loadAll();
    }
  };

  const mon = directory?.monitoringSummary;

  return (
    <div className="space-y-5">
      <div className="bg-gradient-to-r from-[#071B33] via-[#0E2942] to-[#0D9488] rounded-3xl p-5 sm:p-6 text-white shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <span className="text-[11px] font-bold uppercase tracking-wider text-[#5EEAD4]">
              Module 3 · Telemedicine &amp; CHC/District Hub · eSanjeevani Adapter: {directory?.eSanjeevaniAdapterStatus || 'AUTHORIZATION_PENDING'}
            </span>
            <h1 className="text-xl sm:text-2xl font-extrabold mt-1 flex items-center gap-2">
              <Stethoscope className="w-6 h-6 text-[#5EEAD4]" />
              Remote Specialist Consultation
            </h1>
            <p className="text-xs sm:text-sm text-slate-200 mt-1">
              Verified specialist registry across 15 departments, consent-gated PHC referrals, WebRTC/TURN readiness, and low-bandwidth audio fallback.
            </p>
          </div>
          <span className="px-3 py-1.5 rounded-xl bg-white/10 text-xs font-semibold flex items-center gap-2">
            {directory?.videoProviderConfigured ? <Video className="w-4 h-4 text-emerald-300" /> : <Phone className="w-4 h-4 text-amber-300" />}
            {directory?.videoProviderConfigured ? 'WebRTC Video Configured' : 'Low-Bandwidth Audio Fallback Active (TURN keys not set)'}
          </span>
        </div>
      </div>

      {mon && (
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
          {[
            { label: 'Verified Specialists', val: mon.verifiedSpecialistsCount },
            { label: 'Pending Referrals', val: mon.pendingReferralsCount },
            { label: 'Accepted / Scheduled', val: mon.acceptedReferralsCount },
            { label: 'Completion Rate', val: `${mon.completionRatePct}%` },
          ].map((k) => (
            <div key={k.label} className="p-3.5 rounded-2xl bg-white dark:bg-[#071B33] border border-slate-200 dark:border-slate-800">
              <p className="text-[11px] text-slate-500 font-semibold">{k.label}</p>
              <p className="text-lg font-extrabold text-[#071B33] dark:text-white mt-0.5">{k.val}</p>
            </div>
          ))}
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
        {/* Create PHC Referral */}
        <div className="bg-white dark:bg-[#071B33] rounded-2xl border border-slate-200 dark:border-slate-800 p-4 space-y-3">
          <h2 className="text-sm font-extrabold text-[#071B33] dark:text-white">PHC-to-Specialist Referral</h2>
          <form onSubmit={handleCreateReferral} className="space-y-2.5 text-xs">
            <select
              value={department}
              onChange={(e) => setDepartment(e.target.value)}
              className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#020617]"
            >
              {(directory?.departments || ['Obstetrics and Gynaecology', 'Cardiology', 'Paediatrics']).map((d: string) => (
                <option key={d} value={d}>{d}</option>
              ))}
            </select>
            <select
              value={specialistId}
              onChange={(e) => setSpecialistId(e.target.value)}
              className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#020617]"
            >
              {(directory?.specialists || []).map((s: any) => (
                <option key={s.id} value={s.id}>{s.name} ({s.specialty})</option>
              ))}
            </select>
            <textarea
              value={chiefComplaint}
              onChange={(e) => setChiefComplaint(e.target.value)}
              placeholder="PHC Medical Officer assessment & clinical reason for specialist review..."
              rows={3}
              className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#020617]"
              required
            />
            <div className="flex items-center justify-between gap-2">
              <button
                type="button"
                onClick={handleAiSummary}
                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-slate-100 dark:bg-slate-800 font-semibold"
              >
                <Sparkles className="w-3.5 h-3.5 text-[#0D9488]" />
                AI Admin Summary
              </button>
              <label className="flex items-center gap-1.5 font-semibold">
                <input type="checkbox" checked={consentGranted} onChange={(e) => setConsentGranted(e.target.checked)} />
                Patient Consent
              </label>
            </div>
            {aiDraft && (
              <div className="p-2.5 rounded-xl bg-teal-50 dark:bg-teal-950/30 border border-teal-200 dark:border-teal-800 text-[11px]">
                <p className="font-bold text-[#0D9488]">Clinician Approval Required:</p>
                <p>{aiDraft.administrativeSummary}</p>
              </div>
            )}
            <button type="submit" className="w-full py-2 rounded-xl bg-[#0D9488] text-white font-bold">
              Submit Specialist Referral
            </button>
          </form>
        </div>

        {/* Referral Lifecycle Queue */}
        <div className="bg-white dark:bg-[#071B33] rounded-2xl border border-slate-200 dark:border-slate-800 p-4 space-y-3">
          <h2 className="text-sm font-extrabold text-[#071B33] dark:text-white">
            Referral Queue ({referrals.length})
          </h2>
          <div className="space-y-2.5 max-h-96 overflow-y-auto">
            {referrals.map((r: any) => (
              <div key={r.id} className="p-3 rounded-xl bg-slate-50 dark:bg-[#020617] border border-slate-200 dark:border-slate-800 text-xs space-y-1.5">
                <div className="flex justify-between font-bold">
                  <span>{r.referralCode}</span>
                  <span className="text-[#0D9488]">{r.status}</span>
                </div>
                <p className="text-slate-700 dark:text-slate-200 font-semibold">{r.department} · {r.patientLabel}</p>
                <p className="text-[11px] text-slate-500">{r.chiefComplaint}</p>
                <div className="flex flex-wrap gap-1.5 pt-1">
                  {!r.consentGranted && (
                    <button type="button" onClick={() => handleWorkflowStep(r.id, 'consent')} className="px-2 py-1 rounded bg-amber-600 text-white text-[10px] font-bold">
                      Record Consent
                    </button>
                  )}
                  {['SUBMITTED', 'SPECIALIST_ASSIGNED'].includes(r.status) && (
                    <button type="button" onClick={() => handleWorkflowStep(r.id, 'accept')} className="px-2 py-1 rounded bg-[#2563EB] text-white text-[10px] font-bold">
                      Accept Referral
                    </button>
                  )}
                  {['ACCEPTED', 'SUBMITTED'].includes(r.status) && r.consentGranted && (
                    <button type="button" onClick={() => handleWorkflowStep(r.id, 'schedule')} className="px-2 py-1 rounded bg-[#0D9488] text-white text-[10px] font-bold">
                      Schedule Teleconsult
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* Remote Consultations */}
        <div className="bg-white dark:bg-[#071B33] rounded-2xl border border-slate-200 dark:border-slate-800 p-4 space-y-3">
          <h2 className="text-sm font-extrabold text-[#071B33] dark:text-white flex items-center gap-2">
            <ShieldCheck className="w-4 h-4 text-[#0D9488]" />
            Active &amp; Completed Remote Consultations ({consultations.length})
          </h2>
          <div className="space-y-2.5 max-h-96 overflow-y-auto">
            {consultations.map((c: any) => (
              <div key={c.id} className="p-3 rounded-xl bg-slate-50 dark:bg-[#020617] border border-slate-200 dark:border-slate-800 text-xs space-y-1.5">
                <div className="flex justify-between font-bold">
                  <span>{c.referralCode}</span>
                  <span className={c.status === 'COMPLETED' ? 'text-emerald-600' : 'text-[#2563EB]'}>{c.status}</span>
                </div>
                <p className="text-[11px] text-slate-500">Channel: {c.channelMode} · Waiting Room: {c.waitingRoomStatus}</p>
                {c.recommendations && <p className="text-[11px] text-slate-700 dark:text-slate-300">{c.recommendations}</p>}
                {c.status !== 'COMPLETED' ? (
                  <button
                    type="button"
                    onClick={() => handleCompleteConsult(c.id)}
                    className="px-2.5 py-1 rounded-lg bg-emerald-600 text-white text-[11px] font-bold"
                  >
                    Complete &amp; Send Advice to PHC
                  </button>
                ) : (
                  <span className="inline-flex items-center gap-1 text-[11px] font-bold text-emerald-600">
                    <CheckCircle2 className="w-3.5 h-3.5" /> Follow-up synced to PHC
                  </span>
                )}
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
};
