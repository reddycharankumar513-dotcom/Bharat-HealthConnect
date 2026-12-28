import React, { useEffect, useState } from 'react';
import {
  Baby,
  CheckCircle2,
  HeartPulse,
  ShieldAlert,
  Syringe,
  UserPlus,
  WifiOff,
  Lock,
} from 'lucide-react';
import { api } from '../../services/api';
import { useApp } from '../../context/AppContext';
import { enqueueOfflineRecord, listOfflineQueue, OfflineQueuedRecord } from '../../services/offlineSync';

export const MaternalChildHealthPage: React.FC = () => {
  const { isAuthenticated, currentRole, language, showToast } = useApp();
  const isGovOversight = ['gov_national', 'gov_state', 'gov_district', 'gov_mandal', 'public_health', 'gov_auditor'].includes(currentRole);

  const [caseload, setCaseload] = useState<any>(null);
  const [govtSummary, setGovtSummary] = useState<any>(null);
  const [selectedMaternal, setSelectedMaternal] = useState<any>(null);
  const [selectedChildGrowth, setSelectedChildGrowth] = useState<any>(null);
  const [offlineItems, setOfflineItems] = useState<OfflineQueuedRecord[]>([]);

  const [motherName, setMotherName] = useState('');
  const [villageName, setVillageName] = useState('Chinakakani');
  const [edd, setEdd] = useState('2027-04-15');
  const [bpSys, setBpSys] = useState('122');
  const [bpDia, setBpDia] = useState('80');
  const [hbVal, setHbVal] = useState('10.8');
  const [visitNotes, setVisitNotes] = useState('');
  const [clinicianTagHighRisk, setClinicianTagHighRisk] = useState(false);

  const loadData = async () => {
    const q = await listOfflineQueue();
    setOfflineItems(q.filter((x) => x.kind === 'MATERNAL_VISIT' || x.kind === 'CHILD_IMMUNIZATION'));
    if (!isAuthenticated) return;

    if (!isGovOversight) {
      const res: any = await api.get('/v1/maternal').catch(() => null);
      if (res?.success) {
        setCaseload(res);
        if (res.maternalProfiles?.[0] && !selectedMaternal) {
          loadMaternalDetail(res.maternalProfiles[0].id);
        }
        if (res.children?.[0] && !selectedChildGrowth) {
          loadChildDetail(res.children[0].id);
        }
      }
    }

    if (isGovOversight || ['admin', 'phc_officer', 'chc_officer'].includes(currentRole)) {
      const govRes: any = await api.get('/v1/maternal/govt-summary').catch(() => null);
      if (govRes?.success) setGovtSummary(govRes.summary);
    }
  };

  const loadMaternalDetail = async (id: string) => {
    const d: any = await api.get(`/v1/maternal/${id}`).catch(() => null);
    if (d?.success) setSelectedMaternal(d);
  };

  const loadChildDetail = async (id: string) => {
    const d: any = await api.get(`/v1/children/${id}/growth`).catch(() => null);
    if (d?.success) setSelectedChildGrowth(d);
  };

  useEffect(() => {
    loadData();
  }, [isAuthenticated, currentRole]);

  const handleRegisterMother = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!motherName.trim()) return;
    const res: any = await api.post('/v1/maternal/register', {
      motherName,
      villageName,
      expectedDeliveryDate: edd,
      preferredLanguage: language,
      consentGranted: true,
    });
    if (res.success) {
      showToast(`Registered ${res.profile.maternalCode} cleanly.`, 'success');
      setMotherName('');
      loadData();
      loadMaternalDetail(res.profile.id);
    } else {
      showToast(res.message || 'Unable to register maternal profile.', 'error');
    }
  };

  const handleLogAncVisit = async (e: React.FormEvent) => {
    e.preventDefault();
    const targetId = selectedMaternal?.profile?.id;
    if (!targetId) return;

    if (typeof navigator !== 'undefined' && navigator.onLine === false) {
      await enqueueOfflineRecord('MATERNAL_VISIT', {
        maternalId: targetId,
        bpSystolic: Number(bpSys),
        bpDiastolic: Number(bpDia),
        haemoglobinGdL: Number(hbVal),
        notes: visitNotes,
      });
      showToast('Offline: ANC visit queued locally (PHC not yet alerted).', 'warning');
      loadData();
      return;
    }

    const res: any = await api.post(`/v1/maternal/${targetId}/visits`, {
      bpSystolic: Number(bpSys),
      bpDiastolic: Number(bpDia),
      haemoglobinGdL: Number(hbVal),
      notes: visitNotes,
      ...(clinicianTagHighRisk ? { clinicianRiskLevel: 'HIGH' } : {}),
    });
    if (res.success) {
      showToast(
        res.alertTriggered
          ? 'ANC visit logged & PHC care team alert generated.'
          : 'ANC visit saved successfully.',
        res.alertTriggered ? 'warning' : 'success'
      );
      setVisitNotes('');
      loadMaternalDetail(targetId);
      loadData();
    } else {
      showToast(res.message || 'Failed to log ANC visit.', 'error');
    }
  };

  const handleAdministerVaccine = async (childId: string, vaccineName: string) => {
    const res: any = await api.post(`/v1/children/${childId}/immunizations`, {
      vaccineName,
      doseNumber: 'Scheduled Dose',
      status: 'COMPLETED',
    });
    if (res.success) {
      showToast('Child immunization updated & synced to PHR.', 'success');
      loadChildDetail(childId);
      loadData();
    }
  };

  const titleLabel =
    language === 'te'
      ? 'మాతా & శిశు ఆరోగ్య సంరక్షణ (MCH)'
      : language === 'hi'
        ? 'मातृ एवं शिशु स्वास्थ्य देखभाल (MCH)'
        : 'Maternal & Child Healthcare Management';

  return (
    <div className="space-y-5">
      <div className="bg-gradient-to-r from-[#071B33] via-[#0E2942] to-[#0D9488] rounded-3xl p-5 sm:p-6 text-white shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <span className="text-[11px] font-bold uppercase tracking-wider text-[#5EEAD4]">
              Module 1 · RMNCH+A Continuum · Synthetic Pilot Demo
            </span>
            <h1 className="text-xl sm:text-2xl font-extrabold mt-1 flex items-center gap-2">
              <Baby className="w-6 h-6 text-[#5EEAD4]" />
              {titleLabel}
            </h1>
            <p className="text-xs sm:text-sm text-slate-200 mt-1">
              Antenatal, clinician-tagged high-risk delivery coordination, postnatal follow-up, and guardian-authorized child growth & immunization.
            </p>
          </div>
          <div className="flex items-center gap-2 px-3 py-1.5 rounded-xl bg-white/10 text-xs font-semibold">
            <ShieldAlert className="w-4 h-4 text-amber-300" />
            <span>Clinician Sign-off Required (No Auto-Diagnosis)</span>
          </div>
        </div>
      </div>

      {/* Privacy-Preserving Government Summary Strip */}
      {govtSummary && (
        <div className="bg-white dark:bg-[#071B33] rounded-2xl border border-slate-200 dark:border-slate-800 p-4 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-sm font-extrabold text-[#071B33] dark:text-white flex items-center gap-2">
              <Lock className="w-4 h-4 text-[#0D9488]" />
              Privacy-Preserving Maternal & Child Aggregate Indicators
            </h2>
            <span className="text-[11px] px-2 py-0.5 rounded-full bg-teal-50 dark:bg-teal-950/40 text-[#0D9488] font-bold">
              Small-Group Privacy Suppression (&lt;3 cases masked)
            </span>
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
            {[
              { label: 'Maternal Cases', val: govtSummary.registeredMaternalCases },
              { label: 'Clinician High-Risk', val: govtSummary.clinicianTaggedHighRisk },
              { label: 'ANC Visits', val: govtSummary.antenatalVisitsRecorded },
              { label: 'Pending Follow-ups', val: govtSummary.pendingMaternalFollowUps },
              { label: 'Child Immunization', val: `${govtSummary.childImmunizationCoveragePct}%` },
              { label: 'Due Vaccines', val: govtSummary.pendingVaccinations },
            ].map((k) => (
              <div key={k.label} className="p-3 rounded-xl bg-slate-50 dark:bg-[#020617] border border-slate-200/70 dark:border-slate-800">
                <p className="text-[11px] text-slate-500 font-semibold">{k.label}</p>
                <p className="text-lg font-extrabold text-[#071B33] dark:text-white mt-0.5">{k.val}</p>
              </div>
            ))}
          </div>
          <div className="flex flex-wrap gap-2 text-xs">
            {(govtSummary.villageCoverage || []).map((vc: any) => (
              <span key={vc.villageName} className="px-2.5 py-1 rounded-lg bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200">
                {vc.villageName}: {vc.suppressedSmallGroup ? 'Masked (<3)' : `${vc.registeredCases} cases`}
              </span>
            ))}
          </div>
        </div>
      )}

      {isGovOversight && (
        <div className="p-4 rounded-2xl bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800 text-xs text-amber-900 dark:text-amber-200">
          Individual maternal & child PHI charts are restricted strictly to assigned PHC/ASHA/ANM care teams and consented guardians. Government oversight roles see aggregate indicators only.
        </div>
      )}

      {!isGovOversight && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
          {/* Caseload + Registration */}
          <div className="space-y-4">
            <div className="bg-white dark:bg-[#071B33] rounded-2xl border border-slate-200 dark:border-slate-800 p-4 space-y-3">
              <h2 className="text-sm font-extrabold text-[#071B33] dark:text-white flex items-center gap-2">
                <UserPlus className="w-4 h-4 text-[#0D9488]" />
                Register Maternal Profile
              </h2>
              <form onSubmit={handleRegisterMother} className="space-y-2.5 text-xs">
                <input
                  value={motherName}
                  onChange={(e) => setMotherName(e.target.value)}
                  placeholder="Beneficiary full name (Synthetic)"
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#020617]"
                  required
                />
                <div className="grid grid-cols-2 gap-2">
                  <input
                    value={villageName}
                    onChange={(e) => setVillageName(e.target.value)}
                    placeholder="Village"
                    className="px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#020617]"
                  />
                  <input
                    type="date"
                    value={edd}
                    onChange={(e) => setEdd(e.target.value)}
                    className="px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#020617]"
                  />
                </div>
                <button
                  type="submit"
                  className="w-full py-2 rounded-xl bg-[#0D9488] hover:bg-[#0F766E] text-white font-bold"
                >
                  Register Beneficiary &amp; Generate BHC-MCH ID
                </button>
              </form>
            </div>

            <div className="bg-white dark:bg-[#071B33] rounded-2xl border border-slate-200 dark:border-slate-800 p-4 space-y-2.5">
              <h3 className="text-sm font-extrabold text-[#071B33] dark:text-white">
                Assigned Maternal Cases ({caseload?.maternalProfiles?.length || 0})
              </h3>
              <div className="space-y-2 max-h-80 overflow-y-auto">
                {(caseload?.maternalProfiles || []).map((m: any) => (
                  <button
                    key={m.id}
                    type="button"
                    onClick={() => loadMaternalDetail(m.id)}
                    className={`w-full text-left p-3 rounded-xl border transition-colors ${
                      selectedMaternal?.profile?.id === m.id
                        ? 'border-[#0D9488] bg-teal-50/70 dark:bg-teal-950/30'
                        : 'border-slate-200 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-800/50'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-bold text-[#071B33] dark:text-white">{m.motherName}</span>
                      <span
                        className={`text-[10px] px-2 py-0.5 rounded-full font-bold ${
                          m.riskStatus?.includes('HIGH')
                            ? 'bg-red-100 text-red-700'
                            : 'bg-emerald-100 text-emerald-700'
                        }`}
                      >
                        {m.riskStatus?.includes('HIGH') ? 'CLINICIAN HIGH-RISK' : 'ROUTINE'}
                      </span>
                    </div>
                    <p className="text-[11px] text-slate-500 mt-0.5">
                      {m.maternalCode} · {m.villageName}
                    </p>
                  </button>
                ))}
              </div>
            </div>

            {offlineItems.length > 0 && (
              <div className="bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800 rounded-2xl p-3 text-xs space-y-1">
                <p className="font-bold flex items-center gap-1.5 text-amber-800 dark:text-amber-200">
                  <WifiOff className="w-3.5 h-3.5" />
                  Offline Queue ({offlineItems.filter((x) => x.status !== 'SYNCED').length} pending)
                </p>
                <p className="text-[11px] text-amber-700 dark:text-amber-300">
                  Queued offline records do not trigger remote PHC alerts until online sync succeeds.
                </p>
              </div>
            )}
          </div>

          {/* Selected Maternal Antenatal & Delivery Chart */}
          <div className="bg-white dark:bg-[#071B33] rounded-2xl border border-slate-200 dark:border-slate-800 p-4 space-y-4">
            <h2 className="text-sm font-extrabold text-[#071B33] dark:text-white flex items-center gap-2">
              <HeartPulse className="w-4 h-4 text-[#0D9488]" />
              Antenatal &amp; High-Risk Coordination
            </h2>

            {selectedMaternal ? (
              <>
                <div className="p-3 rounded-xl bg-slate-50 dark:bg-[#020617] border border-slate-200 dark:border-slate-800 text-xs space-y-1">
                  <p className="font-bold text-[#071B33] dark:text-white">{selectedMaternal.profile.motherName}</p>
                  <p className="text-slate-500">
                    ID: {selectedMaternal.profile.maternalCode} · EDD: {selectedMaternal.pregnancies?.[0]?.expectedDeliveryDate || 'Pending'}
                  </p>
                  <p className="text-[11px] text-slate-600 dark:text-slate-300">
                    {selectedMaternal.pregnancies?.[0]?.riskNotes || selectedMaternal.profile.previousPregnancySummary}
                  </p>
                </div>

                <form onSubmit={handleLogAncVisit} className="space-y-2.5 text-xs">
                  <div className="grid grid-cols-3 gap-2">
                    <label className="space-y-1">
                      <span className="text-[11px] text-slate-500">BP Sys</span>
                      <input value={bpSys} onChange={(e) => setBpSys(e.target.value)} className="w-full px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#020617]" />
                    </label>
                    <label className="space-y-1">
                      <span className="text-[11px] text-slate-500">BP Dia</span>
                      <input value={bpDia} onChange={(e) => setBpDia(e.target.value)} className="w-full px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#020617]" />
                    </label>
                    <label className="space-y-1">
                      <span className="text-[11px] text-slate-500">Hb (g/dL)</span>
                      <input value={hbVal} onChange={(e) => setHbVal(e.target.value)} className="w-full px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#020617]" />
                    </label>
                  </div>
                  <input
                    value={visitNotes}
                    onChange={(e) => setVisitNotes(e.target.value)}
                    placeholder="ANC clinical notes, IFA/Calcium adherence, nutrition counselling..."
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#020617]"
                  />
                  {['doctor', 'phc_officer', 'chc_officer', 'admin'].includes(currentRole) && (
                    <label className="flex items-center gap-2 text-[11px] font-semibold text-slate-700 dark:text-slate-300">
                      <input
                        type="checkbox"
                        checked={clinicianTagHighRisk}
                        onChange={(e) => setClinicianTagHighRisk(e.target.checked)}
                      />
                      Clinician High-Risk Tagging &amp; PHC Alert Escalation
                    </label>
                  )}
                  <button
                    type="submit"
                    className="w-full py-2 rounded-xl bg-[#2563EB] hover:bg-blue-700 text-white font-bold"
                  >
                    Record Antenatal Visit
                  </button>
                </form>

                <div className="space-y-2">
                  <p className="text-xs font-bold text-slate-600 dark:text-slate-300">Recorded Visits ({selectedMaternal.visits?.length || 0})</p>
                  {(selectedMaternal.visits || []).slice(0, 4).map((v: any) => (
                    <div key={v.id} className="p-2.5 rounded-xl bg-slate-50 dark:bg-[#020617] border border-slate-200/80 dark:border-slate-800 text-xs">
                      <div className="flex justify-between font-semibold">
                        <span>{v.visitDate} · BP {v.bpSystolic}/{v.bpDiastolic} · Hb {v.haemoglobinGdL}</span>
                        {v.abnormalMeasurementFlag && <span className="text-amber-600 font-bold">Review Flag</span>}
                      </div>
                      <p className="text-[11px] text-slate-500 mt-0.5">{v.notes || 'Nutrition & TT updated'}</p>
                    </div>
                  ))}
                </div>
              </>
            ) : (
              <p className="text-xs text-slate-500">Select a maternal profile to review ANC & delivery history.</p>
            )}
          </div>

          {/* Child Healthcare & Immunizations */}
          <div className="bg-white dark:bg-[#071B33] rounded-2xl border border-slate-200 dark:border-slate-800 p-4 space-y-4">
            <h2 className="text-sm font-extrabold text-[#071B33] dark:text-white flex items-center gap-2">
              <Syringe className="w-4 h-4 text-[#0D9488]" />
              Child Growth &amp; Immunization
            </h2>
            <div className="space-y-2">
              {(caseload?.children || []).map((c: any) => (
                <button
                  key={c.id}
                  type="button"
                  onClick={() => loadChildDetail(c.id)}
                  className="w-full text-left p-2.5 rounded-xl border border-slate-200 dark:border-slate-800 text-xs hover:bg-slate-50 dark:hover:bg-slate-800/40"
                >
                  <p className="font-bold text-[#071B33] dark:text-white">{c.childName}</p>
                  <p className="text-[11px] text-slate-500">{c.childCode} · DOB {c.dateOfBirth} · Birth {c.birthWeightKg}kg</p>
                </button>
              ))}
            </div>

            {selectedChildGrowth && (
              <div className="space-y-2.5">
                <p className="text-xs font-bold text-slate-600 dark:text-slate-300">Immunization Schedule</p>
                {(selectedChildGrowth.immunizations || []).map((imm: any) => (
                  <div key={imm.id} className="p-2.5 rounded-xl bg-slate-50 dark:bg-[#020617] border border-slate-200 dark:border-slate-800 flex items-center justify-between gap-2 text-xs">
                    <div>
                      <p className="font-bold text-[#071B33] dark:text-white">{imm.vaccineName}</p>
                      <p className="text-[11px] text-slate-500">{imm.doseNumber} · Due {imm.dueDate}</p>
                    </div>
                    {imm.status === 'COMPLETED' ? (
                      <span className="inline-flex items-center gap-1 text-[11px] font-bold text-emerald-600">
                        <CheckCircle2 className="w-3.5 h-3.5" /> Done
                      </span>
                    ) : (
                      <button
                        type="button"
                        onClick={() => handleAdministerVaccine(selectedChildGrowth.child.id, imm.vaccineName)}
                        className="px-2.5 py-1 rounded-lg bg-[#0D9488] text-white text-[11px] font-bold"
                      >
                        Mark Given
                      </button>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
