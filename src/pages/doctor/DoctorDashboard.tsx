import React, { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { useApp } from '../../context/AppContext';
import { mockDoctors } from '../../data/mockDoctors';
import { Appointment } from '../../types';
import { StatusBadge } from '../../components/common/StatusBadge';
import { DoctorConsultationModal } from './DoctorConsultationModal';
import {
  Users,
  Calendar,
  Clock,
  Stethoscope,
  CheckCircle2,
  FileText,
  Activity,
  Play,
  ArrowRight,
  Search,
  Sparkles,
  ScanEye,
  FlaskConical,
  Pill,
  ShieldCheck,
} from 'lucide-react';

export const DoctorDashboard: React.FC = () => {
  const { appointments } = useApp();
  const doctor = mockDoctors[0];

  const [activeConsultation, setActiveConsultation] = useState<Appointment | null>(null);
  const [patientFilter, setPatientFilter] = useState('');
  const [statusFilter, setStatusFilter] = useState<'ALL' | 'PENDING' | 'COMPLETED'>('ALL');
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [aiReviewedNoteIds, setAiReviewedNoteIds] = useState<Record<string, boolean>>({});

  const doctorAppointments = useMemo(
    () => appointments.filter((a) => a.doctorId === doctor.id || a.doctorName.includes('Rajeshwar')),
    [appointments, doctor.id]
  );

  const filteredQueue = useMemo(() => {
    const q = patientFilter.trim().toLowerCase();
    return doctorAppointments.filter((a) => {
      const textOk =
        !q ||
        a.patientName.toLowerCase().includes(q) ||
        (a.symptoms || '').toLowerCase().includes(q);
      const statusOk =
        statusFilter === 'ALL'
          ? true
          : statusFilter === 'COMPLETED'
            ? a.status === 'Completed'
            : a.status !== 'Completed';
      return textOk && statusOk;
    });
  }, [doctorAppointments, patientFilter, statusFilter]);

  const activePatient =
    filteredQueue.find((a) => a.id === selectedId) ||
    doctorAppointments.find((a) => a.id === selectedId) ||
    filteredQueue[0] ||
    doctorAppointments[0] ||
    null;

  const scheduledCount = doctorAppointments.filter((a) => a.status === 'Scheduled').length;
  const inConsultationCount = doctorAppointments.filter(
    (a) => a.status === 'In Consultation' || a.status === 'Checked In'
  ).length;
  const completedCount = doctorAppointments.filter((a) => a.status === 'Completed').length;

  return (
    <div className="space-y-6 pb-12">
      {/* Header Banner */}
      <div className="hospital-hero rounded-3xl p-6 sm:p-7 shadow-elevated flex flex-col sm:flex-row items-start sm:items-center justify-between gap-5 min-w-0">
        <div className="flex items-center gap-4 min-w-0">
          <img
            src={doctor.avatar}
            alt={doctor.name}
            className="w-14 h-14 sm:w-16 sm:h-16 rounded-2xl object-cover border-2 border-cyan-300/40 shadow-md shrink-0"
          />
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <span className="px-2.5 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wider bg-cyan-400/20 text-[#22D3EE] border border-cyan-400/30">
                Three-Panel Clinical Workspace
              </span>
              <span className="text-xs text-slate-200">MCI-REG: 44102</span>
            </div>
            <h1 className="text-xl sm:text-2xl font-extrabold mt-1 truncate">{doctor.name}</h1>
            <p className="text-xs text-slate-200 truncate">
              Senior Consultant - {doctor.specialty} &bull; {doctor.hospitalName}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <Link
            to="/doctor/inpatients"
            className="px-3.5 py-2 bg-white/10 hover:bg-white/20 text-white font-semibold text-xs rounded-xl border border-white/15 transition-colors flex items-center gap-1.5"
          >
            <Activity className="w-3.5 h-3.5 text-[#22D3EE]" />
            <span>Ward Rounds</span>
          </Link>
          <Link
            to="/doctor/appointments"
            className="px-4 py-2 bg-[#0D9488] hover:bg-[#0F766E] text-white font-bold text-xs rounded-xl shadow-sm transition-colors flex items-center gap-1.5"
          >
            <Calendar className="w-4 h-4" />
            <span>Full OPD Queue ({doctorAppointments.length})</span>
          </Link>
        </div>
      </div>

      {/* Quick Metrics Row */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
        <div className="bg-white dark:bg-[#071B33] p-4 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-card">
          <span className="text-[11px] font-semibold text-slate-400 uppercase tracking-wider">Scheduled</span>
          <div className="text-2xl font-bold text-[#071B33] dark:text-white mt-1">{scheduledCount}</div>
          <span className="text-[11px] text-[#0D9488] font-medium">Pending consultations</span>
        </div>
        <div className="bg-white dark:bg-[#071B33] p-4 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-card">
          <span className="text-[11px] font-semibold text-slate-400 uppercase tracking-wider">Checked In</span>
          <div className="text-2xl font-bold text-[#2563EB] mt-1">{inConsultationCount}</div>
          <span className="text-[11px] text-[#2563EB] font-medium">Waiting at OPD desk</span>
        </div>
        <div className="bg-white dark:bg-[#071B33] p-4 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-card">
          <span className="text-[11px] font-semibold text-slate-400 uppercase tracking-wider">Completed</span>
          <div className="text-2xl font-bold text-[#16A34A] mt-1">{completedCount}</div>
          <span className="text-[11px] text-[#16A34A] font-medium">Prescriptions signed</span>
        </div>
        <div className="bg-white dark:bg-[#071B33] p-4 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-card">
          <span className="text-[11px] font-semibold text-slate-400 uppercase tracking-wider">Consultation Queue</span>
          <div className="text-2xl font-bold text-[#071B33] dark:text-white mt-1">{doctorAppointments.length}</div>
          <span className="text-[11px] text-slate-500 font-medium">Assigned today</span>
        </div>
      </div>

      {/* THREE-PANEL CLINICAL WORKSPACE */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        {/* LEFT PANEL: Patient Queue, Search & Status */}
        <section className="lg:col-span-4 bg-white dark:bg-[#071B33] rounded-2xl border border-slate-200 dark:border-slate-800 p-4 shadow-card space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-bold text-[#071B33] dark:text-white flex items-center gap-2">
              <Users className="w-4 h-4 text-[#0D9488]" />
              <span>OPD Patient Queue</span>
            </h2>
            <span className="text-[11px] font-semibold text-slate-500">{filteredQueue.length} shown</span>
          </div>

          <div className="relative">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={patientFilter}
              onChange={(e) => setPatientFilter(e.target.value)}
              placeholder="Filter patient or symptom..."
              className="w-full pl-8 pr-3 py-2 rounded-xl bg-slate-50 dark:bg-[#020617] border border-slate-200 dark:border-slate-700 text-xs focus:outline-none focus:ring-2 focus:ring-[#0D9488]"
            />
          </div>

          <div className="flex gap-1.5 text-[11px]">
            {(['ALL', 'PENDING', 'COMPLETED'] as const).map((f) => (
              <button
                key={f}
                type="button"
                onClick={() => setStatusFilter(f)}
                className={`px-2.5 py-1 rounded-lg font-bold transition-colors ${
                  statusFilter === f
                    ? 'bg-[#0D9488] text-white'
                    : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300'
                }`}
              >
                {f}
              </button>
            ))}
          </div>

          <div className="space-y-2 max-h-[420px] overflow-y-auto pr-1">
            {filteredQueue.length === 0 ? (
              <div className="p-6 text-center text-xs text-slate-400 border border-dashed border-slate-200 rounded-xl">
                No matching patients in queue.
              </div>
            ) : (
              filteredQueue.map((apt) => {
                const isSelected = activePatient?.id === apt.id;
                return (
                  <button
                    key={apt.id}
                    type="button"
                    onClick={() => setSelectedId(apt.id)}
                    className={`w-full text-left p-3 rounded-xl border transition-all space-y-1 ${
                      isSelected
                        ? 'bg-[#CCFBF1]/45 dark:bg-teal-950/50 border-[#0D9488] shadow-2xs'
                        : 'bg-slate-50 dark:bg-[#020617]/60 border-slate-200/80 dark:border-slate-800 hover:border-slate-300'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-bold text-xs text-[#071B33] dark:text-white truncate">{apt.patientName}</span>
                      <StatusBadge status={apt.status} />
                    </div>
                    <div className="flex items-center gap-2 text-[11px] text-slate-500">
                      <Clock className="w-3 h-3 text-[#0D9488]" />
                      <span>{apt.timeSlot}</span>
                      <span>&bull;</span>
                      <span>{apt.type}</span>
                    </div>
                    <p className="text-[11px] text-slate-600 dark:text-slate-300 truncate">
                      {apt.symptoms || 'Routine follow-up consultation'}
                    </p>
                  </button>
                );
              })
            )}
          </div>
        </section>

        {/* CENTER PANEL: Consultation Workspace, Notes & Prescription Action */}
        <section className="lg:col-span-5 bg-white dark:bg-[#071B33] rounded-2xl border border-slate-200 dark:border-slate-800 p-5 shadow-card space-y-4">
          <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-800 pb-3">
            <div>
              <span className="text-[10px] font-bold uppercase tracking-wider text-[#0D9488]">
                Active Clinical Chart
              </span>
              <h2 className="text-base font-bold text-[#071B33] dark:text-white">
                {activePatient ? activePatient.patientName : 'Select a patient from OPD Queue'}
              </h2>
            </div>
            {activePatient && <StatusBadge status={activePatient.status} />}
          </div>

          {activePatient ? (
            <div className="space-y-4 text-xs">
              <div className="grid grid-cols-2 gap-3">
                <div className="p-3 rounded-xl bg-slate-50 dark:bg-[#020617] border border-slate-200/80 dark:border-slate-800">
                  <span className="text-[10px] font-bold uppercase text-slate-400 block">Visit Slot</span>
                  <span className="font-bold text-[#071B33] dark:text-white mt-0.5 block">
                    {activePatient.date} &bull; {activePatient.timeSlot}
                  </span>
                </div>
                <div className="p-3 rounded-xl bg-slate-50 dark:bg-[#020617] border border-slate-200/80 dark:border-slate-800">
                  <span className="text-[10px] font-bold uppercase text-slate-400 block">Consultation Mode</span>
                  <span className="font-bold text-[#071B33] dark:text-white mt-0.5 block">{activePatient.type}</span>
                </div>
              </div>

              <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-[#020617] border border-slate-200/80 dark:border-slate-800 space-y-1">
                <div className="font-bold text-[#071B33] dark:text-white flex items-center gap-1.5">
                  <Stethoscope className="w-3.5 h-3.5 text-[#0D9488]" />
                  <span>Presenting Symptoms &amp; Intake Notes</span>
                </div>
                <p className="text-slate-600 dark:text-slate-300 leading-relaxed">
                  {activePatient.symptoms || 'Patient booked for scheduled clinical assessment and medication review.'}
                </p>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <Link
                  to="/laboratory"
                  className="p-3 rounded-xl border border-slate-200 dark:border-slate-700 hover:border-[#0D9488] flex items-center justify-between text-xs font-semibold text-[#071B33] dark:text-slate-200"
                >
                  <span className="inline-flex items-center gap-2">
                    <FlaskConical className="w-4 h-4 text-[#D97706]" />
                    Diagnostic Referrals
                  </span>
                  <ArrowRight className="w-3.5 h-3.5 text-slate-400" />
                </Link>
                <Link
                  to="/doctor/availability"
                  className="p-3 rounded-xl border border-slate-200 dark:border-slate-700 hover:border-[#0D9488] flex items-center justify-between text-xs font-semibold text-[#071B33] dark:text-slate-200"
                >
                  <span className="inline-flex items-center gap-2">
                    <Clock className="w-4 h-4 text-[#2563EB]" />
                    Follow-Up Slots
                  </span>
                  <ArrowRight className="w-3.5 h-3.5 text-slate-400" />
                </Link>
              </div>

              <div className="pt-2 border-t border-slate-100 dark:border-slate-800 flex flex-wrap items-center justify-between gap-3">
                {activePatient.status !== 'Completed' ? (
                  <button
                    type="button"
                    onClick={() => setActiveConsultation(activePatient)}
                    className="w-full sm:w-auto px-5 py-2.5 bg-[#0D9488] hover:bg-[#0F766E] text-white rounded-xl text-xs font-bold shadow-xs flex items-center justify-center gap-1.5 transition-colors"
                  >
                    <Play className="w-3.5 h-3.5 fill-white" />
                    <span>Open Prescription &amp; Clinical Notes Editor</span>
                  </button>
                ) : (
                  <span className="text-xs font-bold text-[#16A34A] bg-emerald-50 dark:bg-emerald-950/40 px-3.5 py-2 rounded-xl border border-emerald-200 dark:border-emerald-800 flex items-center gap-1.5">
                    <CheckCircle2 className="w-4 h-4" />
                    Consultation Signed &amp; Completed
                  </span>
                )}
                <Link to="/doctor/telemedicine" className="text-xs font-bold text-[#2563EB] hover:underline">
                  Telemedicine Room →
                </Link>
              </div>
            </div>
          ) : (
            <div className="p-8 text-center text-xs text-slate-400">
              No appointments assigned in this queue view.
            </div>
          )}
        </section>

        {/* RIGHT PANEL: AI Clinical Context & Clinician Review Guardrails */}
        <section className="lg:col-span-3 bg-white dark:bg-[#071B33] rounded-2xl border border-slate-200 dark:border-slate-800 p-4 shadow-card space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-bold text-[#071B33] dark:text-white flex items-center gap-1.5">
              <Sparkles className="w-4 h-4 text-[#22D3EE]" />
              <span>AI Clinical Context</span>
            </h2>
            <span className="px-2 py-0.5 rounded-full bg-amber-100 dark:bg-amber-950/60 text-amber-800 dark:text-amber-200 text-[10px] font-bold">
              Doctor Gated
            </span>
          </div>

          <div className="p-3 rounded-xl bg-slate-50 dark:bg-[#020617] border border-slate-200/80 dark:border-slate-800 text-[11px] space-y-2">
            <div className="flex items-center gap-1.5 font-bold text-[#071B33] dark:text-white">
              <ShieldCheck className="w-3.5 h-3.5 text-[#0D9488]" />
              <span>Decision-Support Policy</span>
            </div>
            <p className="text-slate-600 dark:text-slate-300 leading-relaxed">
              AI summaries assist documentation only. Prescriptions, diagnostic referrals, and imaging sign-offs require explicit clinician review.
            </p>
          </div>

          {activePatient && (
            <div className="p-3 rounded-xl bg-[#CCFBF1]/35 dark:bg-teal-950/30 border border-[#0D9488]/30 text-[11px] space-y-2">
              <div className="font-bold text-[#071B33] dark:text-white">Pre-Visit Intake Summary</div>
              <p className="text-slate-700 dark:text-slate-200">
                Patient: <strong>{activePatient.patientName}</strong> &bull; Reason: {activePatient.symptoms || 'Follow-up'}
              </p>
              <button
                type="button"
                onClick={() =>
                  setAiReviewedNoteIds((prev) => ({
                    ...prev,
                    [activePatient.id]: !prev[activePatient.id],
                  }))
                }
                className={`w-full py-1.5 rounded-lg font-bold transition-colors ${
                  aiReviewedNoteIds[activePatient.id]
                    ? 'bg-[#16A34A] text-white'
                    : 'bg-white dark:bg-[#071B33] border border-slate-200 dark:border-slate-700 text-[#071B33] dark:text-white'
                }`}
              >
                {aiReviewedNoteIds[activePatient.id] ? 'Clinician Reviewed ✓' : 'Mark Context Reviewed'}
              </button>
            </div>
          )}

          <div className="space-y-2 pt-1">
            <Link
              to="/vision"
              className="flex items-center justify-between p-2.5 rounded-xl bg-slate-50 dark:bg-[#020617] hover:border-[#0D9488] border border-slate-200/80 dark:border-slate-800 text-xs font-semibold"
            >
              <span className="inline-flex items-center gap-2">
                <ScanEye className="w-4 h-4 text-[#2563EB]" />
                Medical Vision Queue
              </span>
              <ArrowRight className="w-3.5 h-3.5 text-slate-400" />
            </Link>
            <Link
              to="/assistant"
              className="flex items-center justify-between p-2.5 rounded-xl bg-slate-50 dark:bg-[#020617] hover:border-[#0D9488] border border-slate-200/80 dark:border-slate-800 text-xs font-semibold"
            >
              <span className="inline-flex items-center gap-2">
                <FileText className="w-4 h-4 text-[#0D9488]" />
                Multi-Agent AI Copilot
              </span>
              <ArrowRight className="w-3.5 h-3.5 text-slate-400" />
            </Link>
            <Link
              to="/doctor/appointments"
              className="flex items-center justify-between p-2.5 rounded-xl bg-slate-50 dark:bg-[#020617] hover:border-[#0D9488] border border-slate-200/80 dark:border-slate-800 text-xs font-semibold"
            >
              <span className="inline-flex items-center gap-2">
                <Pill className="w-4 h-4 text-[#16A34A]" />
                Appointments &amp; e-Rx
              </span>
              <ArrowRight className="w-3.5 h-3.5 text-slate-400" />
            </Link>
          </div>
        </section>
      </div>

      {/* Consultation Modal */}
      <DoctorConsultationModal
        isOpen={!!activeConsultation}
        onClose={() => setActiveConsultation(null)}
        appointment={activeConsultation}
      />
    </div>
  );
};
