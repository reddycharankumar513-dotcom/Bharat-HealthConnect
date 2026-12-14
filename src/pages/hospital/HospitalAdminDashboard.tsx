import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { api } from '../../services/api';
import { StatCard } from '../../components/common/StatCard';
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
  FlaskConical,
  Pill,
  ShieldCheck,
} from 'lucide-react';
import {
  BarChart,
  Bar,
  LineChart,
  Line,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
} from 'recharts';

export const HospitalAdminDashboard: React.FC = () => {
  const [hospital, setHospital] = useState<any>(null);
  const [overview, setOverview] = useState<any>(null);
  const [queueStats, setQueueStats] = useState<any>(null);
  const [fullscreenOps, setFullscreenOps] = useState(false);
  const [deptFilter, setDeptFilter] = useState('ALL');

  useEffect(() => {
    api.get('/hospital/overview').then((res) => {
      if (res.success) {
        setHospital(res.hospital);
        setOverview(res.overview);
      }
    });
    api.get('/queues/analytics').then((res) => {
      if (res.success) setQueueStats(res.analytics);
    });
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

  const filteredQueueChart =
    deptFilter === 'ALL' ? queueChartData : queueChartData.filter((q) => q.queue.includes(deptFilter));

  const departmentBars = [
    { dept: 'General Ward & IPD', occupancy: overview?.occupancyRate ?? 0 },
    { dept: 'ICU Critical Care', occupancy: overview?.icuOccupancyRate ?? overview?.occupancyRate ?? 0 },
    { dept: 'Operation Theatres', occupancy: overview?.scheduledSurgeries ? Math.min(100, overview.scheduledSurgeries * 20) : 0 },
    { dept: 'Emergency Triage', occupancy: overview?.waitingQueueCount ? Math.min(100, overview.waitingQueueCount * 12) : 0 },
  ];

  return (
    <div
      className={
        fullscreenOps
          ? 'fixed inset-0 z-50 bg-[#F8FAFC] dark:bg-[#020617] overflow-y-auto p-6 lg:p-10 space-y-6'
          : 'space-y-8 pb-12'
      }
    >
      {/* Header */}
      <div className="hospital-hero rounded-3xl p-6 sm:p-8 shadow-elevated flex flex-col lg:flex-row items-start lg:items-center justify-between gap-5 min-w-0">
        <div className="space-y-2 min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <span className="px-2.5 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wider bg-cyan-400/20 text-[#22D3EE] border border-cyan-400/30">
              Hospital Operations Command Center
            </span>
            <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-amber-400/20 text-amber-200 border border-amber-300/30">
              Seeded Telemetry Dataset
            </span>
            <span className="text-xs text-slate-200">
              {hospital?.type || 'Super Speciality'} &bull; {overview?.branchesCount || 1} Branches
            </span>
          </div>
          <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight truncate">
            {hospital?.name || 'AIIMS Hyderabad Super Speciality Hospital'}
          </h1>
          <p className="text-xs text-slate-300">
            {hospital ? `${hospital.address}, ${hospital.city}` : 'Hyderabad'} &bull; Tracked Beds: {overview?.totalBeds ?? '--'}
          </p>
        </div>

        <div className="flex flex-wrap gap-2.5 items-center">
          <div className="bg-white/10 backdrop-blur-md px-4 py-2 rounded-2xl border border-white/20 text-center">
            <span className="text-[10px] uppercase font-bold text-slate-300 block">Live ICU Beds Free</span>
            <span className="text-lg font-extrabold text-emerald-400">{overview?.icuBedsFree ?? '--'} Available</span>
          </div>
          <button
            type="button"
            onClick={() => setFullscreenOps((prev) => !prev)}
            className="px-3.5 py-2.5 bg-white/10 hover:bg-white/20 text-white font-bold text-xs rounded-xl border border-white/20 flex items-center gap-1.5"
          >
            {fullscreenOps ? <Minimize2 className="w-4 h-4" /> : <Maximize2 className="w-4 h-4" />}
            <span>{fullscreenOps ? 'Exit Operations View' : 'Full-Screen Ops View'}</span>
          </button>
          <Link
            to="/hospital/queues"
            className="px-4 py-2.5 bg-teal-500 hover:bg-teal-400 text-slate-950 font-bold text-xs rounded-xl shadow-md flex items-center gap-1.5"
          >
            <Ticket className="w-4 h-4" />
            <span>Smart Queue Control</span>
          </Link>
        </div>
      </div>

      {/* Metric Cards Grid */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <StatCard
          title="Tracked Bed Occupancy"
          value={`${overview?.occupancyRate ?? 0}%`}
          subtitle={`${overview?.availableBeds ?? 0} of ${overview?.totalBeds ?? 0} beds free`}
          icon={<Bed className="w-5 h-5" />}
          trend={{ value: `${overview?.activeAdmissions ?? 0} Active IPD`, isPositive: true }}
        />
        <StatCard
          title="Live Smart Queues"
          value={overview?.waitingQueueCount ?? 0}
          subtitle={`Avg wait ${queueStats?.avgEstimatedWaitMins ?? 0} mins`}
          icon={<Ticket className="w-5 h-5 text-indigo-600" />}
          iconBgColor="bg-indigo-50"
        />
        <StatCard
          title="Scheduled Surgeries"
          value={overview?.scheduledSurgeries ?? 0}
          subtitle="Operation Theatre Wing"
          icon={<Activity className="w-5 h-5 text-teal-600" />}
          badge="OT Live"
        />
        <StatCard
          title="Open Grievances"
          value={overview?.openComplaints ?? 0}
          subtitle={`${overview?.lowStockConsumables ?? 0} consumable alerts`}
          icon={<AlertCircle className="w-5 h-5 text-amber-600" />}
          iconBgColor="bg-amber-50"
        />
      </div>

      {/* Charts + Department Occupancy + Workspaces */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-8 space-y-6">
          <div className="bg-white dark:bg-[#071B33] p-6 rounded-3xl border border-slate-200 dark:border-slate-800 shadow-card space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h3 className="text-base font-bold text-[#071B33] dark:text-white flex items-center gap-2">
                  <TrendingUp className="w-4 h-4 text-[#0D9488]" />
                  Queue Depth &amp; Throughput Across Hospital Counters
                </h3>
                <p className="text-xs text-slate-500">Live Firestore queue analytics per clinical &amp; diagnostic vertical</p>
              </div>
              <select
                value={deptFilter}
                onChange={(e) => setDeptFilter(e.target.value)}
                aria-label="Filter queue department"
                className="px-3 py-1.5 rounded-xl bg-slate-50 dark:bg-[#020617] border border-slate-200 dark:border-slate-700 text-xs font-semibold"
              >
                <option value="ALL">All Departments</option>
                <option value="OPD">OPD</option>
                <option value="LAB">Diagnostics Lab</option>
                <option value="PHARMACY">Pharmacy</option>
              </select>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-2">
              <div className="h-56 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={filteredQueueChart}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                    <XAxis dataKey="queue" stroke="#64748b" fontSize={11} />
                    <YAxis stroke="#64748b" fontSize={11} />
                    <Tooltip />
                    <Bar dataKey="waiting" fill="#D97706" radius={[6, 6, 0, 0]} name="Waiting" />
                    <Bar dataKey="completed" fill="#0D9488" radius={[6, 6, 0, 0]} name="Completed" />
                  </BarChart>
                </ResponsiveContainer>
              </div>
              <div className="h-56 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <LineChart data={filteredQueueChart}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                    <XAxis dataKey="queue" stroke="#64748b" fontSize={11} />
                    <YAxis stroke="#64748b" fontSize={11} />
                    <Tooltip />
                    <Line type="monotone" dataKey="completed" stroke="#2563EB" strokeWidth={2.5} name="Completed" />
                    <Line type="monotone" dataKey="waiting" stroke="#DC2626" strokeWidth={2} name="Waiting" />
                  </LineChart>
                </ResponsiveContainer>
              </div>
            </div>
          </div>

          {/* Department Occupancy Bars */}
          <div className="bg-white dark:bg-[#071B33] p-6 rounded-3xl border border-slate-200 dark:border-slate-800 shadow-card space-y-4">
            <h3 className="text-sm font-bold text-[#071B33] dark:text-white flex items-center gap-2">
              <ShieldCheck className="w-4 h-4 text-[#0D9488]" />
              <span>Department Utilization Snapshot</span>
            </h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
              {departmentBars.map((bar) => (
                <div key={bar.dept} className="space-y-1.5">
                  <div className="flex items-center justify-between font-semibold">
                    <span className="text-[#071B33] dark:text-slate-200">{bar.dept}</span>
                    <span className="text-[#0D9488] dark:text-[#22D3EE]">{bar.occupancy}%</span>
                  </div>
                  <div className="h-2 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                    <div
                      className="h-full bg-gradient-to-r from-[#0D9488] to-[#2563EB] rounded-full transition-all"
                      style={{ width: `${bar.occupancy}%` }}
                    />
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>

        <div className="lg:col-span-4 bg-white dark:bg-[#071B33] p-6 rounded-3xl border border-slate-200 dark:border-slate-800 shadow-card space-y-3">
          <h3 className="text-base font-bold text-[#071B33] dark:text-white flex items-center gap-2">
            <Building2 className="w-4 h-4 text-[#0D9488]" />
            Hospital OS Workspaces
          </h3>
          <div className="space-y-2.5 pt-1">
            {[
              { label: 'Operation Theatre & Surgeries', path: '/hospital/ot', meta: `${overview?.scheduledSurgeries ?? 0} active`, icon: <Stethoscope className="w-4 h-4 text-indigo-600" /> },
              { label: 'Smart Queue & Waiting Display', path: '/hospital/queues', meta: `${overview?.waitingQueueCount ?? 0} in queue`, icon: <Ticket className="w-4 h-4 text-teal-600" /> },
              { label: 'Bed & 3D ICU Command Center', path: '/hospital/beds', meta: `${overview?.availableBeds ?? 0} beds free`, icon: <Bed className="w-4 h-4 text-sky-600" /> },
              { label: 'Diagnostic Lab Operations', path: '/laboratory', meta: 'Sample & report pipeline', icon: <FlaskConical className="w-4 h-4 text-amber-600" /> },
              { label: 'Hospital Pharmacy Inventory', path: '/pharmacy/inventory', meta: 'Batches & QR counter', icon: <Pill className="w-4 h-4 text-emerald-600" /> },
              { label: 'Departments, Branches & Pricing', path: '/hospital/departments', meta: `${overview?.departmentsCount ?? 0} depts`, icon: <Building2 className="w-4 h-4 text-emerald-600" /> },
              { label: 'Complaints, Visitors & Consumables', path: '/hospital/complaints', meta: `${overview?.checkedInVisitors ?? 0} visitors inside`, icon: <Users className="w-4 h-4 text-amber-600" /> },
            ].map((item) => (
              <Link
                key={item.path}
                to={item.path}
                className="flex items-center justify-between p-3 rounded-2xl bg-slate-50 dark:bg-[#020617] hover:bg-teal-50/70 dark:hover:bg-teal-950/30 border border-slate-200/70 dark:border-slate-800 transition-colors"
              >
                <div className="flex items-center gap-2.5">
                  {item.icon}
                  <div>
                    <div className="text-xs font-bold text-[#071B33] dark:text-white">{item.label}</div>
                    <div className="text-[10px] text-slate-500">{item.meta}</div>
                  </div>
                </div>
                <ArrowRight className="w-4 h-4 text-slate-400" />
              </Link>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
};
