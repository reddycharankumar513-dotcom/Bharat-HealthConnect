import React, { useEffect, useState } from 'react';
import { Calendar, MapPin, Package, Route, Truck, AlertTriangle } from 'lucide-react';
import { api } from '../../services/api';
import { useApp } from '../../context/AppContext';

export const MobileMedicalUnitPage: React.FC = () => {
  const { isAuthenticated, showToast } = useApp();
  const [data, setData] = useState<any>(null);
  const [campTitle, setCampTitle] = useState('Pedakakani Outreach Camp');
  const [villageName, setVillageName] = useState('Koppuravuru');
  const [unitId, setUnitId] = useState('');
  const [campDate, setCampDate] = useState('2026-12-30');
  const [patientFirstName, setPatientFirstName] = useState('');
  const [chiefComplaint, setChiefComplaint] = useState('');
  const [selectedCampId, setSelectedCampId] = useState('');
  const [selectedInvId, setSelectedInvId] = useState('');
  const [plannedRoute, setPlannedRoute] = useState<any>(null);

  const loadData = async () => {
    if (!isAuthenticated) return;
    const res: any = await api.get('/v1/mobile-units').catch(() => null);
    if (res?.success) {
      setData(res);
      if (!unitId && res.units?.[0]) setUnitId(res.units[0].id);
      if (!selectedCampId && res.camps?.[0]) setSelectedCampId(res.camps[0].id);
      if (!selectedInvId && res.inventory?.[0]) setSelectedInvId(res.inventory[0].id);
    }
  };

  useEffect(() => {
    loadData();
  }, [isAuthenticated]);

  const handleScheduleCamp = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!unitId) return;
    const res: any = await api.post('/v1/medical-camps', {
      title: campTitle,
      unitId,
      villageName,
      campDate,
      latitude: 16.3652,
      longitude: 80.4914,
    });
    if (res.success) {
      showToast(`Scheduled camp ${res.camp.campCode} (${villageName}).`, 'success');
      loadData();
    } else {
      showToast(res.message || 'Unable to schedule camp.', 'error');
    }
  };

  const handlePlanRoute = async () => {
    if (!unitId) return;
    const res: any = await api.post(`/v1/mobile-units/${unitId}/routes`, {
      stops: [
        { villageName: 'Koppuravuru', lat: 16.3652, lng: 80.4914 },
        { villageName: 'Nidamarru', lat: 16.4421, lng: 80.5112 },
        { villageName: 'Nutakki', lat: 16.4255, lng: 80.6054 },
      ],
    });
    if (res.success) {
      setPlannedRoute(res);
      showToast('Multi-stop mobile clinic route optimized (Estimated road ETA).', 'success');
      loadData();
    }
  };

  const handleRecordVisit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedCampId || !patientFirstName.trim()) return;
    const res: any = await api.post(`/v1/medical-camps/${selectedCampId}/visits`, {
      patientFirstName,
      chiefComplaint: chiefComplaint || 'Outreach OPD & Hb check',
      inventoryItemId: selectedInvId || undefined,
      dispenseQuantity: selectedInvId ? 1 : 0,
      prescriptionIssued: true,
    });
    if (res.success) {
      showToast(`Visit recorded (${res.visit.queueToken}).`, 'success');
      setPatientFirstName('');
      setChiefComplaint('');
      loadData();
    } else {
      showToast(res.message || 'Failed to record camp visit.', 'error');
    }
  };

  const summary = data?.summary;

  return (
    <div className="space-y-5">
      <div className="bg-gradient-to-r from-[#071B33] via-[#0E2942] to-[#2563EB] rounded-3xl p-5 sm:p-6 text-white shadow-sm">
        <span className="text-[11px] font-bold uppercase tracking-wider text-cyan-300">
          Module 2 · Mobile Outreach Fleet · Synthetic Registry (SIM-*)
        </span>
        <h1 className="text-xl sm:text-2xl font-extrabold mt-1 flex items-center gap-2">
          <Truck className="w-6 h-6 text-cyan-300" />
          Mobile Medical Unit Management
        </h1>
        <p className="text-xs sm:text-sm text-slate-200 mt-1">
          Underserved village camps, multi-stop route optimization (estimated vs confirmed ETA), duty-hour location controls, and atomic medicine inventory.
        </p>
      </div>

      {summary && (
        <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-6 gap-3">
          {[
            { label: 'Active MMUs', val: `${summary.activeUnitsCount}/${summary.totalUnitsCount}` },
            { label: 'Scheduled Camps', val: summary.scheduledCampsCount },
            { label: 'Villages Served', val: summary.villagesServedCount },
            { label: 'Patients Served', val: summary.patientsServedCount },
            { label: 'Low-Stock Batches', val: summary.lowStockBatchesCount },
            { label: 'Incomplete Camps', val: summary.incompleteReportingCamps },
          ].map((k) => (
            <div key={k.label} className="p-3.5 rounded-2xl bg-white dark:bg-[#071B33] border border-slate-200 dark:border-slate-800">
              <p className="text-[11px] text-slate-500 font-semibold">{k.label}</p>
              <p className="text-lg font-extrabold text-[#071B33] dark:text-white mt-0.5">{k.val}</p>
            </div>
          ))}
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
        {/* Fleet & Route Planning */}
        <div className="bg-white dark:bg-[#071B33] rounded-2xl border border-slate-200 dark:border-slate-800 p-4 space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-extrabold text-[#071B33] dark:text-white flex items-center gap-2">
              <Route className="w-4 h-4 text-[#0D9488]" />
              Registered MMUs &amp; Routes
            </h2>
            <button
              type="button"
              onClick={handlePlanRoute}
              className="px-2.5 py-1 rounded-lg bg-[#0D9488] text-white text-[11px] font-bold"
            >
              Optimize Route
            </button>
          </div>
          <div className="space-y-2">
            {(data?.units || []).map((u: any) => (
              <div key={u.id} className="p-3 rounded-xl bg-slate-50 dark:bg-[#020617] border border-slate-200 dark:border-slate-800 text-xs">
                <div className="flex justify-between font-bold text-[#071B33] dark:text-white">
                  <span>{u.name}</span>
                  <span className="text-[#0D9488]">{u.operationalStatus}</span>
                </div>
                <p className="text-[11px] text-slate-500 mt-0.5">
                  {u.unitCode} · Vehicle {u.registrationNumber} · Shift {u.workingHoursWindow}
                </p>
              </div>
            ))}
          </div>

          {plannedRoute && (
            <div className="p-3 rounded-xl bg-cyan-50 dark:bg-cyan-950/30 border border-cyan-200 dark:border-cyan-800 text-xs space-y-1.5">
              <p className="font-bold text-[#071B33] dark:text-white">
                Multi-Stop Sequence ({plannedRoute.route.totalEstimatedRoadKm} km est. road · {plannedRoute.route.etaType})
              </p>
              {(plannedRoute.orderedStops || []).map((st: any) => (
                <p key={st.stopOrder} className="text-[11px] text-slate-600 dark:text-slate-300">
                  Stop {st.stopOrder}: {st.villageName} — ~{st.estimatedTravelMinutes} mins ({st.estimatedRoadKmFromPrev} km)
                </p>
              ))}
            </div>
          )}
        </div>

        {/* Village Camp Scheduler */}
        <div className="bg-white dark:bg-[#071B33] rounded-2xl border border-slate-200 dark:border-slate-800 p-4 space-y-3">
          <h2 className="text-sm font-extrabold text-[#071B33] dark:text-white flex items-center gap-2">
            <Calendar className="w-4 h-4 text-[#0D9488]" />
            Schedule Village Health Camp
          </h2>
          <form onSubmit={handleScheduleCamp} className="space-y-2.5 text-xs">
            <input
              value={campTitle}
              onChange={(e) => setCampTitle(e.target.value)}
              placeholder="Camp Title"
              className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#020617]"
            />
            <div className="grid grid-cols-2 gap-2">
              <input
                value={villageName}
                onChange={(e) => setVillageName(e.target.value)}
                placeholder="Village Name"
                className="px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#020617]"
              />
              <input
                type="date"
                value={campDate}
                onChange={(e) => setCampDate(e.target.value)}
                className="px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#020617]"
              />
            </div>
            <button type="submit" className="w-full py-2 rounded-xl bg-[#2563EB] text-white font-bold">
              Publish Camp &amp; Queue Multilingual Notices
            </button>
          </form>

          <div className="space-y-2 pt-1 max-h-60 overflow-y-auto">
            {(data?.camps || []).map((c: any) => (
              <div key={c.id} className="p-2.5 rounded-xl bg-slate-50 dark:bg-[#020617] border border-slate-200 dark:border-slate-800 text-xs">
                <div className="flex justify-between font-bold">
                  <span>{c.villageName} · {c.campDate}</span>
                  <span className="text-[#0D9488]">{c.status}</span>
                </div>
                <p className="text-[11px] text-slate-500">{c.campCode} · {c.completedCount}/{c.expectedSlots} visits completed</p>
              </div>
            ))}
          </div>
        </div>

        {/* Camp Visit + Transactional Inventory */}
        <div className="bg-white dark:bg-[#071B33] rounded-2xl border border-slate-200 dark:border-slate-800 p-4 space-y-3">
          <h2 className="text-sm font-extrabold text-[#071B33] dark:text-white flex items-center gap-2">
            <Package className="w-4 h-4 text-[#0D9488]" />
            Camp Visit &amp; Atomic Stock Dispensing
          </h2>
          <form onSubmit={handleRecordVisit} className="space-y-2.5 text-xs">
            <select
              value={selectedCampId}
              onChange={(e) => setSelectedCampId(e.target.value)}
              className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#020617]"
            >
              {(data?.camps || []).map((c: any) => (
                <option key={c.id} value={c.id}>{c.villageName} ({c.campCode})</option>
              ))}
            </select>
            <input
              value={patientFirstName}
              onChange={(e) => setPatientFirstName(e.target.value)}
              placeholder="Citizen first name (Synthetic)"
              className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#020617]"
              required
            />
            <input
              value={chiefComplaint}
              onChange={(e) => setChiefComplaint(e.target.value)}
              placeholder="Clinical measurements / complaint"
              className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#020617]"
            />
            <select
              value={selectedInvId}
              onChange={(e) => setSelectedInvId(e.target.value)}
              className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#020617]"
            >
              {(data?.inventory || []).map((i: any) => (
                <option key={i.id} value={i.id}>{i.medicineName} ({i.quantity} left · {i.status})</option>
              ))}
            </select>
            <button type="submit" className="w-full py-2 rounded-xl bg-[#0D9488] text-white font-bold">
              Record Camp Visit &amp; Dispense 1 Unit
            </button>
          </form>

          <div className="space-y-1.5 pt-2">
            {(data?.inventory || []).map((item: any) => (
              <div key={item.id} className="flex items-center justify-between text-xs p-2 rounded-lg bg-slate-50 dark:bg-[#020617]">
                <span className="truncate font-medium">{item.medicineName}</span>
                <span className={`font-bold flex items-center gap-1 ${item.status === 'LOW_STOCK' ? 'text-amber-600' : 'text-emerald-600'}`}>
                  {item.status === 'LOW_STOCK' && <AlertTriangle className="w-3 h-3" />}
                  {item.quantity}
                </span>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
};
