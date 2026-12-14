import React, { Suspense, lazy, useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { motion } from 'framer-motion';
import gsap from 'gsap';
import {
  Activity,
  ArrowRight,
  Bot,
  Building2,
  Calendar,
  CheckCircle2,
  FileText,
  FlaskConical,
  HeartPulse,
  Hospital,
  Lock,
  MapPin,
  Mic,
  PhoneCall,
  Pill,
  ScanEye,
  Search,
  ShieldCheck,
  Sparkles,
  Stethoscope,
  Users,
} from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { mockHospitals } from '../../data/mockHospitals';
import { api } from '../../services/api';

const ConnectedEcosystem3DCanvas = lazy(() =>
  import('../../components/3d/ConnectedEcosystem3DCanvas').then((m) => ({
    default: m.ConnectedEcosystem3DCanvas,
  }))
);

const VoiceOrb3DCanvas = lazy(() =>
  import('../../components/3d/VoiceOrb3DCanvas').then((m) => ({
    default: m.VoiceOrb3DCanvas,
  }))
);

const BENTO_FEATURES = [
  {
    id: 'voice-ai',
    title: 'Multilingual AI Health Assistant',
    tag: 'Live Gemini + Multi-Provider',
    desc: 'Voice and text symptom guidance across English, Hindi, Telugu, Tamil, and Kannada with safety triage escalation.',
    path: '/assistant',
    span: 'lg:col-span-2',
    icon: <Mic className="w-5 h-5 text-[#22D3EE]" />,
    visual: 'Orb + Waveform • EN / HI / TE / TA / KN',
  },
  {
    id: 'hospitals',
    title: 'Hospital Discovery & Booking',
    tag: 'Google Maps + Real API',
    desc: 'Filter participating hospitals by department and location, then schedule consultations directly.',
    path: '/hospitals',
    span: '',
    icon: <MapPin className="w-5 h-5 text-[#0D9488]" />,
    visual: 'Geo Search • Specialty Filters',
  },
  {
    id: 'ops',
    title: 'Intelligent Hospital Management',
    tag: 'OPD • IPD • 3D Bed Grid',
    desc: 'Manage wards, ICU occupancy, operation theatres, smart queues, and housekeeping release gates.',
    path: '/hospital',
    span: '',
    icon: <Hospital className="w-5 h-5 text-[#2563EB]" />,
    visual: 'Bed Transactions & Smart Queues',
  },
  {
    id: 'vision',
    title: 'Medical Computer Vision',
    tag: 'Clinician Review Gated',
    desc: 'Image quality validation and structured clinician review workflow — never replacing qualified diagnosis.',
    path: '/vision',
    span: '',
    icon: <ScanEye className="w-5 h-5 text-[#22D3EE]" />,
    visual: 'Quality Gate + Zoom Viewer',
  },
  {
    id: 'pharmacy',
    title: 'Smart Pharmacy Automation',
    tag: 'QR Stock Ledger',
    desc: 'Batch expiry verification, atomic counter deduction, and unified participating pharmacy ordering.',
    path: '/pharmacy',
    span: '',
    icon: <Pill className="w-5 h-5 text-[#16A34A]" />,
    visual: 'QR Counter • Zero Negative Stock',
  },
  {
    id: 'diagnostics',
    title: 'Digital Diagnostic Reports',
    tag: 'Private Storage',
    desc: 'Track sample collection through analyte verification and authenticated PDF report publishing.',
    path: '/laboratory',
    span: '',
    icon: <FlaskConical className="w-5 h-5 text-[#D97706]" />,
    visual: 'Booked → Sample → Verified PDF',
  },
  {
    id: 'phr',
    title: 'Patient Health Records',
    tag: 'ABHA Consent Linked',
    desc: 'Unified clinical timeline linking prescriptions, test history, admissions, and caregiver consent controls.',
    path: '/patient/records',
    span: '',
    icon: <FileText className="w-5 h-5 text-[#0D9488]" />,
    visual: 'Longitudinal EHR Timeline',
  },
  {
    id: 'multi-agent',
    title: 'Healthcare Multi-Agent Assistant',
    tag: '26 Agent Responsibilities',
    desc: 'Controlled orchestration across symptom, appointment, pharmacy, lab, and operations agents with human approvals.',
    path: '/assistant',
    span: 'lg:col-span-2',
    icon: <Bot className="w-5 h-5 text-[#2563EB]" />,
    visual: 'Schema-Validated Tool Calls + Approval Cards',
  },
];

const PATIENT_JOURNEY = [
  { step: '01', title: 'Patient Registration', module: 'Firebase Auth + ABHA Profile', detail: 'Citizen verifies identity cleanly without privileged role self-assignment.' },
  { step: '02', title: 'AI Symptom Assistance', module: 'HealthConnect AI', detail: 'Collects symptoms, duration, and red flags with preliminary next-step guidance.' },
  { step: '03', title: 'Hospital Selection', module: 'Discovery & Maps', detail: 'Filters nearby participating hospitals by required specialty and department.' },
  { step: '04', title: 'Appointment Booking', module: 'Atomic Slot Locking', detail: 'Prevents double booking while reserving the selected clinician slot.' },
  { step: '05', title: 'Digital Queue', module: 'Smart Token Board', detail: 'Live token progression for OPD consultation, diagnostics, and pharmacy.' },
  { step: '06', title: 'Doctor Consultation', module: 'Three-Panel Console', detail: 'Clinician reviews history, approves notes, and issues signed digital prescriptions.' },
  { step: '07', title: 'Diagnostics', module: 'NABL Lab Workflow', detail: 'Sample collection, analyzer tracking, and private clinician-approved PDF reports.' },
  { step: '08', title: 'Pharmacy', module: 'QR Inventory Ledger', detail: 'Verified prescription fulfilment with batch expiry check and stock deduction.' },
  { step: '09', title: 'Follow-Up', module: 'Care Continuity', detail: 'Scheduled reminders, home care options, and updated longitudinal health records.' },
];

export const LandingPage: React.FC = () => {
  const { reducedMotion } = useApp();
  const [activeJourneyIdx, setActiveJourneyIdx] = useState(0);
  const [aiPreviewState, setAiPreviewState] = useState<'idle' | 'listening' | 'processing' | 'speaking'>('idle');
  const [hospitalSearch, setHospitalSearch] = useState('');
  const [deptFilter, setDeptFilter] = useState('All');
  const [liveFacilities, setLiveFacilities] = useState<any[]>([]);
  const heroRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (reducedMotion || !heroRef.current) return;
    const ctx = gsap.context(() => {
      gsap.from('.hero-stagger', {
        y: 22,
        opacity: 0,
        duration: 0.65,
        stagger: 0.1,
        ease: 'power2.out',
        clearProps: 'transform,opacity',
      });
    }, heroRef);
    return () => ctx.revert();
  }, [reducedMotion]);

  useEffect(() => {
    api
      .get('/hospital/discover-nearby?lat=17.4241&lng=78.4125&type=HOSPITAL')
      .then((res: any) => {
        if (res.success && Array.isArray(res.facilities)) {
          setLiveFacilities(res.facilities.slice(0, 6));
        }
      })
      .catch(() => {
        // Fallback smoothly to local curated hospital showcase
      });
  }, []);

  const displayedHospitals = (liveFacilities.length > 0 ? liveFacilities : mockHospitals).filter((h: any) => {
    const q = hospitalSearch.trim().toLowerCase();
    const nameMatch = !q || (h.name || '').toLowerCase().includes(q) || (h.city || '').toLowerCase().includes(q);
    const deptMatch =
      deptFilter === 'All' ||
      (Array.isArray(h.specialties) && h.specialties.some((s: string) => s.toLowerCase().includes(deptFilter.toLowerCase()))) ||
      (h.type || '').toLowerCase().includes(deptFilter.toLowerCase());
    return nameMatch && deptMatch;
  });

  return (
    <div className="overflow-x-hidden">
      {/* SECTION 2: FULL-VIEWPORT CINEMATIC HERO */}
      <section
        id="hero"
        ref={heroRef}
        className="relative min-h-screen pt-24 pb-16 flex items-center bg-gradient-to-br from-[#020617] via-[#071B33] to-[#0a2d47] text-white"
      >
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 bg-[radial-gradient(circle_at_25%_20%,rgba(13,148,136,0.22),transparent_45%),radial-gradient(circle_at_80%_75%,rgba(34,211,238,0.14),transparent_45%)]"
        />

        <div className="relative z-10 max-w-[1440px] w-full mx-auto px-4 sm:px-6 lg:px-10">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-12 items-center">
            <div className="lg:col-span-6 space-y-6">
              <div className="hero-stagger inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-[#0D9488]/20 border border-[#22D3EE]/35 text-[#CCFBF1] text-[11px] font-bold tracking-[0.14em] uppercase">
                <Sparkles className="w-3.5 h-3.5 text-[#22D3EE]" />
                <span>AI-POWERED CONNECTED HEALTHCARE</span>
              </div>

              <h1 className="hero-stagger font-display font-extrabold tracking-tight leading-[1.03] text-[38px] sm:text-[54px] lg:text-[68px] xl:text-[74px] text-white">
                One Nation.{' '}
                <span className="text-transparent bg-clip-text bg-gradient-to-r from-[#22D3EE] via-[#CCFBF1] to-[#0D9488]">
                  One Connected Healthcare Ecosystem.
                </span>
              </h1>

              <p className="hero-stagger text-sm sm:text-lg text-slate-300 leading-relaxed max-w-2xl">
                Connecting patients, doctors, hospitals, pharmacies and diagnostic centres through intelligent technology.
              </p>

              <div className="hero-stagger flex flex-wrap items-center gap-3.5 pt-2">
                <Link
                  to="/experience"
                  className="inline-flex items-center gap-2 px-6 py-3.5 rounded-2xl bg-[#0D9488] hover:bg-[#0F766E] text-white font-bold text-sm shadow-lg shadow-teal-900/40 transition-all"
                >
                  <span>Experience Live Demo</span>
                  <ArrowRight className="w-4 h-4" />
                </Link>
                <a
                  href="#ecosystem"
                  className="inline-flex items-center gap-2 px-6 py-3.5 rounded-2xl bg-white/10 hover:bg-white/20 text-white border border-white/20 font-semibold text-sm backdrop-blur-md transition-all"
                >
                  <span>Explore Our Ecosystem</span>
                </a>
              </div>

              <div className="hero-stagger pt-4 flex flex-wrap items-center gap-4 text-xs text-slate-300">
                <span className="inline-flex items-center gap-1.5">
                  <CheckCircle2 className="w-4 h-4 text-[#22D3EE]" /> 28 Role Portals
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <ShieldCheck className="w-4 h-4 text-[#0D9488]" /> Consent &amp; RBAC Protected
                </span>
                <Link to="/emergency" className="inline-flex items-center gap-1.5 text-rose-300 hover:text-rose-200 font-semibold">
                  <PhoneCall className="w-4 h-4" /> Public Emergency SOS (112/108)
                </Link>
              </div>
            </div>

            <div className="lg:col-span-6">
              <Suspense
                fallback={
                  <div className="h-[430px] rounded-[24px] bg-[#071B33] border border-white/10 flex items-center justify-center text-xs text-slate-300">
                    Loading Interactive 3D Ecosystem...
                  </div>
                }
              >
                <ConnectedEcosystem3DCanvas />
              </Suspense>
            </div>
          </div>
        </div>
      </section>

      {/* SECTION 3: HEALTHCARE PROBLEM & SOLUTION */}
      <section className="py-20 bg-white dark:bg-[#071B33] border-b border-slate-200/80 dark:border-slate-800">
        <div className="max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-10 space-y-12">
          <div className="max-w-3xl space-y-3">
            <span className="text-[11px] font-bold uppercase tracking-[0.14em] text-[#0D9488]">
              From Fragmented Silos to Connected Continuity
            </span>
            <h2 className="font-display text-2xl sm:text-4xl font-extrabold text-[#071B33] dark:text-white tracking-tight">
              Replacing disconnected clinical paperwork with one verified network.
            </h2>
            <p className="text-sm text-[#64748B] dark:text-slate-300 leading-relaxed">
              Every diagnostic order, queue token, bed state, and prescription stays synchronized across participating departments without manual re-entry.
            </p>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 items-stretch">
            <div className="rounded-2xl border border-rose-200/80 dark:border-rose-900/40 bg-rose-50/40 dark:bg-rose-950/15 p-6 space-y-4">
              <div className="text-xs font-extrabold uppercase tracking-wider text-[#DC2626]">Fragmented Healthcare Challenges</div>
              <div className="space-y-2.5">
                {[
                  'Disconnected hospital systems across OPD, IPD, beds, and operation theatres',
                  'Long patient queues without live token visibility across counters',
                  'Scattered medical records shared only as paper printouts between visits',
                  'Manual pharmacy inventory tracking prone to stockouts or expiry misses',
                  'Delayed diagnostic reports without unified lab-to-doctor-to-patient handoff',
                ].map((item) => (
                  <div key={item} className="flex items-start gap-2.5 text-xs sm:text-sm text-[#071B33] dark:text-slate-200">
                    <span className="w-2 h-2 rounded-full bg-[#DC2626] mt-1.5 shrink-0" />
                    <span>{item}</span>
                  </div>
                ))}
              </div>
            </div>

            <div className="rounded-2xl border border-teal-200 dark:border-teal-800/60 bg-gradient-to-br from-[#CCFBF1]/45 via-white to-blue-50/60 dark:from-[#0D9488]/15 dark:via-[#020617] dark:to-[#071B33] p-6 space-y-4">
              <div className="text-xs font-extrabold uppercase tracking-wider text-[#0D9488] dark:text-[#22D3EE]">
                Bharat HealthConnect Unified Layer
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                {[
                  { title: 'Live Bed & ICU Transactions', desc: 'Atomic allocation, transfer & housekeeping release gates' },
                  { title: 'Smart Digital Queueing', desc: 'Synced tokens for OPD, diagnostic labs, billing & pharmacy' },
                  { title: 'Role-Isolated EHR & PDF Reports', desc: 'Authenticated Cloud Storage with doctor review trails' },
                  { title: 'QR Inventory & Offline Ledger', desc: 'Expiry checks, batch deduction, and verified receipts' },
                ].map((sol) => (
                  <div key={sol.title} className="p-3.5 rounded-xl bg-white/90 dark:bg-[#071B33]/90 border border-slate-200/80 dark:border-slate-700">
                    <div className="font-bold text-[#071B33] dark:text-white">{sol.title}</div>
                    <p className="text-[11px] text-[#64748B] dark:text-slate-300 mt-1">{sol.desc}</p>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* SECTION 4: INTERACTIVE BENTO GRID */}
      <section id="ecosystem" className="py-20 bg-[#F8FAFC] dark:bg-[#020617]">
        <div className="max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-10 space-y-10">
          <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
            <div>
              <span className="text-[11px] font-bold uppercase tracking-[0.14em] text-[#0D9488]">
                Modular Healthcare Architecture
              </span>
              <h2 className="font-display text-2xl sm:text-4xl font-extrabold text-[#071B33] dark:text-white tracking-tight mt-1">
                Intelligent modules built for clinical clarity.
              </h2>
            </div>
            <Link to="/roles" className="text-xs font-bold text-[#0D9488] hover:underline inline-flex items-center gap-1">
              <span>Inspect all 28 Role Dashboards</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </Link>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
            {BENTO_FEATURES.map((item) => (
              <motion.div
                key={item.id}
                whileHover={reducedMotion ? undefined : { y: -4 }}
                transition={{ duration: 0.18 }}
                className={`${item.span} bg-white dark:bg-[#071B33] rounded-[20px] border border-slate-200/90 dark:border-slate-700/80 p-5 shadow-card hover:shadow-elevated flex flex-col justify-between gap-4`}
              >
                <div className="space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <div className="w-10 h-10 rounded-xl bg-slate-100 dark:bg-[#020617] flex items-center justify-center">
                      {item.icon}
                    </div>
                    <span className="px-2.5 py-0.5 rounded-full bg-[#CCFBF1] dark:bg-teal-950/60 text-teal-900 dark:text-[#22D3EE] text-[10px] font-bold">
                      {item.tag}
                    </span>
                  </div>
                  <h3 className="text-base font-bold text-[#071B33] dark:text-white">{item.title}</h3>
                  <p className="text-xs text-[#64748B] dark:text-slate-300 leading-relaxed">{item.desc}</p>
                </div>

                <div className="pt-3 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between gap-2">
                  <span className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">{item.visual}</span>
                  <Link
                    to={item.path}
                    className="inline-flex items-center gap-1 text-xs font-bold text-[#0D9488] dark:text-[#22D3EE] hover:underline shrink-0"
                  >
                    <span>Open</span>
                    <ArrowRight className="w-3.5 h-3.5" />
                  </Link>
                </div>
              </motion.div>
            ))}
          </div>
        </div>
      </section>

      {/* SECTION 5: SCROLL-DRIVEN PATIENT JOURNEY */}
      <section id="journey" className="py-20 bg-white dark:bg-[#071B33] border-y border-slate-200/80 dark:border-slate-800">
        <div className="max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-10">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 items-start">
            <div className="lg:col-span-5 lg:sticky lg:top-24 space-y-5">
              <span className="text-[11px] font-bold uppercase tracking-[0.14em] text-[#0D9488]">
                Connected Care Flow
              </span>
              <h2 className="font-display text-2xl sm:text-4xl font-extrabold text-[#071B33] dark:text-white tracking-tight">
                Nine clinical stages synchronized on one backbone.
              </h2>
              <p className="text-xs sm:text-sm text-[#64748B] dark:text-slate-300 leading-relaxed">
                Select or scroll through each stage from registration to follow-up to inspect how data moves safely between portals.
              </p>

              <div className="p-5 rounded-2xl bg-[#020617] text-white border border-slate-800 space-y-3">
                <div className="flex items-center justify-between">
                  <span className="text-[11px] font-bold uppercase tracking-wider text-[#22D3EE]">
                    Stage {PATIENT_JOURNEY[activeJourneyIdx].step}
                  </span>
                  <span className="px-2 py-0.5 rounded bg-[#0D9488]/25 text-[#CCFBF1] text-[10px] font-bold">
                    {PATIENT_JOURNEY[activeJourneyIdx].module}
                  </span>
                </div>
                <div className="text-lg font-bold">{PATIENT_JOURNEY[activeJourneyIdx].title}</div>
                <p className="text-xs text-slate-300 leading-relaxed">{PATIENT_JOURNEY[activeJourneyIdx].detail}</p>
                <div className="h-1.5 w-full rounded-full bg-slate-800 overflow-hidden">
                  <div
                    className="h-full bg-gradient-to-r from-[#0D9488] to-[#22D3EE] transition-all duration-300"
                    style={{ width: `${((activeJourneyIdx + 1) / PATIENT_JOURNEY.length) * 100}%` }}
                  />
                </div>
              </div>
            </div>

            <div className="lg:col-span-7 space-y-3">
              {PATIENT_JOURNEY.map((stage, idx) => {
                const isActive = idx === activeJourneyIdx;
                return (
                  <button
                    key={stage.step}
                    type="button"
                    onClick={() => setActiveJourneyIdx(idx)}
                    onMouseEnter={() => setActiveJourneyIdx(idx)}
                    className={`w-full text-left p-4 rounded-2xl border transition-all flex items-start gap-4 ${
                      isActive
                        ? 'bg-[#CCFBF1]/35 dark:bg-[#0D9488]/20 border-[#0D9488] shadow-sm'
                        : 'bg-[#F8FAFC] dark:bg-[#020617]/60 border-slate-200 dark:border-slate-800 hover:border-slate-300'
                    }`}
                  >
                    <span
                      className={`w-8 h-8 rounded-xl flex items-center justify-center text-xs font-extrabold shrink-0 ${
                        isActive ? 'bg-[#0D9488] text-white' : 'bg-slate-200 dark:bg-slate-800 text-slate-700 dark:text-slate-300'
                      }`}
                    >
                      {stage.step}
                    </span>
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="text-sm font-bold text-[#071B33] dark:text-white">{stage.title}</span>
                        <span className="text-[11px] font-semibold text-[#0D9488] dark:text-[#22D3EE]">{stage.module}</span>
                      </div>
                      <p className="text-xs text-[#64748B] dark:text-slate-300 mt-1">{stage.detail}</p>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      </section>

      {/* SECTION 6: AI TECHNOLOGY SHOWCASE */}
      <section id="ai-tech" className="py-20 bg-[#020617] text-white">
        <div className="max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-10">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 items-center">
            <div className="lg:col-span-5 flex flex-col items-center">
              <Suspense fallback={<div className="h-56 flex items-center text-xs text-slate-400">Loading 3D Voice Orb...</div>}>
                <VoiceOrb3DCanvas state={aiPreviewState} size="lg" />
              </Suspense>
              <div className="mt-4 flex flex-wrap justify-center gap-2">
                {(['idle', 'listening', 'processing', 'speaking'] as const).map((st) => (
                  <button
                    key={st}
                    type="button"
                    onClick={() => setAiPreviewState(st)}
                    className={`px-3 py-1.5 rounded-xl text-[11px] font-bold capitalize transition-colors ${
                      aiPreviewState === st ? 'bg-[#0D9488] text-white' : 'bg-white/10 text-slate-300 hover:bg-white/20'
                    }`}
                  >
                    Preview: {st}
                  </button>
                ))}
              </div>
              <p className="mt-2 text-[11px] text-slate-400 text-center max-w-xs">
                Visual state preview only. Inside HealthConnect AI, listening activates exclusively when real microphone access is granted.
              </p>
            </div>

            <div className="lg:col-span-7 space-y-6">
              <span className="text-[11px] font-bold uppercase tracking-[0.14em] text-[#22D3EE]">
                HealthConnect AI &amp; Responsible Orchestration
              </span>
              <h2 className="font-display text-2xl sm:text-4xl font-extrabold tracking-tight">
                Multilingual AI guidance grounded by clinician oversight.
              </h2>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
                {[
                  {
                    badge: 'Live Backend',
                    title: 'Multilingual Text & Speech Input',
                    desc: 'Supports English, Hindi, Telugu, Tamil, and Kannada via configured Gemini primary and fallback AI gateway.',
                  },
                  {
                    badge: 'Live Workflow',
                    title: 'Multi-Agent Tool Orchestration',
                    desc: 'Routes symptom, appointment, pharmacy, diagnostic, and ops queries through schema-checked tools with approval prompts.',
                  },
                  {
                    badge: 'Safety Gated',
                    title: 'Doctor-Reviewed Imaging Queue',
                    desc: 'Validates image quality before clinician review; unvalidated automated medical diagnosis stays disabled.',
                  },
                  {
                    badge: 'Verified Sources',
                    title: 'Sanitized Clinical Grounding',
                    desc: 'SearchApi.io retrieval prioritizes official WHO, ICMR, and government advisories with snippet sanitization.',
                  },
                ].map((card) => (
                  <div key={card.title} className="p-4 rounded-2xl bg-white/5 border border-white/10 space-y-2">
                    <span className="inline-block px-2 py-0.5 rounded bg-[#0D9488]/25 text-[#22D3EE] text-[10px] font-bold">
                      {card.badge}
                    </span>
                    <div className="text-sm font-bold text-white">{card.title}</div>
                    <p className="text-slate-300 leading-relaxed">{card.desc}</p>
                  </div>
                ))}
              </div>

              <div className="flex flex-wrap gap-3">
                <Link
                  to="/assistant"
                  className="inline-flex items-center gap-2 px-5 py-3 rounded-2xl bg-[#0D9488] hover:bg-[#0F766E] text-white text-xs font-bold"
                >
                  <Bot className="w-4 h-4" />
                  <span>Launch HealthConnect AI</span>
                </Link>
                <Link
                  to="/vision"
                  className="inline-flex items-center gap-2 px-5 py-3 rounded-2xl bg-white/10 hover:bg-white/20 text-white text-xs font-bold border border-white/15"
                >
                  <ScanEye className="w-4 h-4" />
                  <span>Open Medical Vision Queue</span>
                </Link>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* SECTION 7: INTERACTIVE HOSPITAL DISCOVERY PREVIEW */}
      <section id="hospitals-preview" className="py-20 bg-[#F8FAFC] dark:bg-[#071B33]">
        <div className="max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-10 space-y-8">
          <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4">
            <div>
              <span className="text-[11px] font-bold uppercase tracking-[0.14em] text-[#0D9488]">
                Participating Healthcare Network
              </span>
              <h2 className="font-display text-2xl sm:text-4xl font-extrabold text-[#071B33] dark:text-white tracking-tight mt-1">
                Search participating hospitals and book directly.
              </h2>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <div className="relative">
                <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={hospitalSearch}
                  onChange={(e) => setHospitalSearch(e.target.value)}
                  placeholder="Search hospital or city..."
                  className="pl-9 pr-3 py-2 rounded-xl bg-white dark:bg-[#020617] border border-slate-200 dark:border-slate-700 text-xs focus:outline-none focus:ring-2 focus:ring-[#0D9488]"
                />
              </div>
              <select
                value={deptFilter}
                onChange={(e) => setDeptFilter(e.target.value)}
                aria-label="Filter hospital specialty"
                className="px-3 py-2 rounded-xl bg-white dark:bg-[#020617] border border-slate-200 dark:border-slate-700 text-xs font-semibold"
              >
                <option value="All">All Departments</option>
                <option value="Cardiology">Cardiology</option>
                <option value="Emergency">Emergency &amp; Trauma</option>
                <option value="Neurology">Neurology</option>
                <option value="Orthopedics">Orthopedics</option>
              </select>
              <Link to="/hospitals" className="px-4 py-2 rounded-xl bg-[#071B33] dark:bg-[#0D9488] text-white text-xs font-bold">
                Full Map Discovery
              </Link>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
            {displayedHospitals.slice(0, 6).map((hosp: any, idx: number) => (
              <div
                key={hosp.id || idx}
                className="bg-white dark:bg-[#020617] rounded-2xl border border-slate-200 dark:border-slate-800 p-5 flex flex-col justify-between gap-4 shadow-card"
              >
                <div className="space-y-2">
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex items-center gap-2.5">
                      <div className="w-9 h-9 rounded-xl bg-[#CCFBF1] dark:bg-teal-950/60 text-[#0D9488] flex items-center justify-center shrink-0">
                        <Building2 className="w-4 h-4" />
                      </div>
                      <div>
                        <h3 className="text-sm font-bold text-[#071B33] dark:text-white">{hosp.name}</h3>
                        <p className="text-[11px] text-slate-500">{hosp.city || hosp.address || 'Participating Facility'}</p>
                      </div>
                    </div>
                    <span className="px-2 py-0.5 rounded-full bg-slate-100 dark:bg-slate-800 text-[10px] font-bold text-slate-600 dark:text-slate-300">
                      {hosp.source === 'LIVE_SEEDED' || hosp.id ? 'Verified Record' : 'Directory'}
                    </span>
                  </div>
                  <p className="text-xs text-[#64748B] dark:text-slate-300">
                    {Array.isArray(hosp.specialties) ? hosp.specialties.slice(0, 3).join(' • ') : hosp.address || 'Multi-specialty inpatient & emergency wing'}
                  </p>
                </div>

                <div className="flex items-center justify-between pt-3 border-t border-slate-100 dark:border-slate-800 text-xs">
                  <span className="text-[11px] font-semibold text-[#0D9488] dark:text-[#22D3EE]">
                    {typeof hosp.availableBeds === 'number' ? `${hosp.availableBeds} beds tracked` : 'Check live department desk'}
                  </span>
                  <Link
                    to={hosp.id && String(hosp.id).startsWith('hosp') ? `/hospitals/${hosp.id}` : '/hospitals'}
                    className="inline-flex items-center gap-1 font-bold text-[#2563EB] hover:underline"
                  >
                    <Calendar className="w-3.5 h-3.5" />
                    <span>Book / Inspect</span>
                  </Link>
                </div>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* SECTION 8: TRUST & RESPONSIBLE AI */}
      <section id="trust" className="py-20 bg-white dark:bg-[#020617] border-t border-slate-200/80 dark:border-slate-800">
        <div className="max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-10 space-y-10">
          <div className="max-w-2xl">
            <span className="text-[11px] font-bold uppercase tracking-[0.14em] text-[#0D9488]">
              Architecture &amp; Safeguards
            </span>
            <h2 className="font-display text-2xl sm:text-4xl font-extrabold text-[#071B33] dark:text-white tracking-tight mt-1">
              Trust, consent, and responsible clinical AI by design.
            </h2>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
            {[
              {
                icon: <Users className="w-5 h-5 text-[#0D9488]" />,
                title: 'Patient Consent Controls',
                desc: 'Explicit consent toggles govern clinical record visibility and AI assistant data scope.',
              },
              {
                icon: <ShieldCheck className="w-5 h-5 text-[#2563EB]" />,
                title: '15-Role RBAC Isolation',
                desc: 'Server-side middleware and Firestore rules isolate hospitals, pharmacies, labs, and administrative routes.',
              },
              {
                icon: <Lock className="w-5 h-5 text-[#0D9488]" />,
                title: 'Private Credential & PHI Hygiene',
                desc: 'API keys stay strictly server-side; fallback AI providers never receive PHI without authorization.',
              },
              {
                icon: <Stethoscope className="w-5 h-5 text-[#16A34A]" />,
                title: 'Qualified Clinical Oversight',
                desc: 'AI insights, lab releases, and imaging reviews always surface as decision-support awaiting doctor sign-off.',
              },
              {
                icon: <Bot className="w-5 h-5 text-[#22D3EE]" />,
                title: 'Transparent Responsible AI',
                desc: 'No autonomous prescribing, no fabricated vision diagnoses, and independent deterministic SOS dispatch.',
              },
              {
                icon: <Activity className="w-5 h-5 text-[#D97706]" />,
                title: 'Firebase Auth & Auditable Actions',
                desc: 'Verifies Firebase ID tokens with revocation checks and records sensitive administrative & bed transitions.',
              },
            ].map((trust) => (
              <div
                key={trust.title}
                className="p-5 rounded-2xl bg-[#F8FAFC] dark:bg-[#071B33] border border-slate-200 dark:border-slate-800 space-y-2"
              >
                <div className="w-9 h-9 rounded-xl bg-white dark:bg-[#020617] border border-slate-200 dark:border-slate-700 flex items-center justify-center">
                  {trust.icon}
                </div>
                <h3 className="text-sm font-bold text-[#071B33] dark:text-white">{trust.title}</h3>
                <p className="text-xs text-[#64748B] dark:text-slate-300 leading-relaxed">{trust.desc}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* SECTION 9: EVALUATOR EXPERIENCE CTA */}
      <section className="py-20 bg-gradient-to-r from-[#020617] via-[#071B33] to-[#0D9488] text-white">
        <div className="max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-10 text-center space-y-6">
          <span className="inline-block px-3.5 py-1 rounded-full bg-white/10 border border-white/20 text-[11px] font-bold uppercase tracking-[0.14em] text-[#CCFBF1]">
            Interactive Hackathon &amp; Judge Walkthrough
          </span>
          <h2 className="font-display text-3xl sm:text-5xl font-extrabold tracking-tight max-w-3xl mx-auto">
            Experience the Future of Connected Healthcare.
          </h2>
          <p className="text-sm sm:text-base text-slate-200 max-w-2xl mx-auto">
            Walk step-by-step through the 12-stage synthetic patient journey, 3D digital twin, and architecture overview in full-screen presentation mode.
          </p>
          <div className="pt-2">
            <Link
              to="/experience"
              className="inline-flex items-center gap-2.5 px-8 py-4 rounded-2xl bg-white text-[#071B33] hover:bg-[#CCFBF1] font-extrabold text-sm shadow-2xl transition-all"
            >
              <Sparkles className="w-4 h-4 text-[#0D9488]" />
              <span>Start Guided Evaluator Demo</span>
              <ArrowRight className="w-4 h-4" />
            </Link>
          </div>
        </div>
      </section>
    </div>
  );
};
