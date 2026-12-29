import React, { useEffect, useState } from 'react';
import { useApp } from '../../context/AppContext';
import { api } from '../../services/api';
import { Appointment, AppointmentStatus } from '../../types';
import { t } from '../../utils/i18n';
import { 
  Users, 
  CheckCircle2, 
  Clock, 
  Building2, 
  Bed, 
  AlertTriangle, 
  UserPlus, 
  Search,
  Calendar,
  Activity
} from 'lucide-react';

export const HospitalStaffDashboard: React.FC = () => {
  const { appointments, isAuthenticated, updateAppointmentStatus, showToast, language } = useApp();
  const [searchTerm, setSearchTerm] = useState('');
  const [dbAppointments, setDbAppointments] = useState<Appointment[]>([]);
  const [bedStats, setBedStats] = useState<{ availableBeds: number; totalBeds: number } | null>(null);
  const [loading, setLoading] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [showWalkInModal, setShowWalkInModal] = useState(false);
  const [walkInName, setWalkInName] = useState('');
  const [walkInPhone, setWalkInPhone] = useState('');
  const [walkInDept, setWalkInDept] = useState('Emergency & Trauma');
  const [walkInSubmitting, setWalkInSubmitting] = useState(false);

  const loadStaffAppointments = async () => {
    if (!isAuthenticated) return;
    setLoading(true);
    setLoadError(null);
    try {
      const [aptRes, bedRes] = await Promise.all([
        api.get('/v1/appointments'),
        api.get('/beds/analytics'),
      ]);
      if (aptRes.success && Array.isArray(aptRes.appointments)) {
        setDbAppointments(
          aptRes.appointments.map((a: any) => ({
            id: a.id,
            appointmentNumber: a.appointmentNumber,
            queueTokenNumber: a.queueTokenNumber,
            patientId: a.patientId,
            patientName: a.patient?.user?.fullName || 'Patient',
            patientPhone: a.patient?.user?.phone || '',
            doctorId: a.doctorId,
            doctorName: a.doctor?.user?.fullName || 'Doctor',
            doctorSpecialty: a.category?.name || a.doctor?.specialty || '',
            categoryName: a.category?.name,
            hospitalId: a.hospitalId,
            hospitalName: a.hospital?.name || 'Hospital',
            date: a.date,
            timeSlot: a.timeSlot,
            type: a.type,
            status: a.status,
            fee: a.fee,
            paymentStatus: a.paymentStatus,
            symptoms: a.symptoms,
            bookedAt: a.date,
          }))
        );
      } else {
        setLoadError(aptRes.message || 'Unable to load appointments.');
      }
      if (bedRes.success && bedRes.analytics) {
        setBedStats({
          availableBeds: Number(bedRes.analytics.availableBeds ?? 0),
          totalBeds: Number(bedRes.analytics.totalBeds ?? 0),
        });
      }
    } catch (err: any) {
      setLoadError(err?.message || 'Failed to load staff intake metrics.');
    } finally {
      setLoading(false);
    }
  };

  const handleWalkInSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!walkInName.trim() || walkInName.trim().length < 2) {
      showToast('Enter walk-in patient name.', 'warning');
      return;
    }
    setWalkInSubmitting(true);
    try {
      const res: any = await api.post('/queues/generate', {
        queueType: 'EMERGENCY_TRIAGE',
        department: walkInDept,
        patientName: walkInName.trim(),
        patientPhone: walkInPhone.trim() || undefined,
        priority: 'URGENT',
        triageLevel: 'ORANGE',
      });
      if (res.success && res.token) {
        showToast(res.message || `Walk-in token ${res.token.tokenNumber} issued.`, 'success');
        setWalkInName('');
        setWalkInPhone('');
        setShowWalkInModal(false);
      } else {
        showToast(res.message || 'Failed to generate walk-in triage token.', 'error');
      }
    } finally {
      setWalkInSubmitting(false);
    }
  };

  useEffect(() => {
    loadStaffAppointments();
  }, [isAuthenticated]);

  const effectiveAppointments = isAuthenticated ? dbAppointments : appointments;
  const scheduledApts = effectiveAppointments.filter(a => ['Scheduled', 'Confirmed', 'Rescheduled'].includes(a.status));
  const checkedInApts = effectiveAppointments.filter(a => ['Checked In', 'In Queue'].includes(a.status));

  const handleStatusTransition = async (aptId: string, patientName: string, nextStatus: AppointmentStatus) => {
    if (isAuthenticated && !aptId.startsWith('apt-')) {
      const res: any = await api.patch(`/v1/appointments/${aptId}/status`, { status: nextStatus });
      if (res.success) {
        showToast(`${patientName} status updated to ${nextStatus}`, 'success');
        loadStaffAppointments();
      } else {
        showToast(res.message || 'Unable to update status', 'error');
      }
      return;
    }
    updateAppointmentStatus(aptId, nextStatus, `Hospital Staff marked status as ${nextStatus}`);
  };

  return (
    <div className="space-y-6 pb-12">
      {/* Hospital Clinical Header */}
      <div className="hospital-hero rounded-3xl p-6 sm:p-8 shadow-elevated flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 min-w-0">
        <div className="space-y-1.5 min-w-0">
          <span className="px-2.5 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wider bg-cyan-400/20 text-[#22D3EE] border border-cyan-400/30 inline-block">
            Outpatient & Admission Intake
          </span>
          <h1 className="text-2xl font-extrabold tracking-tight flex items-center gap-2">
            <Users className="w-6 h-6 text-[#22D3EE] shrink-0" />
            <span className="truncate">{t('staffDashboard', language)}</span>
          </h1>
          <p className="text-xs text-slate-300">
            AIIMS Hyderabad Outpatient Desk &bull; Shift Check-in &amp; Triage Intake
          </p>
        </div>

        <button
          type="button"
          onClick={() => setShowWalkInModal(true)}
          className="px-4 py-2.5 bg-[#DC2626] hover:bg-red-700 text-white rounded-xl text-xs font-bold shadow-xs flex items-center gap-1.5 transition-colors shrink-0"
        >
          <Activity className="w-4 h-4" />
          <span>Walk-in Triage Intake</span>
        </button>
      </div>

      {loading && (
        <div className="p-3 rounded-2xl bg-white border border-slate-200 text-xs text-slate-500 animate-pulse">
          Loading intake queue and bed capacity...
        </div>
      )}
      {loadError && (
        <div className="p-3 rounded-2xl bg-rose-50 border border-rose-200 text-rose-700 text-xs flex items-center justify-between">
          <span>{loadError}</span>
          <button type="button" onClick={loadStaffAppointments} className="px-3 py-1 rounded-lg bg-rose-600 text-white font-bold">Retry</button>
        </div>
      )}

      {/* Quick Metrics */}
      <div className="grid grid-cols-1 sm:grid-cols-4 gap-4">
        <div className="bg-white p-5 rounded-3xl border border-slate-200 shadow-card">
          <span className="text-[10px] uppercase font-bold text-slate-400">Total Today's Consultations</span>
          <p className="text-2xl font-black text-slate-900 mt-1">{effectiveAppointments.length}</p>
        </div>
        <div className="bg-white p-5 rounded-3xl border border-slate-200 shadow-card">
          <span className="text-[10px] uppercase font-bold text-amber-600">Awaiting Check-in</span>
          <p className="text-2xl font-black text-amber-600 mt-1">{scheduledApts.length}</p>
        </div>
        <div className="bg-white p-5 rounded-3xl border border-slate-200 shadow-card">
          <span className="text-[10px] uppercase font-bold text-teal-600">In Waiting Area</span>
          <p className="text-2xl font-black text-teal-600 mt-1">{checkedInApts.length}</p>
        </div>
        <div className="bg-white p-5 rounded-3xl border border-slate-200 shadow-card">
          <span className="text-[10px] uppercase font-bold text-emerald-600">Available Beds (Live DB)</span>
          <p className="text-2xl font-black text-emerald-700 mt-1">
            {bedStats ? `${bedStats.availableBeds} / ${bedStats.totalBeds}` : '-- / --'}
          </p>
        </div>
      </div>

      {/* Patient Intake Queue Table */}
      <div className="bg-white rounded-3xl border border-slate-200 shadow-card p-6 space-y-4">
        <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 pb-3 border-b border-slate-100">
          <div>
            <h2 className="text-base font-bold text-slate-900">Today's Patient Admission & Check-in Queue</h2>
            <p className="text-xs text-slate-400">Verify patient identity and move patients to consultation queue</p>
          </div>

          <div className="relative w-full sm:w-64">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-3" />
            <input
              type="text"
              placeholder="Search patient name, phone..."
              value={searchTerm}
              onChange={e => setSearchTerm(e.target.value)}
              className="w-full pl-9 pr-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs focus:ring-2 focus:ring-teal-500"
            />
          </div>
        </div>

        <div className="space-y-3">
          {effectiveAppointments
            .filter(a => a.patientName.toLowerCase().includes(searchTerm.toLowerCase()) || a.patientPhone.includes(searchTerm))
            .map(apt => (
              <div
                key={apt.id}
                className="p-4 bg-slate-50 hover:bg-white rounded-2xl border border-slate-200/80 transition-all flex flex-col sm:flex-row sm:items-center justify-between gap-4"
              >
                <div className="space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-bold text-slate-900 text-sm">{apt.patientName}</span>
                    <span className="text-xs text-slate-400 font-mono">({apt.patientPhone})</span>
                    {apt.queueTokenNumber && (
                      <span className="px-2 py-0.5 rounded-full text-[10px] font-mono font-bold bg-teal-50 text-teal-800 border border-teal-200">
                        {apt.queueTokenNumber}
                      </span>
                    )}
                    <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold uppercase ${
                      ['Checked In', 'In Queue'].includes(apt.status) ? 'bg-teal-100 text-teal-800' :
                      apt.status === 'In Consultation' ? 'bg-indigo-100 text-indigo-800' :
                      apt.status === 'Completed' ? 'bg-emerald-100 text-emerald-800' : 'bg-slate-200 text-slate-700'
                    }`}>
                      {apt.status}
                    </span>
                  </div>

                  <p className="text-xs text-slate-600">
                    Consultation with <strong>{apt.doctorName}</strong> ({apt.categoryName || apt.doctorSpecialty}) • Slot: <strong>{apt.date} {apt.timeSlot}</strong>
                  </p>
                  {apt.symptoms && (
                    <span className="text-[11px] text-teal-700 font-medium">Chief Complaint: {apt.symptoms}</span>
                  )}
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  {['Scheduled', 'Confirmed', 'Rescheduled'].includes(apt.status) && (
                    <>
                      <button
                        type="button"
                        onClick={() => handleStatusTransition(apt.id, apt.patientName, 'Checked In')}
                        className="px-3.5 py-2 bg-teal-600 hover:bg-teal-700 text-white rounded-xl text-xs font-bold shadow-xs transition-colors flex items-center gap-1.5"
                      >
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        <span>Check In</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => handleStatusTransition(apt.id, apt.patientName, 'In Queue')}
                        className="px-3 py-2 bg-sky-50 hover:bg-sky-100 text-sky-800 rounded-xl text-xs font-bold border border-sky-200"
                      >
                        Move to Queue
                      </button>
                    </>
                  )}

                  {['Checked In', 'In Queue'].includes(apt.status) && (
                    <span className="text-xs font-bold text-teal-700 flex items-center gap-1.5">
                      <Clock className="w-4 h-4 text-teal-600" />
                      <span>{apt.status === 'In Queue' ? 'In Active OPD Queue' : 'Waiting for Doctor'}</span>
                    </span>
                  )}

                  {apt.status === 'In Consultation' && (
                    <span className="text-xs font-bold text-indigo-700 flex items-center gap-1.5">
                      <Activity className="w-4 h-4 text-indigo-600" />
                      <span>Inside Examination Room</span>
                    </span>
                  )}
                </div>
              </div>
            ))}
        </div>
      </div>

      {showWalkInModal && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-xs flex items-center justify-center p-4">
          <form onSubmit={handleWalkInSubmit} className="bg-white rounded-3xl border border-slate-200 max-w-md w-full p-6 shadow-2xl space-y-4">
            <h3 className="text-base font-bold text-slate-900 flex items-center gap-2">
              <Activity className="w-4 h-4 text-[#DC2626]" />
              <span>Walk-in Emergency Triage Token</span>
            </h3>
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">Patient Name</label>
              <input
                type="text"
                required
                value={walkInName}
                onChange={(e) => setWalkInName(e.target.value)}
                placeholder="Patient full name"
                className="w-full p-2.5 bg-slate-50 border border-slate-200 rounded-xl text-xs"
              />
            </div>
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">Phone (Optional)</label>
              <input
                type="tel"
                value={walkInPhone}
                onChange={(e) => setWalkInPhone(e.target.value)}
                placeholder="+91 98765 00000"
                className="w-full p-2.5 bg-slate-50 border border-slate-200 rounded-xl text-xs"
              />
            </div>
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">Triage Department</label>
              <select
                value={walkInDept}
                onChange={(e) => setWalkInDept(e.target.value)}
                className="w-full p-2.5 bg-slate-50 border border-slate-200 rounded-xl text-xs"
              >
                <option value="Emergency & Trauma">Emergency &amp; Trauma</option>
                <option value="General Medicine">General Medicine</option>
                <option value="Cardiology">Cardiology</option>
                <option value="Pediatrics">Pediatrics</option>
              </select>
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button type="button" onClick={() => setShowWalkInModal(false)} className="px-4 py-2 text-xs font-semibold text-slate-600">
                Cancel
              </button>
              <button
                type="submit"
                disabled={walkInSubmitting}
                className="px-4 py-2 rounded-xl bg-[#DC2626] text-white text-xs font-bold disabled:opacity-50"
              >
                {walkInSubmitting ? 'Issuing Token...' : 'Issue Triage Token'}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};
