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

const HolographicHeart3DCanvas = lazy(() =>
  import('../../components/3d/HolographicHeart3DCanvas').then((m) => ({
    default: m.HolographicHeart3DCanvas,
  }))
);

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

const ECOSYSTEM_CARDS = [
  {
    id: 'voice-ai',
    title: 'Multilingual AI Voice Assistant',
    tag: 'Gemini Live + Fallback AI',
    desc: 'Voice and text symptom intake in English, Hindi, Telugu, Tamil, and Kannada with safety triage escalation.',
    path: '/assistant',
    span: 'lg:col-span-2',
    icon: <Mic className="w-5 h-5 text-[#00D084]" />,
    meta: '3D Energy Sphere • Web Audio API',
  },
  {
    id: 'hospitals',
    title: 'Hospital Management Command Center',
    tag: 'OPD • IPD • Beds • OT',
    desc: 'Real-time bed grids, admission workflows, ICU equipment status, and department analytics.',
    path: '/hospital',
    span: '',
    icon: <Hospital className="w-5 h-5 text-[#22D3EE]" />,
    meta: 'Atomic Transactions',
  },
  {
    id: 'pharmacy',
    title: 'Smart Pharmacy Automation',
    tag: 'QR Counter + Marketplace',
    desc: 'Batch expiry protection, instant QR deduction, prescription verification, and supplier purchase orders.',
    path: '/pharmacy',
    span: '',
    icon: <Pill className="w-5 h-5 text-[#00D084]" />,
    meta: 'Zero Negative Stock',
  },
  {
    id: 'diagnostics',
    title: 'Diagnostic Laboratories',
    tag: 'Kanban Lab Workflow',
    desc: 'Track test requests from sample collection through analyte entry to private PDF reports.',
    path: '/laboratory',
    span: '',
    icon: <FlaskConical className="w-5 h-5 text-[#22D3EE]" />,
    meta: '5-Stage Kanban Board',
  },
  {
    id: 'vision',
    title: 'Medical Computer Vision',
    tag: 'Clinician Review Gated',
    desc: 'Dark imaging workstation with zoom/pan, quality gating, and mandatory clinician sign-off.',
    path: '/vision',
    span: '',
    icon: <ScanEye className="w-5 h-5 text-[#2563EB]" />,
    meta: 'Unvalidated Diagnosis Disabled',
  },
  {
    id: 'discovery',
    title: 'Map-First Hospital Discovery',
    tag: '40/60 Google Maps UI',
    desc: 'Locate participating hospitals by specialty or city and book appointments directly.',
    path: '/hospitals',
    span: '',
    icon: <MapPin className="w-5 h-5 text-[#00D084]" />,
    meta: 'Directions & Slot Booking',
  },
  {
    id: 'multi-agent',
    title: 'Healthcare Multi-Agent System',
    tag: 'Connected Execution Canvas',
    desc: 'Orchestrated specialist agents across patient, doctor, lab, pharmacy, and operations with human confirmation.',
    path: '/assistant',
    span: 'lg:col-span-2',
    icon: <Bot className="w-5 h-5 text-[#22D3EE]" />,
    meta: 'Tool Audits & Approval Gates',
  },
];

const PATIENT_JOURNEY = [
  { step: '01', title: 'Patient Registration', module: 'Firebase Auth', detail: 'Citizen verifies identity securely without self-assigning privileged staff roles.' },
  { step: '02', title: 'AI Voice Assistant', module: 'HealthConnect AI', detail: 'Captures symptoms, duration, and urgency guidance in Indian languages.' },
  { step: '03', title: 'Hospital Discovery', module: 'Maps & Filters', detail: 'Finds participating facilities by department, emergency access, and distance.' },
  { step: '04', title: 'Appointment Booking', module: 'Slot Lock', detail: 'Prevents double booking across outpatient clinics.' },
  { step: '05', title: 'Digital Queue', module: 'Smart Tokens', detail: 'Live token status for OPD, lab collection, and billing.' },
  { step: '06', title: 'Doctor Consultation', module: 'Three-Panel Console', detail: 'Clinician reviews consented history, AI context, and issues e-Rx.' },
  { step: '07', title: 'Diagnostic Laboratory', module: 'Kanban Pipeline', detail: 'Sample collection, testing stage, and clinician-verified PDF publishing.' },
  { step: '08', title: 'Smart Pharmacy', module: 'QR POS Ledger', detail: 'Batch expiry validation and atomic counter stock deduction.' },
  { step: '09', title: 'Hospital Administration', module: 'Command Telemetry', detail: 'Aggregates anonymized operational queues, beds, and inventory metrics.' },
];

