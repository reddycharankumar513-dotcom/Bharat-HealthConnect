import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { api } from '../../services/api';
import { useApp } from '../../context/AppContext';
import { t } from '../../utils/i18n';
import {
  Building2,
  Users,
  Activity,
  Bed,
  TrendingUp,
  Ticket,
  Stethoscope,
  AlertCircle,
  ArrowRight,
  Maximize2,
  Minimize2,
  Moon,
  Sun,
  Calendar,
  Clock,
  CheckCircle2,
} from 'lucide-react';
import {
  AreaChart,
  Area,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
} from 'recharts';

export const HospitalAdminDashboard: React.FC = () => {
  const { language } = useApp();
  const [hospital, setHospital] = useState<any>(null);
  const [overview, setOverview] = useState<any>(null);
  const [queueStats, setQueueStats] = useState<any>(null);
  const [appointments, setAppointments] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [fullscreenOps, setFullscreenOps] = useState(false);
  const [commandDarkMode, setCommandDarkMode] = useState(false);

  const loadHospitalDashboard = async () => {
    setLoading(true);
    setLoadError(null);
    try {
      const [ovRes, qRes, aptRes] = await Promise.all([
        api.get('/hospital/overview'),
        api.get('/queues/analytics'),
        api.get('/v1/appointments'),
      ]);
      if (ovRes.success) {
        setHospital(ovRes.hospital);
        setOverview(ovRes.overview);
      } else {
        setLoadError(ovRes.message || 'Unable to load hospital overview.');
      }
      if (qRes.success) setQueueStats(qRes.analytics);
      if (aptRes.success && Array.isArray(aptRes.appointments)) setAppointments(aptRes.appointments);
    } catch (err: any) {
      setLoadError(err?.message || 'Failed to reach hospital dashboard APIs.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadHospitalDashboard();
  }, []);

  const queueChartData = queueStats?.byType
    ? Object.entries(queueStats.byType).map(([name, counts]: [string, any]) => ({
        queue: name.replace('_TRIAGE', ''),
        waiting: counts.waiting,
        completed: counts.completed,
      }))
    : [
        { queue: 'OPD', waiting: 0, completed: 0 },
        { queue: 'LAB', waiting: 0, completed: 0 },
        { queue: 'PHARMACY', waiting: 0, completed: 0 },
      ];

  const cardCls = commandDarkMode
    ? 'bg-[#101C26] border-slate-800 text-white'
    : 'bg-white dark:bg-[#101C26] border-slate-200 dark:border-slate-800 text-[#080F20] dark:text-white shadow-subtle';

  const mutedText = commandDarkMode ? 'text-slate-400' : 'text-[#475569] dark:text-slate-400';

  return (
    <div
      className={`${
        fullscreenOps
          ? `fixed inset-0 z-50 overflow-y-auto p-6 lg:p-8 space-y-6 ${
              commandDarkMode ? 'bg-[#03090C] text-white' : 'bg-[#F5F7FA] text-[#080F20]'
            }`
          : commandDarkMode
            ? 'rounded-3xl bg-[#03090C] text-white p-5 sm:p-6 space-y-6 border border-slate-800'
            : 'space-y-6 pb-12'
      }`}
    >
      {loading && (
        <div className="p-4 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#101C26] text-xs font-semibold text-slate-500 animate-pulse">
          Loading hospital operations, queues, and appointments...
        </div>
      )}

      {loadError && (
        <div className="p-4 rounded-2xl border border-rose-200 bg-rose-50 text-rose-800 text-xs flex items-center justify-between gap-3">
          <span><strong>Error:</strong> {loadError}</span>
          <button
            type="button"
            onClick={loadHospitalDashboard}
            className="px-3 py-1.5 rounded-lg bg-rose-600 text-white font-bold text-[11px]"
          >
            Retry
          </button>
        </div>
      )}

      {/* Top Clinical Governance Bar (Reference Image 2 clean style + Optional Ref 1 Command Mode) */}
      <div className={`rounded-2xl border p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4 ${cardCls}`}>
        <div className="space-y-1 min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <span className="px-2.5 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wider bg-blue-50 dark:bg-blue-950/60 text-[#2563EB] dark:text-[#22D3EE] border border-blue-200 dark:border-blue-800">
              {t('hospitalDashboard', language)}
            </span>
            <span className="px-2 py-0.5 rounded-full text-[10px] font-mono font-bold bg-amber-50 dark:bg-amber-950/50 text-amber-800 dark:text-amber-300 border border-amber-200 dark:border-amber-800">
              Seeded Clinical Dataset
            </span>
          </div>
          <h1 className="font-display text-xl sm:text-2xl font-extrabold tracking-tight truncate">
            {hospital?.name || 'AIIMS Hyderabad Super Speciality Hospital'}
          </h1>
          <p className={`text-xs ${mutedText}`}>
            {hospital ? `${hospital.address}, ${hospital.city}` : 'Hyderabad'} &bull; {overview?.branchesCount || 1} Branch &bull; Tracked Beds: {overview?.totalBeds ?? '--'}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => setCommandDarkMode((d) => !d)}
            className="px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-bold inline-flex items-center gap-1.5 hover:border-[#0D9488]"
          >
            {commandDarkMode ? <Sun className="w-3.5 h-3.5 text-[#00D084]" /> : <Moon className="w-3.5 h-3.5 text-[#2563EB]" />}
            <span>{commandDarkMode ? 'Clinical Light View' : 'Command Center Dark'}</span>
          </button>
          <button
            type="button"
            onClick={() => setFullscreenOps((f) => !f)}
            className="px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-bold inline-flex items-center gap-1.5"
          >
            {fullscreenOps ? <Minimize2 className="w-3.5 h-3.5" /> : <Maximize2 className="w-3.5 h-3.5" />}
            <span>{fullscreenOps ? 'Exit Full-Screen' : 'Full-Screen'}</span>
          </button>
          <Link
            to="/hospital/queues"
            className="px-4 py-2 rounded-xl bg-[#2563EB] hover:bg-[#1D4ED8] text-white text-xs font-bold inline-flex items-center gap-1.5"
          >
            <Ticket className="w-3.5 h-3.5" />
            <span>Queue Board</span>
          </Link>
        </div>
      </div>

      {/* TOP ROW: Total Patients, Today's Appointments, Available Doctors, Bed Occupancy */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        {[
          {
            label: 'Total Tracked Patients / IPD',
            val: overview?.activeAdmissions ?? overview?.totalBeds ?? 0,
            sub: `${overview?.activeAdmissions ?? 0} Active Inpatient Admissions`,
            icon: <Users className="w-4 h-4 text-[#2563EB]" />,
          },
          {
            label: "Today's Queue & Appointments",
            val: appointments.length || overview?.waitingQueueCount || 0,
            sub: `${appointments.filter((a: any) => !['Cancelled', 'Completed'].includes(a.status)).length} Active • Avg Wait ${queueStats?.avgEstimatedWaitMins ?? 0} mins`,
            icon: <Calendar className="w-4 h-4 text-[#0D9488]" />,
          },
          {
            label: 'Available Doctors / Staff',
            val: overview?.departmentsCount ? `${overview.departmentsCount} Depts` : 'Active',
            sub: `${overview?.scheduledSurgeries ?? 0} Surgeries Scheduled`,
            icon: <Stethoscope className="w-4 h-4 text-[#16A34A]" />,
          },
          {
            label: 'Bed Occupancy Rate',
            val: `${overview?.occupancyRate ?? 0}%`,
            sub: `${overview?.availableBeds ?? 0} of ${overview?.totalBeds ?? 0} Free (ICU: ${overview?.icuBedsFree ?? 0})`,
            icon: <Bed className="w-4 h-4 text-[#D97706]" />,
          },
        ].map((kpi) => (
          <div key={kpi.label} className={`rounded-2xl border p-4 space-y-2 ${cardCls}`}>
            <div className="flex items-center justify-between">
              <span className={`text-[11px] font-bold uppercase tracking-wider ${mutedText}`}>{kpi.label}</span>
              {kpi.icon}
            </div>
            <div className="text-2xl font-extrabold">{kpi.val}</div>
            <div className={`text-[11px] ${mutedText}`}>{kpi.sub}</div>
          </div>
        ))}
      </div>

      {/* MAIN GRID: Center Analytics + Right Operational Sidebar */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
        <div className="xl:col-span-9 space-y-6">
          {/* Middle Section: Patient Flow Chart + Department Performance */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <div className={`rounded-2xl border p-5 space-y-3 ${cardCls}`}>
              <h2 className="text-sm font-bold flex items-center gap-2">
                <TrendingUp className="w-4 h-4 text-[#2563EB]" />
                <span>Patient Flow &amp; Queue Throughput</span>
              </h2>
              <div className="h-56 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <AreaChart data={queueChartData}>
                    <CartesianGrid strokeDasharray="3 3" stroke={commandDarkMode ? '#1e293b' : '#e2e8f0'} />
                    <XAxis dataKey="queue" stroke="#64748b" fontSize={11} />
                    <YAxis stroke="#64748b" fontSize={11} />
                    <Tooltip />
                    <Area type="monotone" dataKey="completed" stroke="#00D084" fill="#00D084" fillOpacity={0.18} name="Completed" />
                    <Area type="monotone" dataKey="waiting" stroke="#2563EB" fill="#2563EB" fillOpacity={0.15} name="Waiting" />
                  </AreaChart>
                </ResponsiveContainer>
              </div>
            </div>

            <div className={`rounded-2xl border p-5 space-y-3 ${cardCls}`}>
              <h2 className="text-sm font-bold flex items-center gap-2">
                <Activity className="w-4 h-4 text-[#00D084]" />
                <span>Department &amp; Counter Performance</span>
              </h2>
              <div className="h-56 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={queueChartData}>
                    <CartesianGrid strokeDasharray="3 3" stroke={commandDarkMode ? '#1e293b' : '#e2e8f0'} />
                    <XAxis dataKey="queue" stroke="#64748b" fontSize={11} />
                    <YAxis stroke="#64748b" fontSize={11} />
                    <Tooltip />
                    <Bar dataKey="waiting" fill="#D97706" radius={[5, 5, 0, 0]} name="Waiting" />
                    <Bar dataKey="completed" fill="#2563EB" radius={[5, 5, 0, 0]} name="Completed" />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>
          </div>

          {/* Bottom Section: Staff, Beds, Admissions & Department Shortcuts */}
          <div className={`rounded-2xl border p-5 space-y-4 ${cardCls}`}>
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-bold">Hospital Modules &amp; Admissions Control</h2>
              <Link to="/hospital/admissions" className="text-xs font-bold text-[#2563EB] hover:underline">
                Manage IPD Admissions →
              </Link>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3 text-xs">
              {[
                { label: 'Bed & 3D ICU Matrix', path: '/hospital/beds', meta: `${overview?.availableBeds ?? 0} free beds` },
                { label: 'Operation Theatres', path: '/hospital/ot', meta: `${overview?.scheduledSurgeries ?? 0} scheduled` },
                { label: 'Departments & Pricing', path: '/hospital/departments', meta: `${overview?.departmentsCount ?? 0} units` },
                { label: 'Doctors & Staff Roster', path: '/hospital/staff', meta: 'Clinical shifts' },
                { label: 'HR & Payroll Prep', path: '/hr', meta: 'Attendance & leave' },
                { label: 'Complaints & Visitors', path: '/hospital/complaints', meta: `${overview?.openComplaints ?? 0} open alerts` },
              ].map((m) => (
                <Link
                  key={m.path}
                  to={m.path}
                  className={`p-3.5 rounded-xl border flex items-center justify-between transition-colors ${
                    commandDarkMode
                      ? 'bg-[#03090C] border-slate-800 hover:border-[#00D084]'
                      : 'bg-[#F5F7FA] dark:bg-[#080F20] border-slate-200 dark:border-slate-700 hover:border-[#2563EB]'
                  }`}
                >
                  <div>
                    <div className="font-bold">{m.label}</div>
                    <div className={`text-[11px] ${mutedText}`}>{m.meta}</div>
                  </div>
                  <ArrowRight className="w-3.5 h-3.5 text-slate-400" />
                </Link>
              ))}
            </div>
          </div>
        </div>

        {/* RIGHT SIDEBAR: Doctor Availability, Daily Tasks, Resources & Critical Alerts */}
        <aside className="xl:col-span-3 space-y-4">
          <div className={`rounded-2xl border p-4 space-y-3 ${cardCls}`}>
            <h3 className="text-xs font-extrabold uppercase tracking-wider text-[#2563EB] flex items-center gap-1.5">
              <Building2 className="w-3.5 h-3.5" />
              <span>Hospital Resource Status</span>
            </h3>
            <div className="space-y-2 text-xs">
              {[
                { k: 'Free General/Ward Beds', v: overview?.availableBeds ?? 0 },
                { k: 'ICU Critical Care Free', v: overview?.icuBedsFree ?? 0 },
                { k: 'Visitors Checked In', v: overview?.checkedInVisitors ?? 0 },
                { k: 'Low Consumables', v: overview?.lowStockConsumables ?? 0 },
              ].map((row) => (
                <div key={row.k} className="flex items-center justify-between py-1.5 border-b border-slate-100 dark:border-slate-800 last:border-none">
                  <span className={mutedText}>{row.k}</span>
                  <strong className="font-bold">{row.v}</strong>
                </div>
              ))}
            </div>
          </div>

          <div className={`rounded-2xl border p-4 space-y-3 ${cardCls}`}>
            <h3 className="text-xs font-extrabold uppercase tracking-wider text-[#0D9488] flex items-center gap-1.5">
              <Clock className="w-3.5 h-3.5" />
              <span>Daily Operational Tasks</span>
            </h3>
            <ul className="space-y-2 text-xs">
              <li className="flex items-start gap-2">
                <CheckCircle2 className="w-3.5 h-3.5 text-[#16A34A] mt-0.5 shrink-0" />
                <span>Verify housekeeping cleaning sign-offs before bed release</span>
              </li>
              <li className="flex items-start gap-2">
                <CheckCircle2 className="w-3.5 h-3.5 text-[#2563EB] mt-0.5 shrink-0" />
                <span>Review OT pre-operative equipment checklists</span>
              </li>
              <li className="flex items-start gap-2">
                <AlertCircle className="w-3.5 h-3.5 text-[#D97706] mt-0.5 shrink-0" />
                <span>Monitor {overview?.openComplaints ?? 0} open hospital grievance tickets</span>
              </li>
            </ul>
            <Link to="/emergency/control-room" className="block text-center py-2 rounded-xl bg-[#DC2626] text-white text-xs font-bold">
              Emergency Control Room →
            </Link>
          </div>

          <div className={`rounded-2xl border p-4 space-y-2.5 ${cardCls}`}>
            <h3 className="text-xs font-extrabold uppercase tracking-wider text-[#2563EB]">Live Hospital OPD Appointments</h3>
            {appointments.length === 0 ? (
              <p className={`text-[11px] ${mutedText}`}>No appointments loaded yet.</p>
            ) : (
              <div className="space-y-2 text-[11px]">
                {appointments.slice(0, 5).map((a: any) => (
                  <div key={a.id} className="p-2 rounded-xl bg-slate-50/70 dark:bg-slate-900/60 border border-slate-200 dark:border-slate-800 space-y-0.5">
                    <div className="flex items-center justify-between gap-1 font-bold">
                      <span className="truncate">{a.patient?.user?.fullName || 'Patient'}</span>
                      <span className="px-1.5 py-0.5 rounded bg-teal-50 text-teal-800 text-[10px] shrink-0">{a.status}</span>
                    </div>
                    <div className={mutedText}>
                      {a.category?.name || a.doctor?.specialty || 'OPD'} &bull; {a.date} {a.timeSlot}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </aside>
      </div>
    </div>
  );
};
