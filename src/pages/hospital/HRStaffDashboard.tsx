import React, { useEffect, useState } from 'react';
import { Users, Calendar, Clock, CheckCircle2, XCircle, Plus, RefreshCw, Briefcase, Wallet } from 'lucide-react';
import { api } from '../../services/api';
import { useApp } from '../../context/AppContext';
import { StatCard } from '../../components/common/StatCard';

export const HRStaffDashboard: React.FC = () => {
  const { isAuthenticated, showToast } = useApp();
  const [staff, setStaff] = useState<any[]>([]);
  const [shifts, setShifts] = useState<any[]>([]);
  const [leaves, setLeaves] = useState<any[]>([]);
  const [summary, setSummary] = useState<any>({});
  const [loading, setLoading] = useState(true);

  const [fullName, setFullName] = useState('');
  const [department, setDepartment] = useState('Critical Care & ICU');
  const [designation, setDesignation] = useState('Staff Nurse');
  const [baseSalaryINR, setBaseSalaryINR] = useState('48000');

  const [shiftStaffId, setShiftStaffId] = useState('');
  const [shiftDate, setShiftDate] = useState('2026-12-15');
  const [shiftWindow, setShiftWindow] = useState('08:00-16:00');
  const [wardOrUnit, setWardOrUnit] = useState('General Ward A');

  const loadHr = async () => {
    if (!isAuthenticated) {
      setLoading(false);
      return;
    }
    setLoading(true);
    try {
      const res: any = await api.get('/operations/hr');
      if (res.success) {
        setStaff(res.staff || []);
        setShifts(res.shifts || []);
        setLeaves(res.leaves || []);
        setSummary(res.summary || {});
        if (!shiftStaffId && res.staff?.[0]?.id) setShiftStaffId(res.staff[0].id);
      }
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadHr();
  }, [isAuthenticated]);

  const handleAddStaff = async (e: React.FormEvent) => {
    e.preventDefault();
    const res: any = await api.post('/operations/hr/staff', {
      fullName,
      department,
      designation,
      baseSalaryINR: Number(baseSalaryINR),
    });
    if (res.success) {
      showToast('Staff record added to HR & payroll registry.', 'success');
      setFullName('');
      loadHr();
    } else {
      showToast(res.message || 'Could not add staff record.', 'error');
    }
  };

  const toggleAttendance = async (member: any) => {
    const next = member.attendanceStatus === 'PRESENT' ? 'OFF_DUTY' : 'PRESENT';
    const res: any = await api.patch(`/operations/hr/staff/${member.id}/attendance`, {
      attendanceStatus: next,
    });
    if (res.success) {
      showToast(`${member.fullName} marked ${next}`, 'info');
      loadHr();
    }
  };

  const handleScheduleShift = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!shiftStaffId) return;
    const res: any = await api.post('/operations/hr/shifts', {
      staffId: shiftStaffId,
      shiftDate,
      shiftWindow,
      wardOrUnit,
    });
    if (res.success) {
      showToast('Hospital duty shift scheduled.', 'success');
      loadHr();
    }
  };

  const reviewLeave = async (leaveId: string, status: 'APPROVED' | 'REJECTED') => {
    const res: any = await api.patch(`/operations/hr/leaves/${leaveId}`, { status });
    if (res.success) {
      showToast(`Leave request ${status.toLowerCase()}.`, 'success');
      loadHr();
    }
  };

  return (
    <div className="space-y-6 pb-12">
      <div className="bg-gradient-to-r from-[#071A2B] via-[#0E2942] to-teal-950 text-white rounded-3xl p-6 sm:p-8 flex flex-col sm:flex-row sm:items-center justify-between gap-4 shadow-elevated">
        <div className="space-y-1">
          <span className="px-2.5 py-0.5 rounded-full bg-teal-500/20 text-teal-200 border border-teal-400/30 text-[10px] font-bold uppercase tracking-wider">
            Hospital Workforce Operations
          </span>
          <h1 className="text-2xl sm:text-3xl font-black tracking-tight">HR, Rostering, Attendance & Payroll Prep</h1>
          <p className="text-xs text-slate-300">
            Staff credential tracking, shift allocation, leave approvals, workload score & monthly payroll readiness
          </p>
        </div>
        <button type="button" onClick={loadHr} className="px-3.5 py-2 bg-white/10 hover:bg-white/20 rounded-xl text-xs font-bold flex items-center gap-1.5 self-start">
          <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
          <span>Refresh</span>
        </button>
      </div>

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <StatCard title="Registered Staff" value={summary.totalStaff ?? staff.length} subtitle="Active hospital payroll" icon={<Users className="w-5 h-5 text-[#2563EB]" />} iconBgColor="bg-blue-50" />
        <StatCard title="On Duty Today" value={summary.presentCount ?? 0} subtitle={`${summary.onLeaveCount ?? 0} on leave`} icon={<Clock className="w-5 h-5 text-[#0D9488]" />} iconBgColor="bg-teal-50" />
        <StatCard title="Credentials Verified" value={summary.credentialsVerifiedCount ?? 0} subtitle="HPR / NMC aligned" icon={<Briefcase className="w-5 h-5 text-emerald-600" />} iconBgColor="bg-emerald-50" />
        <StatCard title="Est. Payroll Prep" value={`₹${Number(summary.payrollEstimatedINR || 0).toLocaleString('en-IN')}`} subtitle="Base monthly estimate" icon={<Wallet className="w-5 h-5 text-indigo-600" />} iconBgColor="bg-indigo-50" />
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Staff Onboarding & Attendance */}
        <div className="bg-white rounded-2xl border border-slate-200 p-5 space-y-4">
          <h2 className="text-base font-bold text-[#071A2B]">Register Hospital Staff</h2>
          <form onSubmit={handleAddStaff} className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-xs">
            <input required value={fullName} onChange={(e) => setFullName(e.target.value)} placeholder="Staff Full Name" className="p-2.5 bg-slate-50 border border-slate-200 rounded-xl" />
            <input required value={department} onChange={(e) => setDepartment(e.target.value)} placeholder="Department" className="p-2.5 bg-slate-50 border border-slate-200 rounded-xl" />
            <input required value={designation} onChange={(e) => setDesignation(e.target.value)} placeholder="Designation" className="p-2.5 bg-slate-50 border border-slate-200 rounded-xl" />
            <input required type="number" value={baseSalaryINR} onChange={(e) => setBaseSalaryINR(e.target.value)} placeholder="Monthly Base ₹" className="p-2.5 bg-slate-50 border border-slate-200 rounded-xl" />
            <button type="submit" className="sm:col-span-2 py-2.5 bg-[#0D9488] hover:bg-[#0F766E] text-white font-bold rounded-xl flex items-center justify-center gap-1.5">
              <Plus className="w-4 h-4" /> <span>Onboard Staff Member</span>
            </button>
          </form>

          <div className="space-y-2 pt-2 max-h-72 overflow-y-auto">
            {staff.map((m) => (
              <div key={m.id} className="p-3 bg-slate-50 border border-slate-200 rounded-xl flex flex-wrap items-center justify-between gap-2 text-xs">
                <div>
                  <div className="font-bold text-slate-900">{m.fullName} <span className="font-mono text-[10px] text-slate-500">({m.employeeCode})</span></div>
                  <div className="text-slate-500">{m.department} &bull; {m.designation} &bull; Workload {m.workloadScore}%</div>
                </div>
                <button
                  type="button"
                  onClick={() => toggleAttendance(m)}
                  className={`px-2.5 py-1 rounded-lg font-bold text-[10px] ${
                    m.attendanceStatus === 'PRESENT' ? 'bg-emerald-100 text-emerald-800' : 'bg-slate-200 text-slate-700'
                  }`}
                >
                  {m.attendanceStatus}
                </button>
              </div>
            ))}
          </div>
        </div>

        {/* Duty Shift Scheduling & Leave Requests */}
        <div className="space-y-5">
          <div className="bg-white rounded-2xl border border-slate-200 p-5 space-y-3">
            <h2 className="text-base font-bold text-[#071A2B] flex items-center gap-2">
              <Calendar className="w-4 h-4 text-[#2563EB]" /> Shift Allocation
            </h2>
            <form onSubmit={handleScheduleShift} className="grid grid-cols-2 gap-2.5 text-xs">
              <select value={shiftStaffId} onChange={(e) => setShiftStaffId(e.target.value)} className="p-2.5 bg-slate-50 border border-slate-200 rounded-xl col-span-2">
                {staff.map((s) => <option key={s.id} value={s.id}>{s.fullName} ({s.department})</option>)}
              </select>
              <input type="date" value={shiftDate} onChange={(e) => setShiftDate(e.target.value)} className="p-2.5 bg-slate-50 border border-slate-200 rounded-xl" />
              <select value={shiftWindow} onChange={(e) => setShiftWindow(e.target.value)} className="p-2.5 bg-slate-50 border border-slate-200 rounded-xl">
                <option value="08:00-16:00">Morning (08:00-16:00)</option>
                <option value="16:00-00:00">Evening (16:00-00:00)</option>
                <option value="00:00-08:00">Night (00:00-08:00)</option>
              </select>
              <input value={wardOrUnit} onChange={(e) => setWardOrUnit(e.target.value)} placeholder="Assigned Ward / Unit" className="p-2.5 bg-slate-50 border border-slate-200 rounded-xl col-span-2" />
              <button type="submit" className="col-span-2 py-2.5 bg-[#071A2B] text-white font-bold rounded-xl">Assign Duty Shift</button>
            </form>

            <div className="space-y-1.5 max-h-40 overflow-y-auto pt-1">
              {shifts.map((sh) => (
                <div key={sh.id} className="px-3 py-2 bg-slate-50 rounded-xl border border-slate-200 flex justify-between text-[11px]">
                  <span className="font-semibold text-slate-800">{sh.shiftDate} ({sh.shiftWindow})</span>
                  <span className="text-slate-600">{sh.wardOrUnit} &bull; <strong>{sh.status}</strong></span>
                </div>
              ))}
            </div>
          </div>

          <div className="bg-white rounded-2xl border border-slate-200 p-5 space-y-3">
            <h2 className="text-base font-bold text-[#071A2B]">Pending Leave Approvals ({leaves.length})</h2>
            {leaves.length === 0 ? (
              <p className="text-xs text-slate-400">No leave requests queued.</p>
            ) : (
              leaves.map((lv) => (
                <div key={lv.id} className="p-3 bg-slate-50 border border-slate-200 rounded-xl flex items-center justify-between gap-2 text-xs">
                  <div>
                    <div className="font-bold text-slate-900">{lv.staff?.fullName} ({lv.leaveType})</div>
                    <div className="text-slate-500">{lv.startDate} → {lv.endDate}: {lv.reason}</div>
                  </div>
                  {lv.status === 'PENDING' ? (
                    <div className="flex gap-1.5">
                      <button type="button" onClick={() => reviewLeave(lv.id, 'APPROVED')} className="p-1.5 bg-emerald-600 text-white rounded-lg"><CheckCircle2 className="w-4 h-4" /></button>
                      <button type="button" onClick={() => reviewLeave(lv.id, 'REJECTED')} className="p-1.5 bg-rose-600 text-white rounded-lg"><XCircle className="w-4 h-4" /></button>
                    </div>
                  ) : (
                    <span className="px-2 py-0.5 rounded bg-slate-200 font-bold text-[10px]">{lv.status}</span>
                  )}
                </div>
              ))
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
