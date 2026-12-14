import React from 'react';
import { NavLink } from 'react-router-dom';
import { useApp } from '../../context/AppContext';
import { ROLE_LABELS } from '../../types';
import { 
  LayoutDashboard, 
  Calendar, 
  FileText, 
  CreditCard, 
  User, 
  Building2, 
  Stethoscope, 
  Clock, 
  Pill, 
  ShoppingCart, 
  FlaskConical, 
  ClipboardCheck, 
  ShieldCheck, 
  FileCheck2, 
  AlertCircle, 
  Bell,
  HeartPulse,
  Truck,
  Users,
  History,
  Package,
  BedDouble,
  Sparkles,
  Siren,
  Droplets,
  ClipboardList,
  KeyRound
} from 'lucide-react';

interface NavItem {
  label: string;
  path: string;
  icon: React.ReactNode;
  count?: number;
}

interface SidebarProps {
  className?: string;
}

export const Sidebar: React.FC<SidebarProps> = ({ className = '' }) => {
  const { currentRole, notifications, appointments, purchaseOrders, diagnosticBookings, verificationRequests } = useApp();

  const unreadNotifs = notifications.filter(n => !n.read).length;
  const scheduledApts = appointments.filter(a => a.status === 'Scheduled').length;
  const pendingPOs = purchaseOrders.filter(p => p.status === 'Pending Approval').length;
  const activeSamples = diagnosticBookings.filter(b => ['Sample Collected', 'In Transit', 'Processing'].includes(b.status)).length;
  const pendingVerifs = verificationRequests.filter(v => v.status === 'Pending').length;

  const roleNavItems: Record<string, NavItem[]> = {
    patient: [
      { label: 'Patient Dashboard', path: '/patient', icon: <LayoutDashboard className="w-4 h-4" /> },
      { label: 'AI Multi-Agent Copilot', path: '/assistant', icon: <Sparkles className="w-4 h-4" /> },
      { label: 'My Appointments', path: '/patient/appointments', icon: <Calendar className="w-4 h-4" />, count: scheduledApts },
      { label: 'Live Queue Tokens', path: '/patient/queues', icon: <Clock className="w-4 h-4" /> },
      { label: 'Inpatient Stay & Beds', path: '/patient/admissions', icon: <BedDouble className="w-4 h-4" /> },
      { label: 'Diagnostic Reports', path: '/patient/reports', icon: <FlaskConical className="w-4 h-4" /> },
      { label: 'Medicine Marketplace', path: '/patient/marketplace', icon: <Pill className="w-4 h-4" /> },
      { label: 'My Medicine Orders', path: '/patient/orders', icon: <Package className="w-4 h-4" /> },
      { label: 'Find Hospitals', path: '/hospitals', icon: <Building2 className="w-4 h-4" /> },
      { label: 'Find Doctors', path: '/doctors', icon: <Stethoscope className="w-4 h-4" /> },
      { label: 'Medical Records', path: '/patient/records', icon: <FileText className="w-4 h-4" /> },
      { label: 'AI Report Analyzer', path: '/patient/report-analyzer', icon: <Sparkles className="w-4 h-4" /> },
      { label: 'Medical Imaging Queue', path: '/patient/imaging', icon: <ClipboardCheck className="w-4 h-4" /> },
      { label: 'Telemedicine Consults', path: '/patient/telemedicine', icon: <Stethoscope className="w-4 h-4" /> },
      { label: 'Home Healthcare', path: '/patient/home-care', icon: <HeartPulse className="w-4 h-4" /> },
      { label: 'Equipment Rentals', path: '/patient/rentals', icon: <Package className="w-4 h-4" /> },
      { label: 'Vaccination Centers', path: '/patient/vaccinations', icon: <ShieldCheck className="w-4 h-4" /> },
      { label: 'Family Health & Care', path: '/patient/family', icon: <Users className="w-4 h-4" /> },
      { label: 'Payments & PM-JAY', path: '/patient/payments', icon: <CreditCard className="w-4 h-4" /> },
      { label: 'Patient Profile & ABHA', path: '/patient/profile', icon: <User className="w-4 h-4" /> },
    ],
    doctor: [
      { label: 'Doctor Dashboard', path: '/doctor', icon: <LayoutDashboard className="w-4 h-4" /> },
      { label: 'AI Clinical Copilot', path: '/assistant', icon: <Sparkles className="w-4 h-4" /> },
      { label: 'Appointment Calendar', path: '/doctor/appointments', icon: <Calendar className="w-4 h-4" />, count: scheduledApts },
      { label: 'Inpatients & Ward Rounds', path: '/doctor/inpatients', icon: <BedDouble className="w-4 h-4" /> },
      { label: 'Telemedicine Console', path: '/doctor/telemedicine', icon: <Stethoscope className="w-4 h-4" /> },
      { label: 'Slot Availability', path: '/doctor/availability', icon: <Clock className="w-4 h-4" /> },
    ],
    hospital: [
      { label: 'Hospital Operations', path: '/hospital', icon: <LayoutDashboard className="w-4 h-4" /> },
      { label: 'Emergency Control Room', path: '/emergency/control-room', icon: <Siren className="w-4 h-4" /> },
      { label: 'AI Ops Copilot', path: '/assistant', icon: <Sparkles className="w-4 h-4" /> },
      { label: 'AI Operations Insights', path: '/hospital/ai-insights', icon: <Sparkles className="w-4 h-4" /> },
      { label: 'Smart Queues & Display', path: '/hospital/queues', icon: <Clock className="w-4 h-4" /> },
      { label: 'Operation Theatres (OT)', path: '/hospital/ot', icon: <HeartPulse className="w-4 h-4" /> },
      { label: 'Bed Command Center', path: '/hospital/beds', icon: <BedDouble className="w-4 h-4" /> },
      { label: 'Financial Management', path: '/hospital/finance', icon: <CreditCard className="w-4 h-4" /> },
      { label: 'Wards & Rooms Layout', path: '/hospital/wards', icon: <Building2 className="w-4 h-4" /> },
      { label: 'Inpatient Desk & Triage', path: '/hospital/admissions', icon: <Users className="w-4 h-4" /> },
      { label: 'Housekeeping Desk', path: '/hospital/cleaning', icon: <Sparkles className="w-4 h-4" /> },
      { label: 'ICU Telemetry Hub', path: '/hospital/icu', icon: <HeartPulse className="w-4 h-4" /> },
      { label: 'Doctors & Staff Roster', path: '/hospital/staff', icon: <Stethoscope className="w-4 h-4" /> },
      { label: 'HR, Shifts & Payroll Prep', path: '/hr', icon: <Users className="w-4 h-4" /> },
      { label: 'Maintenance & Bio-Waste', path: '/maintenance', icon: <ClipboardCheck className="w-4 h-4" /> },
      { label: 'Predictive Analytics', path: '/analytics', icon: <Sparkles className="w-4 h-4" /> },
      { label: 'Medical Computer Vision', path: '/vision', icon: <FlaskConical className="w-4 h-4" /> },
      { label: 'Patient Complaints', path: '/hospital/complaints', icon: <AlertCircle className="w-4 h-4" /> },
      { label: 'Support & SLA Desk', path: '/support', icon: <ShieldCheck className="w-4 h-4" /> },
    ],
    staff: [
      { label: 'Staff & Triage Hub', path: '/staff/dashboard', icon: <Users className="w-4 h-4" /> },
      { label: 'Smart Queue Counter', path: '/staff/queues', icon: <Clock className="w-4 h-4" /> },
      { label: 'Bed Grid & Availability', path: '/staff/beds', icon: <BedDouble className="w-4 h-4" /> },
      { label: 'Billing & Cashier Desk', path: '/staff/finance', icon: <CreditCard className="w-4 h-4" /> },
      { label: 'Inpatient Admissions', path: '/staff/admissions', icon: <Users className="w-4 h-4" /> },
      { label: 'Housekeeping Desk', path: '/staff/cleaning', icon: <Sparkles className="w-4 h-4" /> },
      { label: 'Hospital Departments', path: '/hospital/departments', icon: <Building2 className="w-4 h-4" /> },
      { label: 'Patient Complaints', path: '/hospital/complaints', icon: <AlertCircle className="w-4 h-4" /> },
    ],
    pharmacy: [
      { label: 'Pharmacy Dashboard', path: '/pharmacy', icon: <LayoutDashboard className="w-4 h-4" /> },
      { label: 'AI Pharmacy Copilot', path: '/assistant', icon: <Sparkles className="w-4 h-4" /> },
      { label: 'Inventory & QR Sales', path: '/pharmacy/inventory', icon: <Pill className="w-4 h-4" /> },
      { label: 'Stock Movement Ledger', path: '/pharmacy/transactions', icon: <History className="w-4 h-4" /> },
      { label: 'Purchase Orders', path: '/pharmacy/orders', icon: <ShoppingCart className="w-4 h-4" />, count: pendingPOs },
    ],
    laboratory: [
      { label: 'Laboratory Dashboard', path: '/laboratory', icon: <LayoutDashboard className="w-4 h-4" /> },
      { label: 'Lab Technician Bench', path: '/laboratory/technician', icon: <ClipboardCheck className="w-4 h-4" /> },
      { label: 'AI Lab Copilot', path: '/assistant', icon: <Sparkles className="w-4 h-4" /> },
      { label: 'Diagnostic Test Catalog', path: '/laboratory/catalog', icon: <FlaskConical className="w-4 h-4" /> },
      { label: 'Sample Tracking & Upload', path: '/laboratory/samples', icon: <ClipboardCheck className="w-4 h-4" />, count: activeSamples },
    ],
    lab_staff: [
      { label: 'Lab Technician Bench', path: '/laboratory/technician', icon: <LayoutDashboard className="w-4 h-4" /> },
      { label: 'Sample Tracking & Upload', path: '/laboratory/samples', icon: <ClipboardCheck className="w-4 h-4" />, count: activeSamples },
      { label: 'Diagnostic Test Catalog', path: '/laboratory/catalog', icon: <FlaskConical className="w-4 h-4" /> },
    ],
    supplier: [
      { label: 'Supplier Hub', path: '/supplier', icon: <Truck className="w-4 h-4" /> },
      { label: 'Wholesale Orders', path: '/supplier', icon: <Package className="w-4 h-4" /> },
    ],
    receptionist: [
      { label: 'Receptionist Desk', path: '/receptionist', icon: <ClipboardList className="w-4 h-4" /> },
      { label: 'Emergency Control Room', path: '/emergency/control-room', icon: <Siren className="w-4 h-4" /> },
      { label: 'Smart Queue Board', path: '/hospital/queues', icon: <Clock className="w-4 h-4" /> },
      { label: 'Admissions & Intake', path: '/staff/admissions', icon: <Users className="w-4 h-4" /> },
      { label: 'Live Bed Grid', path: '/staff/beds', icon: <BedDouble className="w-4 h-4" /> },
      { label: 'Counter Cashier Desk', path: '/staff/finance', icon: <CreditCard className="w-4 h-4" /> },
    ],
    nurse: [
      { label: 'Nursing Station Hub', path: '/nurse', icon: <HeartPulse className="w-4 h-4" /> },
      { label: 'Operation Theatres', path: '/hospital/ot', icon: <Stethoscope className="w-4 h-4" /> },
      { label: 'ICU Telemetry Hub', path: '/hospital/icu', icon: <HeartPulse className="w-4 h-4" /> },
      { label: 'Inpatient Admissions', path: '/hospital/admissions', icon: <Users className="w-4 h-4" /> },
      { label: 'Bed Readiness Grid', path: '/hospital/beds', icon: <BedDouble className="w-4 h-4" /> },
    ],
    pharmacy_admin: [
      { label: 'Pharmacy Admin Console', path: '/pharmacy/admin', icon: <LayoutDashboard className="w-4 h-4" /> },
      { label: 'Inventory & QR Sales', path: '/pharmacy/inventory', icon: <Pill className="w-4 h-4" /> },
      { label: 'Stock Movement Ledger', path: '/pharmacy/transactions', icon: <History className="w-4 h-4" /> },
      { label: 'Purchase Orders', path: '/pharmacy/orders', icon: <ShoppingCart className="w-4 h-4" />, count: pendingPOs },
    ],
    ambulance: [
      { label: 'Ambulance Dispatch Hub', path: '/ambulance', icon: <Siren className="w-4 h-4" /> },
      { label: 'Emergency Control Room', path: '/emergency/control-room', icon: <AlertCircle className="w-4 h-4" /> },
      { label: 'Emergency Network', path: '/emergency', icon: <HeartPulse className="w-4 h-4" /> },
    ],
    blood_bank: [
      { label: 'Blood Bank Console', path: '/blood-bank', icon: <Droplets className="w-4 h-4" /> },
    ],
    insurance: [
      { label: 'Insurance & Claims Hub', path: '/insurance', icon: <ShieldCheck className="w-4 h-4" /> },
    ],
    admin: [
      { label: 'Central Administration', path: '/admin', icon: <LayoutDashboard className="w-4 h-4" /> },
      { label: 'Emergency Control Room', path: '/emergency/control-room', icon: <Siren className="w-4 h-4" /> },
      { label: 'AI Governance & Eval', path: '/assistant', icon: <Sparkles className="w-4 h-4" /> },
      { label: 'Financial Management', path: '/admin/finance', icon: <CreditCard className="w-4 h-4" /> },
      { label: 'Hospital Beds Network', path: '/hospital/beds', icon: <BedDouble className="w-4 h-4" /> },
      { label: 'Provider Verifications', path: '/admin/verifications', icon: <FileCheck2 className="w-4 h-4" />, count: pendingVerifs },
      { label: 'Audit & Security Logs', path: '/admin/audit', icon: <ShieldCheck className="w-4 h-4" /> },
      { label: 'API & Integrations', path: '/admin/integrations', icon: <KeyRound className="w-4 h-4" /> },
      { label: 'AI Intelligence (9 Modules)', path: '/admin/ai-insights', icon: <Sparkles className="w-4 h-4" /> },
      { label: 'Predictive Analytics', path: '/analytics', icon: <HeartPulse className="w-4 h-4" /> },
      { label: 'Medical Computer Vision', path: '/vision', icon: <FlaskConical className="w-4 h-4" /> },
      { label: 'HR & Staff Operations', path: '/hr', icon: <Users className="w-4 h-4" /> },
      { label: 'Maintenance & Bio-Waste', path: '/maintenance', icon: <ClipboardCheck className="w-4 h-4" /> },
      { label: 'Support & Grievances', path: '/support', icon: <AlertCircle className="w-4 h-4" /> },
      { label: 'All 28 Dashboards Matrix', path: '/roles', icon: <Building2 className="w-4 h-4" /> },
      { label: 'Dispute Redressal', path: '/admin/disputes', icon: <AlertCircle className="w-4 h-4" /> },
    ]
  };

  const currentNav = roleNavItems[currentRole] || roleNavItems.patient;

  return (
    <aside className={`w-64 bg-white dark:bg-[#0b2238] border-r border-slate-200/90 dark:border-slate-700/80 flex flex-col justify-between p-4 flex-shrink-0 ${className}`}>
      <div className="space-y-5 min-w-0">
        {/* Clinical Wing Role Card */}
        <div className="p-3.5 bg-gradient-to-br from-[#F4F8FC] to-teal-50/70 dark:from-[#071A2B] dark:to-[#0E2942] rounded-2xl border border-slate-200/80 dark:border-slate-700">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-[#0D9488] to-[#2563EB] text-white flex items-center justify-center font-extrabold text-sm shadow-xs shrink-0">
              {currentRole[0].toUpperCase()}
            </div>
            <div className="min-w-0 flex-1">
              <span className="text-[10px] uppercase font-bold text-[#0D9488] dark:text-[#22D3EE] tracking-wider block">
                Clinical Wing
              </span>
              <p className="text-sm font-bold text-[#071A2B] dark:text-white truncate">
                {ROLE_LABELS[currentRole] || currentRole}
              </p>
            </div>
          </div>
        </div>

        {/* Navigation Links */}
        <nav className="space-y-1 min-w-0">
          <div className="px-3 pb-1.5 text-[10px] font-extrabold uppercase tracking-wider text-slate-400">
            Department Directory
          </div>
          {currentNav.map(item => (
            <NavLink
              key={item.path}
              to={item.path}
              className={({ isActive }) =>
                `flex items-center justify-between gap-2 px-3 py-2.5 rounded-xl text-xs font-semibold transition-all min-w-0 ${
                  isActive
                    ? 'bg-teal-50 dark:bg-teal-900/40 text-[#0D9488] dark:text-[#22D3EE] font-bold border border-teal-200/70 dark:border-teal-700/60 shadow-2xs'
                    : 'text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800/60 hover:text-[#071A2B] dark:hover:text-white'
                }`
              }
            >
              <div className="flex items-center gap-2.5 min-w-0 flex-1">
                <span className="shrink-0 opacity-85">{item.icon}</span>
                <span className="truncate">{item.label}</span>
              </div>
              {item.count !== undefined && item.count > 0 && (
                <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-[#0D9488] text-white shrink-0">
                  {item.count}
                </span>
              )}
            </NavLink>
          ))}
        </nav>
      </div>

      {/* Footer Support Info */}
      <div className="pt-4 border-t border-slate-100 space-y-2">
        <NavLink
          to="/notifications"
          className={({ isActive }) =>
            `flex items-center justify-between px-3.5 py-2 rounded-xl text-xs font-semibold transition-colors ${
              isActive ? 'bg-slate-100 text-slate-900 font-bold' : 'text-slate-500 hover:bg-slate-50'
            }`
          }
        >
          <div className="flex items-center gap-2">
            <Bell className="w-4 h-4" />
            <span>Alerts & Notices</span>
          </div>
          {unreadNotifs > 0 && (
            <span className="w-5 h-5 rounded-full bg-rose-500 text-white text-[10px] font-bold flex items-center justify-center">
              {unreadNotifs}
            </span>
          )}
        </NavLink>

        <div className="p-3 bg-slate-50 rounded-2xl border border-slate-200/80 text-[11px] text-slate-500 space-y-1">
          <div className="flex items-center gap-1 font-bold text-slate-700">
            <HeartPulse className="w-3.5 h-3.5 text-teal-600" />
            <span>ABDM Connected</span>
          </div>
          <p className="text-[10px] text-slate-400">
            One Nation. One Connected Healthcare Ecosystem.
          </p>
        </div>
      </div>
    </aside>
  );
};
