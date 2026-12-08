import React, { useEffect, useState } from 'react';
import { api } from '../../services/api';
import { useApp } from '../../context/AppContext';
import { ShieldCheck, Calendar, CheckCircle2 } from 'lucide-react';

export const VaccinationPage: React.FC = () => {
  const { authUser, isAuthenticated, showToast } = useApp();
  const [centers, setCenters] = useState<any[]>([]);
  const [schedules, setSchedules] = useState<any[]>([]);
  const [records, setRecords] = useState<any[]>([]);
  const [recipientName, setRecipientName] = useState(authUser?.fullName || '');

  const load = async () => {
    const [cRes, rRes]: any[] = await Promise.all([
      api.get('/vaccinations/centers'),
      isAuthenticated ? api.get('/vaccinations/records') : Promise.resolve({ records: [] }),
    ]);
    if (cRes.success) {
      setCenters(cRes.centers || []);
      setSchedules(cRes.schedules || []);
    }
    if (rRes.success) setRecords(rRes.records || []);
  };

  useEffect(() => {
    load();
  }, [isAuthenticated]);

  const handleBook = async (sched: any) => {
    const center = centers.find((c) => c.id === sched.centerId);
    const res = await api.post('/vaccinations/book', {
      recipientName: recipientName || authUser?.fullName || 'Beneficiary',
      vaccineName: sched.vaccineName,
      doseNumber: sched.doseType,
      centerName: center?.name || 'U-WIN Immunization Center',
      vaccinatedDate: new Date(Date.now() + 2 * 86400_000).toISOString().split('T')[0],
    });
    if (res.success) {
      showToast(`Vaccination booked! Ref: ${res.record?.certificateRef}`, 'success');
      load();
    } else {
      showToast(res.message || 'Sign in to book vaccination slot', 'error');
    }
  };

  return (
    <div className="space-y-6 pb-12">
      <div>
        <h1 className="text-2xl font-bold text-slate-900 tracking-tight flex items-center gap-2">
          <ShieldCheck className="w-6 h-6 text-teal-600" />
          Vaccination Center Locator & Digital Immunization Records
        </h1>
        <p className="text-xs text-slate-500 mt-1">Schedule child/adult immunizations and store ABHA-linked vaccination certificates</p>
      </div>

      <div className="bg-white p-4 rounded-2xl border border-slate-200 text-xs">
        <label className="font-bold text-slate-700 block mb-1">Beneficiary Name</label>
        <input value={recipientName} onChange={(e) => setRecipientName(e.target.value)} placeholder="Patient or Family Member Full Name" className="w-full sm:w-80 p-2 bg-slate-50 border border-slate-200 rounded-xl" />
      </div>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        {schedules.map((sc) => (
          <div key={sc.id} className="bg-white rounded-3xl border border-slate-200 p-5 shadow-card flex flex-col justify-between space-y-3">
            <div>
              <span className="px-2 py-0.5 bg-teal-50 text-teal-800 rounded text-[10px] font-bold">{sc.ageGroup}</span>
              <h3 className="text-sm font-bold text-slate-900 mt-2">{sc.vaccineName}</h3>
              <p className="text-xs text-slate-500">{sc.doseType} • {sc.slotsAvailable} Slots</p>
            </div>
            <div className="flex items-center justify-between pt-2 border-t border-slate-100">
              <strong className="text-base font-black text-teal-700">{sc.feeINR === 0 ? 'FREE (Govt)' : `₹${sc.feeINR}`}</strong>
              <button onClick={() => handleBook(sc)} className="px-3.5 py-2 bg-teal-600 text-white rounded-xl text-xs font-bold flex items-center gap-1">
                <Calendar className="w-3.5 h-3.5" /> Book Slot
              </button>
            </div>
          </div>
        ))}
      </div>

      {records.length > 0 && (
        <div className="bg-white rounded-3xl border border-slate-200 p-6 shadow-card space-y-3">
          <h2 className="text-base font-bold text-slate-900">Digital Immunization Certificates</h2>
          {records.map((rec) => (
            <div key={rec.id} className="p-3 bg-slate-50 border border-slate-200 rounded-2xl flex items-center justify-between text-xs">
              <div>
                <div className="font-mono font-bold text-slate-900">{rec.certificateRef} — {rec.vaccineName} ({rec.doseNumber})</div>
                <div className="text-slate-500">Recipient: {rec.recipientName} • {rec.centerName} • Date: {rec.vaccinatedDate}</div>
              </div>
              <span className="px-2.5 py-1 bg-emerald-50 text-emerald-700 font-bold rounded-lg flex items-center gap-1">
                <CheckCircle2 className="w-3.5 h-3.5" /> {rec.status}
              </span>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};
