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
  ArrowRight
} from 'lucide-react';
import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer
} from 'recharts';

export const HospitalAdminDashboard: React.FC = () => {
  const [hospital, setHospital] = useState<any>(null);
  const [overview, setOverview] = useState<any>(null);
  const [queueStats, setQueueStats] = useState<any>(null);

  useEffect(() => {
    api.get('/hospital/overview').then(res => {
      if (res.success) {
        setHospital(res.hospital);
        setOverview(res.overview);
      }
    });
    api.get('/queues/analytics').then(res => {
      if (res.success) setQueueStats(res.analytics);
    });
  }, []);

  const queueChartData = queueStats?.byType
    ? Object.entries(queueStats.byType).map(([name, counts]: [string, any]) => ({
        queue: name.replace('_TRIAGE', ''),
        waiting: counts.waiting,
        completed: counts.completed
      }))
    : [
        { queue: 'OPD', waiting: 0, completed: 0 },
        { queue: 'LAB', waiting: 0, completed: 0 },
        { queue: 'PHARMACY', waiting: 0, completed: 0 }
      ];

  return (
    <div className="space-y-8 pb-12">
      {/* Header */}
      <div className="bg-gradient-to-r from-indigo-900 via-slate-900 to-teal-950 text-white rounded-3xl p-6 sm:p-8 shadow-elevated flex flex-col sm:flex-row items-start sm:items-center justify-between gap-6">
        <div className="space-y-2">
          <div className="flex items-center gap-2">
            <span className="px-2.5 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wider bg-indigo-500/20 text-indigo-300 border border-indigo-500/30">
              Hospital Operations Center
            </span>
            <span className="text-xs text-indigo-200">
              {hospital?.type || 'Super Speciality'} &bull; {overview?.branchesCount || 1} Branches
            </span>
          </div>
          <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight">
            {hospital?.name || 'AIIMS Hyderabad Super Speciality Hospital'}
          </h1>
          <p className="text-xs text-slate-300">
            {hospital ? `${hospital.address}, ${hospital.city}` : 'Hyderabad'} &bull; Tracked Beds: {overview?.totalBeds ?? '--'}
          </p>
        </div>

        <div className="flex flex-wrap gap-3 items-center">
          <div className="bg-white/10 backdrop-blur-md px-4 py-2.5 rounded-2xl border border-white/20 text-center">
            <span className="text-[10px] uppercase font-bold text-slate-300 block">Live ICU Beds Free</span>
            <span className="text-xl font-extrabold text-emerald-400">{overview?.icuBedsFree ?? '--'} Available</span>
          </div>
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

      {/* Live Charts & Quick Operations */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
        <div className="lg:col-span-8 bg-white p-6 rounded-3xl border border-slate-200 shadow-card space-y-4">
          <div className="flex items-center justify-between">
            <div>
              <h3 className="text-base font-bold text-slate-900 flex items-center gap-2">
                <TrendingUp className="w-4 h-4 text-teal-600" />
                Live Queue Depth Across Hospital Counters
              </h3>
              <p className="text-xs text-slate-500">Real-time tokens waiting vs completed per vertical</p>
            </div>
          </div>

          <div className="h-64 w-full pt-4">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={queueChartData}>
                <CartesianGrid strokeDasharray="3 3" stroke="#f1f5f9" />
                <XAxis dataKey="queue" stroke="#94a3b8" fontSize={11} />
                <YAxis stroke="#94a3b8" fontSize={11} />
                <Tooltip />
                <Bar dataKey="waiting" fill="#f59e0b" radius={[6, 6, 0, 0]} name="Waiting" />
                <Bar dataKey="completed" fill="#0d9488" radius={[6, 6, 0, 0]} name="Completed" />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="lg:col-span-4 bg-white p-6 rounded-3xl border border-slate-200 shadow-card space-y-3">
          <h3 className="text-base font-bold text-slate-900 flex items-center gap-2">
            <Building2 className="w-4 h-4 text-teal-600" />
            Hospital OS Workspaces
          </h3>
          <div className="space-y-2.5 pt-2">
            {[
              { label: 'Operation Theatre & Surgeries', path: '/hospital/ot', meta: `${overview?.scheduledSurgeries ?? 0} active`, icon: <Stethoscope className="w-4 h-4 text-indigo-600" /> },
              { label: 'Smart Queue & Waiting Display', path: '/hospital/queues', meta: `${overview?.waitingQueueCount ?? 0} in queue`, icon: <Ticket className="w-4 h-4 text-teal-600" /> },
              { label: 'Bed Command Center', path: '/hospital/beds', meta: `${overview?.availableBeds ?? 0} beds free`, icon: <Bed className="w-4 h-4 text-sky-600" /> },
              { label: 'Departments, Branches & Pricing', path: '/hospital/departments', meta: `${overview?.departmentsCount ?? 0} depts`, icon: <Building2 className="w-4 h-4 text-emerald-600" /> },
              { label: 'Complaints, Visitors & Consumables', path: '/hospital/complaints', meta: `${overview?.checkedInVisitors ?? 0} visitors inside`, icon: <Users className="w-4 h-4 text-amber-600" /> }
            ].map(item => (
              <Link
                key={item.path}
                to={item.path}
                className="flex items-center justify-between p-3 rounded-2xl bg-slate-50 hover:bg-teal-50 border border-slate-200/70 transition-colors"
              >
                <div className="flex items-center gap-2.5">
                  {item.icon}
                  <div>
                    <div className="text-xs font-bold text-slate-900">{item.label}</div>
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