export const LandingPage: React.FC = () => {
  const { reducedMotion } = useApp();
  const [heroVisualTab, setHeroVisualTab] = useState<'heart' | 'ecosystem'>('heart');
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
        y: 20,
        opacity: 0,
        duration: 0.6,
        stagger: 0.09,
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
        // Fallback to local synthetic dataset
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
    <div className="bg-[#03090C] text-white overflow-x-hidden">
      {/* SECTION 1: MIDNIGHT BLACK + EMERALD HERO WITH 3D PERSPECTIVE DASHBOARD */}
      <section
        id="hero"
        ref={heroRef}
        className="relative min-h-screen pt-24 pb-16 flex items-center bg-[#03090C]"
      >
        {/* Subtle emerald & dark-navy atmospheric lighting */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 bg-[radial-gradient(circle_at_18%_22%,rgba(0,208,132,0.16),transparent_42%),radial-gradient(circle_at_82%_70%,rgba(34,211,238,0.12),transparent_44%),linear-gradient(180deg,#03090C_0%,#080F20_100%)]"
        />

        <div className="relative z-10 max-w-[1440px] w-full mx-auto px-4 sm:px-6 lg:px-10">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-12 items-center">
            {/* Left Section: Headline, Description, Glowing Buttons & Capabilities */}
            <div className="lg:col-span-6 space-y-6">
              <div className="hero-stagger inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-[#00D084]/15 border border-[#00D084]/40 text-[#00D084] text-[11px] font-mono font-bold tracking-[0.14em] uppercase">
                <Sparkles className="w-3.5 h-3.5" />
                <span>Team HEALTH SYNC &bull; Intelligent Connected Healthcare</span>
              </div>

              <h1 className="hero-stagger font-display font-extrabold tracking-tight leading-[1.04] text-[40px] sm:text-[56px] lg:text-[66px] text-white">
                Smarter <span className="text-[#00D084]">Healthcare.</span>
                <br />
                One <span className="text-[#00D084]">Connected</span> Ecosystem.
              </h1>

              <p className="hero-stagger text-sm sm:text-lg text-slate-300 leading-relaxed max-w-xl">
                Connecting patients, doctors, hospitals, pharmacies and diagnostic centres through intelligent healthcare technology.
              </p>

              {/* Animated ECG Wave Accent */}
              <div className="hero-stagger py-1 max-w-md">
                <svg viewBox="0 0 360 40" className="w-full h-8 text-[#00D084]/80" fill="none" aria-hidden="true">
                  <path
                    d="M0 22 H70 L84 22 L92 10 L102 34 L112 4 L122 30 L132 22 H210 L224 22 L232 13 L242 29 L250 18 L258 22 H360"
                    stroke="currentColor"
                    strokeWidth="2"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  />
                </svg>
              </div>

              <div className="hero-stagger flex flex-wrap items-center gap-3.5">
                <Link
                  to="/experience"
                  className="inline-flex items-center gap-2 px-6 py-3.5 rounded-2xl bg-[#00D084] hover:bg-[#00b874] text-[#03090C] font-extrabold text-sm shadow-[0_0_28px_rgba(0,208,132,0.45)] transition-all"
                >
                  <span>Experience Live Demo</span>
                  <ArrowRight className="w-4 h-4" />
                </Link>
                <a
                  href="#ecosystem"
                  className="inline-flex items-center gap-2 px-6 py-3.5 rounded-2xl bg-[#101C26] hover:bg-[#162735] text-white border border-slate-700 font-semibold text-sm transition-all"
                >
                  <span>Explore Platform</span>
                </a>
              </div>

              <div className="hero-stagger pt-2 grid grid-cols-2 sm:grid-cols-3 gap-3 text-xs">
                {[
                  { label: '28 Role Portals', sub: 'RBAC & Org Isolated' },
                  { label: 'Multilingual Voice AI', sub: 'Web Audio + Gemini' },
                  { label: 'Emergency SOS', sub: '112/108 Zero-Login' },
                ].map((cap) => (
                  <div key={cap.label} className="p-3 rounded-xl bg-[#101C26]/80 border border-slate-800">
                    <div className="font-bold text-white">{cap.label}</div>
                    <div className="text-[11px] text-slate-400 mt-0.5">{cap.sub}</div>
                  </div>
                ))}
              </div>
            </div>

            {/* Right Section: Large Interactive Perspective Dashboard Preview */}
            <div className="lg:col-span-6" style={{ perspective: '1400px' }}>
              <div
                className="rounded-[24px] bg-[#080F20]/95 border border-[#00D084]/30 p-4 sm:p-5 shadow-[0_30px_80px_-20px_rgba(0,208,132,0.22)] space-y-4 transition-transform duration-300"
                style={{ transform: reducedMotion ? 'none' : 'rotateY(-4deg) rotateX(2deg)' }}
              >
                <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-slate-800">
                  <div className="flex items-center gap-2">
                    <span className="w-2.5 h-2.5 rounded-full bg-[#00D084] animate-pulse" />
                    <span className="text-xs font-mono font-bold text-slate-200">
                      BHARAT HEALTHCONNECT &bull; PERSPECTIVE MONITOR
                    </span>
                  </div>
                  <div className="flex items-center gap-1.5 text-[11px]">
                    <button
                      type="button"
                      onClick={() => setHeroVisualTab('heart')}
                      className={`px-2.5 py-1 rounded-lg font-bold transition-colors ${
                        heroVisualTab === 'heart'
                          ? 'bg-[#00D084] text-[#03090C]'
                          : 'bg-[#101C26] text-slate-300 hover:text-white'
                      }`}
                    >
                      3D Anatomical Heart
                    </button>
                    <button
                      type="button"
                      onClick={() => setHeroVisualTab('ecosystem')}
                      className={`px-2.5 py-1 rounded-lg font-bold transition-colors ${
                        heroVisualTab === 'ecosystem'
                          ? 'bg-[#22D3EE] text-[#03090C]'
                          : 'bg-[#101C26] text-slate-300 hover:text-white'
                      }`}
                    >
                      Ecosystem Mesh
                    </button>
                  </div>
                </div>

                {heroVisualTab === 'heart' ? (
                  <Suspense fallback={<div className="h-72 rounded-2xl bg-[#03090C] flex items-center justify-center text-xs text-slate-400">Loading Holographic 3D Heart...</div>}>
                    <HolographicHeart3DCanvas />
                  </Suspense>
                ) : (
                  <Suspense fallback={<div className="h-72 rounded-2xl bg-[#03090C] flex items-center justify-center text-xs text-slate-400">Loading 3D Ecosystem...</div>}>
                    <ConnectedEcosystem3DCanvas className="min-h-[320px]" />
                  </Suspense>
                )}

                {/* Synthetic Preview Module Strip (explicitly labeled) */}
                <div className="grid grid-cols-3 gap-2.5 text-xs">
                  {[
                    { k: 'Synthetic Demo HR', v: '72 BPM', tone: 'text-[#00D084]' },
                    { k: 'Architecture Roles', v: '15 RBAC', tone: 'text-[#22D3EE]' },
                    { k: 'Offline Ledger', v: 'No Gateway', tone: 'text-white' },
                  ].map((m) => (
                    <div key={m.k} className="p-2.5 rounded-xl bg-[#101C26] border border-slate-800/90">
                      <span className="text-[10px] font-mono text-slate-400 block">{m.k}</span>
                      <strong className={`text-sm font-extrabold ${m.tone}`}>{m.v}</strong>
                    </div>
                  ))}
                </div>
                <p className="text-[10px] font-mono text-slate-400 text-right">
                  * Demonstration cardiac metrics labeled as synthetic telemetry
                </p>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* SECTION 2: HEALTHCARE ECOSYSTEM BENTO */}
      <section id="ecosystem" className="py-20 bg-[#080F20] border-t border-slate-800/80">
        <div className="max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-10 space-y-10">
          <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
            <div>
              <span className="text-[11px] font-mono font-bold uppercase tracking-[0.14em] text-[#00D084]">
                Unified Clinical Modules
              </span>
              <h2 className="font-display text-2xl sm:text-4xl font-extrabold text-white tracking-tight mt-1">
                Purpose-built layouts across every clinical workflow.
              </h2>
            </div>
            <Link to="/roles" className="text-xs font-bold text-[#00D084] hover:underline inline-flex items-center gap-1">
              <span>View all 28 Role Portals</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </Link>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
            {ECOSYSTEM_CARDS.map((item) => (
              <motion.div
                key={item.id}
                whileHover={reducedMotion ? undefined : { y: -4 }}
                transition={{ duration: 0.16 }}
                className={`${item.span} bg-[#101C26] rounded-[20px] border border-slate-800 hover:border-[#00D084]/50 p-5 flex flex-col justify-between gap-4 transition-colors`}
              >
                <div className="space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <div className="w-10 h-10 rounded-xl bg-[#03090C] border border-slate-800 flex items-center justify-center">
                      {item.icon}
                    </div>
                    <span className="px-2.5 py-0.5 rounded-full bg-[#00D084]/15 text-[#00D084] text-[10px] font-mono font-bold">
                      {item.tag}
                    </span>
                  </div>
                  <h3 className="text-base font-bold text-white">{item.title}</h3>
                  <p className="text-xs text-slate-300 leading-relaxed">{item.desc}</p>
                </div>

                <div className="pt-3 border-t border-slate-800 flex items-center justify-between gap-2">
                  <span className="text-[11px] font-mono text-slate-400">{item.meta}</span>
                  <Link
                    to={item.path}
                    className="inline-flex items-center gap-1 text-xs font-bold text-[#22D3EE] hover:underline shrink-0"
                  >
                    <span>Launch</span>
                    <ArrowRight className="w-3.5 h-3.5" />
                  </Link>
                </div>
              </motion.div>
            ))}
          </div>
        </div>
      </section>

      {/* SECTION 3: CONNECTED PATIENT JOURNEY */}
      <section id="journey" className="py-20 bg-[#F5F7FA] text-[#080F20]">
        <div className="max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-10">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 items-start">
            <div className="lg:col-span-5 lg:sticky lg:top-24 space-y-5">
              <span className="text-[11px] font-mono font-bold uppercase tracking-[0.14em] text-[#0D9488]">
                Connected Patient Journey
              </span>
              <h2 className="font-display text-2xl sm:text-4xl font-extrabold tracking-tight">
                Nine clinical stages linked end to end.
              </h2>
              <p className="text-sm text-[#475569] leading-relaxed">
                Patient &rarr; AI Voice Assistant &rarr; Hospital Discovery &rarr; Appointment &rarr; Digital Queue &rarr; Doctor Consultation &rarr; Diagnostics &rarr; Pharmacy &rarr; Hospital Command Center.
              </p>

              <div className="p-5 rounded-2xl bg-[#080F20] text-white border border-slate-800 space-y-3 shadow-lg">
                <div className="flex items-center justify-between">
                  <span className="text-[11px] font-mono font-bold text-[#00D084]">
                    STAGE {PATIENT_JOURNEY[activeJourneyIdx].step}
                  </span>
                  <span className="px-2 py-0.5 rounded bg-[#2563EB]/25 text-[#22D3EE] text-[10px] font-bold">
                    {PATIENT_JOURNEY[activeJourneyIdx].module}
                  </span>
                </div>
                <div className="text-lg font-bold">{PATIENT_JOURNEY[activeJourneyIdx].title}</div>
                <p className="text-xs text-slate-300 leading-relaxed">{PATIENT_JOURNEY[activeJourneyIdx].detail}</p>
                <div className="h-1.5 w-full rounded-full bg-slate-800 overflow-hidden">
                  <div
                    className="h-full bg-gradient-to-r from-[#00D084] to-[#22D3EE] transition-all duration-300"
                    style={{ width: `${((activeJourneyIdx + 1) / PATIENT_JOURNEY.length) * 100}%` }}
                  />
                </div>
              </div>
            </div>

            <div className="lg:col-span-7 space-y-2.5">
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
                        ? 'bg-white border-[#00D084] shadow-md'
                        : 'bg-white/75 border-slate-200 hover:bg-white'
                    }`}
                  >
                    <span
                      className={`w-8 h-8 rounded-xl flex items-center justify-center text-xs font-mono font-extrabold shrink-0 ${
                        isActive ? 'bg-[#00D084] text-[#03090C]' : 'bg-slate-200 text-[#080F20]'
                      }`}
                    >
                      {stage.step}
                    </span>
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="text-sm font-bold text-[#080F20]">{stage.title}</span>
                        <span className="text-[11px] font-semibold text-[#2563EB]">{stage.module}</span>
                      </div>
                      <p className="text-xs text-[#475569] mt-1">{stage.detail}</p>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      </section>

      {/* SECTION 4: AI TECHNOLOGY & IMMERSIVE ENERGY SPHERE */}
      <section id="ai-tech" className="py-20 bg-[#03090C] text-white border-y border-slate-800/80">
        <div className="max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-10">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 items-center">
            <div className="lg:col-span-5 flex flex-col items-center">
              <Suspense fallback={<div className="h-56 flex items-center text-xs text-slate-400">Loading 3D Energy Sphere...</div>}>
                <VoiceOrb3DCanvas state={aiPreviewState} size="lg" />
              </Suspense>
              <div className="mt-4 flex flex-wrap justify-center gap-2">
                {(['idle', 'listening', 'processing', 'speaking'] as const).map((st) => (
                  <button
                    key={st}
                    type="button"
                    onClick={() => setAiPreviewState(st)}
                    className={`px-3 py-1.5 rounded-xl text-[11px] font-mono font-bold capitalize transition-colors ${
                      aiPreviewState === st ? 'bg-[#00D084] text-[#03090C]' : 'bg-[#101C26] text-slate-300 hover:text-white'
                    }`}
                  >
                    {st}
                  </button>
                ))}
              </div>
              <p className="mt-2 text-[11px] text-slate-400 text-center max-w-xs">
                State preview only. Live microphone mode inside AI Copilot never fabricates audio energy.
              </p>
            </div>

            <div className="lg:col-span-7 space-y-6">
              <span className="text-[11px] font-mono font-bold uppercase tracking-[0.14em] text-[#22D3EE]">
                AI Technology &amp; Multi-Agent Orchestration
              </span>
              <h2 className="font-display text-2xl sm:text-4xl font-extrabold tracking-tight">
                Multilingual voice orb, computer vision, and clinical oversight.
              </h2>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
                {[
                  {
                    badge: 'Real Web Audio API',
                    title: 'Multilingual Voice Assistant',
                    desc: 'Supports English, Hindi, Telugu, Tamil, and Kannada via Gemini AI services and explicit microphone states.',
                  },
                  {
                    badge: 'Safety Gated',
                    title: 'Medical Computer Vision',
                    desc: 'Dark imaging workstation with zoom/pan and quality checks — routes scans strictly to clinician verification.',
                  },
                  {
                    badge: 'Role Isolated',
                    title: 'Multi-Agent Execution Canvas',
                    desc: 'Specialized agents request explicit user confirmation before writing appointments, prescriptions, or orders.',
                  },
                  {
                    badge: 'Deterministic SOS',
                    title: 'Emergency Fallback Protection',
                    desc: 'Emergency escalation (112/108) runs independently without relying on generative AI uptime.',
                  },
                ].map((c) => (
                  <div key={c.title} className="p-4 rounded-2xl bg-[#101C26] border border-slate-800 space-y-1.5">
                    <span className="inline-block px-2 py-0.5 rounded bg-[#00D084]/15 text-[#00D084] font-mono text-[10px] font-bold">
                      {c.badge}
                    </span>
                    <div className="text-sm font-bold text-white">{c.title}</div>
                    <p className="text-slate-300 leading-relaxed">{c.desc}</p>
                  </div>
                ))}
              </div>

              <div className="flex flex-wrap gap-3">
                <Link to="/assistant" className="px-5 py-3 rounded-2xl bg-[#00D084] hover:bg-[#00b874] text-[#03090C] text-xs font-extrabold inline-flex items-center gap-2">
                  <Bot className="w-4 h-4" /> Open Voice Assistant
                </Link>
                <Link to="/vision" className="px-5 py-3 rounded-2xl bg-[#101C26] hover:bg-[#182937] text-white border border-slate-700 text-xs font-bold inline-flex items-center gap-2">
                  <ScanEye className="w-4 h-4 text-[#22D3EE]" /> Dark Vision Workstation
                </Link>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* SECTION 5: HOSPITAL DISCOVERY PREVIEW */}
      <section id="hospitals-preview" className="py-20 bg-[#F5F7FA] text-[#080F20]">
        <div className="max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-10 space-y-8">
          <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4">
            <div>
              <span className="text-[11px] font-mono font-bold uppercase tracking-[0.14em] text-[#2563EB]">
                Hospital Discovery &amp; Booking
              </span>
              <h2 className="font-display text-2xl sm:text-4xl font-extrabold tracking-tight mt-1">
                Participating Hospitals Across Regions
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
                  className="pl-9 pr-3 py-2 rounded-xl bg-white border border-slate-200 text-xs"
                />
              </div>
              <select
                value={deptFilter}
                onChange={(e) => setDeptFilter(e.target.value)}
                aria-label="Filter department"
                className="px-3 py-2 rounded-xl bg-white border border-slate-200 text-xs font-semibold"
              >
                <option value="All">All Departments</option>
                <option value="Cardiology">Cardiology</option>
                <option value="Emergency">Emergency</option>
                <option value="Neurology">Neurology</option>
              </select>
              <Link to="/hospitals" className="px-4 py-2 rounded-xl bg-[#2563EB] text-white text-xs font-bold">
                Open 40/60 Map Discovery
              </Link>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
            {displayedHospitals.slice(0, 6).map((hosp: any, idx: number) => (
              <div key={hosp.id || idx} className="bg-white rounded-2xl border border-slate-200 p-5 flex flex-col justify-between gap-4 shadow-subtle">
                <div className="space-y-2">
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex items-center gap-2.5">
                      <div className="w-9 h-9 rounded-xl bg-teal-50 text-[#0D9488] flex items-center justify-center shrink-0">
                        <Building2 className="w-4 h-4" />
                      </div>
                      <div>
                        <h3 className="text-sm font-bold text-[#080F20]">{hosp.name}</h3>
                        <p className="text-[11px] text-[#475569]">{hosp.city || hosp.address || 'Participating Facility'}</p>
                      </div>
                    </div>
                    <span className="px-2 py-0.5 rounded-full bg-slate-100 text-[10px] font-bold text-slate-600">
                      {hosp.source === 'LIVE_SEEDED' || hosp.id ? 'Seeded Record' : 'Directory'}
                    </span>
                  </div>
                  <p className="text-xs text-[#475569]">
                    {Array.isArray(hosp.specialties) ? hosp.specialties.slice(0, 3).join(' • ') : hosp.address || 'Inpatient & Emergency Care'}
                  </p>
                </div>

                <div className="flex items-center justify-between pt-3 border-t border-slate-100 text-xs">
                  <span className="text-[11px] font-semibold text-[#0D9488]">
                    {typeof hosp.availableBeds === 'number' ? `${hosp.availableBeds} beds tracked` : 'View specialty desk'}
                  </span>
                  <Link to={hosp.id && String(hosp.id).startsWith('hosp') ? `/hospitals/${hosp.id}` : '/hospitals'} className="inline-flex items-center gap-1 font-bold text-[#2563EB] hover:underline">
                    <Calendar className="w-3.5 h-3.5" />
                    <span>Inspect &amp; Book</span>
                  </Link>
                </div>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* SECTION 6: RESPONSIBLE AI, SECURITY & EVALUATOR CTA */}
      <section id="trust" className="py-20 bg-[#080F20] text-white border-t border-slate-800">
        <div className="max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-10 space-y-12">
          <div className="grid grid-cols-1 md:grid-cols-3 gap-5 text-xs">
            {[
              { icon: <Users className="w-5 h-5 text-[#00D084]" />, title: 'Consent & Role Isolation', desc: 'Firebase Authentication, 15-role RBAC enforcement, and deny-by-default Firestore security rules.' },
              { icon: <ShieldCheck className="w-5 h-5 text-[#22D3EE]" />, title: 'Clinician Oversight First', desc: 'AI triage, report summaries, and medical vision queues never override qualified doctor judgment.' },
              { icon: <Lock className="w-5 h-5 text-[#2563EB]" />, title: 'Zero Unverified Claims', desc: 'Synthetic demo metrics and unvalidated imaging models are explicitly labeled throughout every screen.' },
            ].map((t) => (
              <div key={t.title} className="p-5 rounded-2xl bg-[#101C26] border border-slate-800 space-y-2">
                {t.icon}
                <h3 className="text-sm font-bold text-white">{t.title}</h3>
                <p className="text-slate-300 leading-relaxed">{t.desc}</p>
              </div>
            ))}
          </div>

          <div className="rounded-3xl bg-gradient-to-r from-[#03090C] via-[#101C26] to-[#080F20] border border-[#00D084]/35 p-8 sm:p-12 text-center space-y-5">
            <span className="inline-block px-3 py-1 rounded-full bg-[#00D084]/15 text-[#00D084] text-[11px] font-mono font-bold uppercase tracking-wider">
              Team HEALTH SYNC &bull; Evaluator Walkthrough
            </span>
            <h2 className="font-display text-3xl sm:text-5xl font-extrabold tracking-tight">
              Experience the Connected Healthcare Ecosystem Live.
            </h2>
            <p className="text-xs sm:text-sm text-slate-300 max-w-2xl mx-auto">
              Launch our isolated synthetic patient journey from AI voice triage through diagnostics, pharmacy, and hospital operations in full-screen presentation mode.
            </p>
            <div className="flex flex-wrap justify-center gap-3 pt-2">
              <Link to="/experience" className="px-7 py-3.5 rounded-2xl bg-[#00D084] hover:bg-[#00b874] text-[#03090C] font-extrabold text-sm shadow-[0_0_24px_rgba(0,208,132,0.4)] inline-flex items-center gap-2">
                <Sparkles className="w-4 h-4" />
                <span>Launch Evaluator Demo</span>
              </Link>
              <Link to="/emergency" className="px-6 py-3.5 rounded-2xl bg-[#DC2626] hover:bg-red-700 text-white font-bold text-sm inline-flex items-center gap-2">
                <PhoneCall className="w-4 h-4" />
                <span>Emergency SOS (112/108)</span>
              </Link>
            </div>
          </div>
        </div>
      </section>
    </div>
  );
};
