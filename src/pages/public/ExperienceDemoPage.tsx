import React, { Suspense, lazy, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Activity,
  ArrowLeft,
  ArrowRight,
  Bot,
  Building2,
  CheckCircle2,
  ChevronRight,
  FileText,
  Maximize2,
  Minimize2,
  RotateCcw,
  ShieldCheck,
  Sparkles,
  Users,
} from 'lucide-react';
import { api } from '../../services/api';
import { ALL_28_DASHBOARDS } from '../../config/dashboardCatalog';

const HospitalTwin3DCanvas = lazy(() =>
  import('../../components/3d/HospitalTwin3DCanvas').then((m) => ({
    default: m.HospitalTwin3DCanvas,
  }))
);

type DemoTab = 'guided' | 'explore' | 'roles' | 'architecture' | 'responsible-ai' | 'status';

interface DemoStep {
  num: number;
  title: string;
  portal: string;
  modeTag: 'ISOLATED SYNTHETIC DEMO' | 'LIVE NON-DESTRUCTIVE API';
  explanation: string;
  actionLabel: string;
  resultNote: string;
}

const DEMO_STEPS: DemoStep[] = [
  {
    num: 1,
    title: 'Synthetic Patient Registration',
    portal: 'Patient Onboarding (Isolated Demo)',
    modeTag: 'ISOLATED SYNTHETIC DEMO',
    explanation: 'Registers a synthetic citizen profile with patient consent toggles while blocking self-assigned clinical/admin roles.',
    actionLabel: 'Register Synthetic Patient',
    resultNote: 'Synthetic Patient ID BHC-PAT-DEMO01 initialized in isolated evaluator memory.',
  },
  {
    num: 2,
    title: 'Multilingual AI Voice Interaction',
    portal: 'Patient • HealthConnect AI',
    modeTag: 'ISOLATED SYNTHETIC DEMO',
    explanation: 'Synthetic citizen speaks or types mild fever and fatigue in Hindi/English. HealthConnect AI gathers duration without autonomous diagnosis.',
    actionLabel: 'Simulate Symptom Intake',
    resultNote: 'Synthetic Intake Logged: Duration 2 days, Severity Mild, Suggested Department: General Medicine / Cardiology screen.',
  },
  {
    num: 3,
    title: 'Participating Hospital Discovery',
    portal: 'Public 40/60 Discovery & Maps',
    modeTag: 'LIVE NON-DESTRUCTIVE API',
    explanation: 'Queries real backend endpoint GET /api/hospital/discover-nearby to retrieve participating facilities around Hyderabad without modifying database state.',
    actionLabel: 'Query Live Hospital API',
    resultNote: 'Live participating facilities loaded from Cloud Firestore / Maps service.',
  },
  {
    num: 4,
    title: 'Appointment Booking Confirmation',
    portal: 'Patient Portal',
    modeTag: 'ISOLATED SYNTHETIC DEMO',
    explanation: 'Reserves an isolated synthetic morning consultation slot while verifying conflict-free scheduling logic.',
    actionLabel: 'Reserve Synthetic Slot',
    resultNote: 'Synthetic Booking BHC-DEMO-408 confirmed for 10:30 AM (Isolated Demo Memory).',
  },
  {
    num: 5,
    title: 'Digital Queue Token Generation',
    portal: 'Reception & Smart Queue',
    modeTag: 'ISOLATED SYNTHETIC DEMO',
    explanation: 'Generates digital queue token OPD-104 displayed simultaneously on patient view and masked public waiting screen.',
    actionLabel: 'Issue Token OPD-104',
    resultNote: 'Token OPD-104 issued • Estimated wait updated on demonstration display.',
  },
  {
    num: 6,
    title: 'Doctor Consultation & Clinical Review',
    portal: 'Doctor Three-Panel Workstation',
    modeTag: 'ISOLATED SYNTHETIC DEMO',
    explanation: 'Clinician reviews consenting synthetic history, allergies (Penicillin alert), and AI insights inside the 3-panel consultation console.',
    actionLabel: 'Mark Chart Reviewed',
    resultNote: 'Clinician Sign-Off Recorded: Allergies checked, physical vitals correlated.',
  },
  {
    num: 7,
    title: 'Diagnostic Test Request Created',
    portal: 'Doctor → Diagnostic Lab',
    modeTag: 'ISOLATED SYNTHETIC DEMO',
    explanation: 'Clinician orders Complete Blood Count & Fasting Lipid Panel directly into the connected laboratory Kanban queue.',
    actionLabel: 'Send Synthetic Lab Order',
    resultNote: 'Lab Requisition LAB-DEMO-92 created • Assigned to Test Requested column.',
  },
  {
    num: 8,
    title: 'Laboratory Sample Tracking',
    portal: 'Diagnostic Laboratory Kanban',
    modeTag: 'ISOLATED SYNTHETIC DEMO',
    explanation: 'Sample moves across Sample Collected and Testing in Progress with barcoded chain-of-custody.',
    actionLabel: 'Advance Sample Stage',
    resultNote: 'Barcode SMPL-992 tracked cleanly into Testing in Progress.',
  },
  {
    num: 9,
    title: 'Synthetic Report Verification',
    portal: 'Diagnostic Lab Verification',
    modeTag: 'ISOLATED SYNTHETIC DEMO',
    explanation: 'Lab verifies analyte ranges and publishes synthetic PDF report to authorized doctor & patient portals.',
    actionLabel: 'Publish Synthetic PDF Report',
    resultNote: 'Report Status: AVAILABLE_TO_PATIENT (Synthetic Reference Range Panel).',
  },
  {
    num: 10,
    title: 'Doctor-Reviewed Demonstration Prescription',
    portal: 'Doctor e-Rx Editor',
    modeTag: 'ISOLATED SYNTHETIC DEMO',
    explanation: 'Doctor issues signed demonstration prescription synced to participating pharmacy fulfilment.',
    actionLabel: 'Sign Demo Prescription',
    resultNote: 'Synthetic e-Rx RX-DEMO-71 signed with MCI verification tag.',
  },
  {
    num: 11,
    title: 'Pharmacy QR & Batch Verification',
    portal: 'Smart Pharmacy Scanner',
    modeTag: 'ISOLATED SYNTHETIC DEMO',
    explanation: 'Pharmacist scans batch QR/barcode to validate expiry and prescription eligibility.',
    actionLabel: 'Verify Batch QR',
    resultNote: 'Batch #BN-2027-A verified non-expired & non-recalled.',
  },
  {
    num: 12,
    title: 'Prescription Fulfilment & Offline Receipt',
    portal: 'Pharmacy POS Checkout',
    modeTag: 'ISOLATED SYNTHETIC DEMO',
    explanation: 'Completes demonstration counter checkout and generates offline cash/UPI receipt (no Razorpay).',
    actionLabel: 'Confirm Fulfilment',
    resultNote: 'Prescription RX-DEMO-71 marked fulfilled with offline bill receipt.',
  },
  {
    num: 13,
    title: 'Atomic Inventory Stock Deduction',
    portal: 'Pharmacy Inventory Ledger',
    modeTag: 'ISOLATED SYNTHETIC DEMO',
    explanation: 'Deducts dispensed quantity inside isolated evaluator state and checks low-stock threshold.',
    actionLabel: 'Update Demo Stock',
    resultNote: 'Isolated Demo Stock Updated: 120 units → 118 units (Zero real inventory touched).',
  },
  {
    num: 14,
    title: 'Supplier Reorder Purchase Request',
    portal: 'Medical Supplier Procurement',
    modeTag: 'ISOLATED SYNTHETIC DEMO',
    explanation: 'Triggers synthetic replenishment PO to wholesale supplier after low-stock threshold alert.',
    actionLabel: 'Create Synthetic PO',
    resultNote: 'Synthetic Purchase Order PO-DEMO-304 queued for supplier approval.',
  },
  {
    num: 15,
    title: 'Patient Notification Delivery',
    portal: 'Patient Notifications',
    modeTag: 'ISOLATED SYNTHETIC DEMO',
    explanation: 'Sends structured update for verified diagnostic report and medication pickup inside evaluator session.',
    actionLabel: 'Dispatch Demo Notice',
    resultNote: 'Synthetic Notification Delivered: Lab report ready & pharmacy order dispensed.',
  },
  {
    num: 16,
    title: 'Hospital Command Center Telemetry',
    portal: 'Hospital Admin Operations',
    modeTag: 'ISOLATED SYNTHETIC DEMO',
    explanation: 'Reflects completed synthetic consultation, queue closure, and stock turnover in the hospital command center.',
    actionLabel: 'Complete 16-Step Cycle',
    resultNote: 'Full 16-stage connected healthcare cycle completed cleanly in isolated evaluator sandbox.',
  },
];

export const ExperienceDemoPage: React.FC = () => {
  const [tab, setTab] = useState<DemoTab>('guided');
  const [currentStepIdx, setCurrentStepIdx] = useState(0);
  const [completedSteps, setCompletedSteps] = useState<Record<number, string>>({});
  const [presentationMode, setPresentationMode] = useState(false);
  const [runningStep, setRunningStep] = useState(false);
  const [demoStock, setDemoStock] = useState(120);

  const activeStep = DEMO_STEPS[currentStepIdx];

  const handleResetDemo = () => {
    setCurrentStepIdx(0);
    setCompletedSteps({});
    setDemoStock(120);
  };

  const handleExecuteStep = async (step: DemoStep) => {
    setRunningStep(true);
    try {
      let note = step.resultNote;
      if (step.num === 3) {
        try {
          const res: any = await api.get('/hospital/discover-nearby?lat=17.4241&lng=78.4125&type=HOSPITAL');
          if (res.success && Array.isArray(res.facilities)) {
            const top = res.facilities.slice(0, 3).map((f: any) => f.name).join(', ');
            note = `Live API HTTP 200: Discovered ${res.facilities.length} facilities (${top}).`;
          }
        } catch {
          note = 'Live API unreachable offline — synthetic facility list shown.';
        }
      } else if (step.num === 13) {
        setDemoStock((s) => (s === 120 ? 118 : s));
      }
      setCompletedSteps((prev) => ({ ...prev, [step.num]: note }));
    } finally {
      setRunningStep(false);
    }
  };

  const progressPct = Math.round(((currentStepIdx + 1) / DEMO_STEPS.length) * 100);

  return (
    <div
      className={
        presentationMode
          ? 'fixed inset-0 z-50 bg-[#020617] text-white overflow-y-auto p-6 sm:p-10 space-y-6'
          : 'max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-10 py-10 space-y-8'
      }
    >
      {/* Top Evaluator Header */}
      <div className="rounded-3xl bg-gradient-to-br from-[#020617] via-[#071B33] to-[#0b334b] text-white p-6 sm:p-8 border border-cyan-500/25 shadow-2xl space-y-5">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="space-y-2">
            <div className="flex flex-wrap items-center gap-2">
              <span className="px-3 py-1 rounded-full bg-[#0D9488]/25 border border-[#22D3EE]/35 text-[#CCFBF1] text-[11px] font-bold uppercase tracking-wider">
                Evaluator Experience Route &bull; Team HEALTH SYNC
              </span>
              <span className="px-2.5 py-1 rounded-full bg-amber-500/20 text-amber-200 border border-amber-400/30 text-[10px] font-bold">
                Isolated Synthetic Patient Journey (Zero Real PHI Touched)
              </span>
            </div>
            <h1 className="font-display text-2xl sm:text-4xl font-extrabold tracking-tight">
              Bharat HealthConnect Interactive Walkthrough
            </h1>
            <p className="text-xs sm:text-sm text-slate-300 max-w-3xl">
              Step through all 16 interconnected stages, inspect live API endpoints vs. isolated synthetic steps, explore our 3D digital twin, and review Responsible AI safeguards.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5 shrink-0">
            <button
              type="button"
              onClick={() => setPresentationMode((p) => !p)}
              className="px-4 py-2.5 rounded-xl bg-white/10 hover:bg-white/20 border border-white/20 text-xs font-bold inline-flex items-center gap-1.5"
            >
              {presentationMode ? <Minimize2 className="w-4 h-4" /> : <Maximize2 className="w-4 h-4" />}
              <span>{presentationMode ? 'Exit Demonstration' : 'Presentation Mode'}</span>
            </button>
            <button
              type="button"
              onClick={handleResetDemo}
              className="px-4 py-2.5 rounded-xl bg-rose-600/90 hover:bg-rose-700 text-white text-xs font-bold inline-flex items-center gap-1.5"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>Reset Demo</span>
            </button>
          </div>
        </div>

        {/* Evaluator Section Navigation */}
        <div className="flex flex-wrap gap-2 pt-2 border-t border-white/10 text-xs">
          {[
            { id: 'guided', label: 'Start Guided Demo (16 Steps)' },
            { id: 'explore', label: 'Explore Modules' },
            { id: 'roles', label: 'Role-Based Demonstration' },
            { id: 'architecture', label: 'Project Architecture & 3D Twin' },
            { id: 'responsible-ai', label: 'Responsible AI Overview' },
            { id: 'status', label: 'Feature Implementation Status' },
          ].map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => setTab(item.id as DemoTab)}
              className={`px-3.5 py-2 rounded-xl font-bold transition-colors ${
                tab === item.id ? 'bg-[#0D9488] text-white shadow-sm' : 'bg-white/10 text-slate-200 hover:bg-white/20'
              }`}
            >
              {item.label}
            </button>
          ))}
        </div>
      </div>

      {/* TAB 1: GUIDED 12-STEP DEMO */}
      {tab === 'guided' && (
        <div className="space-y-6">
          {/* Progress Bar + Prev/Next */}
          <div className={`rounded-2xl border p-4 flex flex-wrap items-center justify-between gap-4 ${presentationMode ? 'bg-[#071B33] border-slate-700' : 'bg-white dark:bg-[#071B33] border-slate-200 dark:border-slate-800'}`}>
            <div className="flex-1 min-w-[220px] space-y-1.5">
              <div className="flex items-center justify-between text-xs font-bold">
                <span>Step {activeStep.num} of {DEMO_STEPS.length}: {activeStep.title}</span>
                <span className="text-[#0D9488] dark:text-[#22D3EE]">{progressPct}%</span>
              </div>
              <div className="h-2 rounded-full bg-slate-200 dark:bg-slate-800 overflow-hidden">
                <div className="h-full bg-gradient-to-r from-[#0D9488] to-[#22D3EE] transition-all duration-300" style={{ width: `${progressPct}%` }} />
              </div>
            </div>

            <div className="flex items-center gap-2 text-xs">
              <button
                type="button"
                disabled={currentStepIdx === 0}
                onClick={() => setCurrentStepIdx((i) => Math.max(0, i - 1))}
                className="px-3.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 font-bold disabled:opacity-40 inline-flex items-center gap-1"
              >
                <ArrowLeft className="w-3.5 h-3.5" /> Previous
              </button>
              <button
                type="button"
                disabled={currentStepIdx === DEMO_STEPS.length - 1}
                onClick={() => setCurrentStepIdx((i) => Math.min(DEMO_STEPS.length - 1, i + 1))}
                className="px-4 py-2 rounded-xl bg-[#0D9488] text-white font-bold disabled:opacity-40 inline-flex items-center gap-1"
              >
                Next <ArrowRight className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
            {/* Step List Index */}
            <div className={`lg:col-span-5 rounded-2xl border p-4 space-y-2 max-h-[540px] overflow-y-auto ${presentationMode ? 'bg-[#071B33] border-slate-800' : 'bg-white dark:bg-[#071B33] border-slate-200 dark:border-slate-800'}`}>
              {DEMO_STEPS.map((s, idx) => {
                const active = idx === currentStepIdx;
                const done = Boolean(completedSteps[s.num]);
                return (
                  <button
                    key={s.num}
                    type="button"
                    onClick={() => setCurrentStepIdx(idx)}
                    className={`w-full text-left p-3 rounded-xl border text-xs flex items-center justify-between gap-2 transition-all ${
                      active
                        ? 'bg-[#0D9488]/15 border-[#0D9488] font-bold'
                        : 'border-slate-200/70 dark:border-slate-800 hover:border-slate-400'
                    }`}
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <span className={`w-6 h-6 rounded-lg flex items-center justify-center text-[11px] font-extrabold shrink-0 ${done ? 'bg-[#16A34A] text-white' : active ? 'bg-[#0D9488] text-white' : 'bg-slate-200 dark:bg-slate-800 text-slate-600 dark:text-slate-300'}`}>
                        {done ? '✓' : s.num}
                      </span>
                      <span className="truncate">{s.title}</span>
                    </div>
                    <ChevronRight className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                  </button>
                );
              })}
            </div>

            {/* Active Step Stage */}
            <div className={`lg:col-span-7 rounded-2xl border p-6 space-y-5 ${presentationMode ? 'bg-[#071B33] border-slate-700' : 'bg-white dark:bg-[#071B33] border-slate-200 dark:border-slate-800 shadow-card'}`}>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-xs font-bold text-[#0D9488] dark:text-[#22D3EE] uppercase tracking-wider">
                  {activeStep.portal}
                </span>
                <span className={`px-2.5 py-0.5 rounded-full text-[10px] font-bold ${activeStep.modeTag.includes('LIVE') ? 'bg-emerald-100 text-emerald-900' : 'bg-amber-100 text-amber-900'}`}>
                  {activeStep.modeTag}
                </span>
              </div>

              <h2 className="font-display text-xl sm:text-2xl font-extrabold">{activeStep.title}</h2>
              <p className="text-xs sm:text-sm opacity-85 leading-relaxed">{activeStep.explanation}</p>

              <div className="p-4 rounded-xl bg-slate-950/80 text-slate-200 border border-slate-800 text-xs space-y-1.5">
                <div className="text-[10px] font-bold uppercase tracking-wider text-[#22D3EE]">
                  Isolated Synthetic Sandbox Telemetry
                </div>
                <div>Synthetic Patient: <strong>Rohan Deshmukh (Demo-Only ID)</strong> &bull; Demo Stock Counter: <strong>{demoStock} units</strong></div>
              </div>

              <div className="flex flex-wrap items-center gap-3">
                <button
                  type="button"
                  disabled={runningStep}
                  onClick={() => handleExecuteStep(activeStep)}
                  className="px-5 py-2.5 rounded-xl bg-[#0D9488] hover:bg-[#0F766E] text-white text-xs font-bold inline-flex items-center gap-2 shadow-sm"
                >
                  <Sparkles className="w-4 h-4" />
                  <span>{runningStep ? 'Executing...' : activeStep.actionLabel}</span>
                </button>
                {currentStepIdx < DEMO_STEPS.length - 1 && (
                  <button
                    type="button"
                    onClick={() => setCurrentStepIdx((i) => i + 1)}
                    className="px-4 py-2.5 rounded-xl border border-slate-300 dark:border-slate-600 text-xs font-bold"
                  >
                    Advance to Next Stage →
                  </button>
                )}
              </div>

              {completedSteps[activeStep.num] && (
                <div className="p-4 rounded-xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800 text-xs text-emerald-950 dark:text-emerald-100 flex items-start gap-2.5">
                  <CheckCircle2 className="w-4 h-4 text-[#16A34A] shrink-0 mt-0.5" />
                  <div>
                    <div className="font-bold">Step Completed</div>
                    <p className="mt-0.5">{completedSteps[activeStep.num]}</p>
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* TAB 2: EXPLORE INDEPENDENTLY */}
      {tab === 'explore' && (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {[
            { title: 'Hospital & Map Discovery', path: '/hospitals', badge: 'Live API + Maps', icon: <Building2 className="w-5 h-5 text-[#0D9488]" />, desc: 'Search registered hospitals, filter specialties, and open facility pages.' },
            { title: 'HealthConnect AI Copilot', path: '/assistant', badge: 'Live Multi-Agent AI', icon: <Bot className="w-5 h-5 text-[#22D3EE]" />, desc: 'Test multilingual symptom triage, report range explanation, and human confirmation cards.' },
            { title: 'Medical Computer Vision', path: '/vision', badge: 'Safety Gated', icon: <FileText className="w-5 h-5 text-[#2563EB]" />, desc: 'Inspect image quality gating, zoom/pan viewer, and clinician review workflow.' },
            { title: 'Public Emergency SOS', path: '/emergency', badge: 'Zero Login', icon: <Activity className="w-5 h-5 text-[#DC2626]" />, desc: 'Inspect GPS capture, synthetic ambulance dispatch alerts, and 112/108 fallback.' },
            { title: 'Role Switcher & All 28 Portals', path: '/roles', badge: '28 Dashboards', icon: <Users className="w-5 h-5 text-[#16A34A]" />, desc: 'Jump into any clinical, pharmacy, lab, or administrative dashboard.' },
            { title: 'Authenticated Sign-In', path: '/login', badge: 'Firebase Auth', icon: <ShieldCheck className="w-5 h-5 text-[#D97706]" />, desc: 'Sign in with seeded demo role accounts (Demo@1234) backed by Cloud Firestore.' },
          ].map((c) => (
            <Link key={c.path} to={c.path} className="p-5 rounded-2xl bg-white dark:bg-[#071B33] border border-slate-200 dark:border-slate-800 hover:border-[#0D9488] shadow-card space-y-2 transition-all">
              <div className="flex items-center justify-between">
                {c.icon}
                <span className="px-2 py-0.5 rounded-full bg-slate-100 dark:bg-slate-800 text-[10px] font-bold">{c.badge}</span>
              </div>
              <h3 className="text-sm font-bold text-[#071B33] dark:text-white">{c.title}</h3>
              <p className="text-xs text-slate-500 dark:text-slate-300">{c.desc}</p>
            </Link>
          ))}
        </div>
      )}

      {/* TAB 3: ROLE-BASED DEMONSTRATION */}
      {tab === 'roles' && (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 text-xs">
          {ALL_28_DASHBOARDS.slice(0, 12).map((d) => (
            <Link key={d.id} to={d.path} className="p-4 rounded-2xl bg-white dark:bg-[#071B33] border border-slate-200 dark:border-slate-800 hover:border-[#0D9488] space-y-1.5">
              <div className="flex items-center justify-between">
                <span className="text-[10px] font-bold text-[#0D9488] dark:text-[#22D3EE]">#{d.id} {d.category}</span>
                <span className="text-[10px] text-slate-400">{d.roles[0]}</span>
              </div>
              <div className="font-bold text-[#071B33] dark:text-white">{d.title}</div>
              <p className="text-[11px] text-slate-500 line-clamp-2">{d.summary}</p>
            </Link>
          ))}
        </div>
      )}

      {/* TAB 4: PROJECT ARCHITECTURE & 3D TWIN */}
      {tab === 'architecture' && (
        <div id="architecture" className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <div className="lg:col-span-7">
            <Suspense fallback={<div className="h-72 rounded-2xl bg-[#020617] flex items-center justify-center text-xs text-slate-400">Loading 3D Digital Twin...</div>}>
              <HospitalTwin3DCanvas initialMode="hospital" />
            </Suspense>
          </div>
          <div className="lg:col-span-5 bg-white dark:bg-[#071B33] rounded-2xl border border-slate-200 dark:border-slate-800 p-5 space-y-3 text-xs">
            <h2 className="text-base font-bold text-[#071B33] dark:text-white">Full-Stack Architecture Layers</h2>
            <ul className="space-y-2 text-slate-600 dark:text-slate-300">
              <li><strong>Frontend:</strong> React 19, TypeScript, Tailwind CSS, Framer Motion, GSAP, Recharts &amp; lazy Three.js/R3F 3D canvases with reduced-motion fallbacks.</li>
              <li><strong>Backend &amp; Persistence:</strong> Node.js / Express serverless API connected to Firebase Auth &amp; named Cloud Firestore database (`ai-studio-e558d172-4a1d-4adc-b601-616d44a2dcdb`).</li>
              <li><strong>AI Gateway:</strong> Gemini primary + OpenAI/Anthropic/Groq fallbacks with strict PHI boundary enforcement (`allowPhiFallbackTransfer = false`).</li>
              <li><strong>Offline Billing Only:</strong> Verified offline cash/POS/TPA invoice ledger with zero Razorpay or card checkout gateway.</li>
            </ul>
          </div>
        </div>
      )}

      {/* TAB 5: RESPONSIBLE AI */}
      {tab === 'responsible-ai' && (
        <div id="responsible-ai" className="grid grid-cols-1 md:grid-cols-3 gap-4 text-xs">
          {[
            { title: 'Clinical Non-Autonomy', desc: 'AI does not issue autonomous diagnoses or prescriptions; doctor sign-off gates medical decisions and vision reviews.' },
            { title: 'Deterministic Emergency Dispatch', desc: 'Emergency SOS (112/108) operates independently of AI provider uptime using atomic Firestore assignment locks.' },
            { title: 'Live vs. Simulated Transparency', desc: 'All demonstration datasets, synthetic ambulance fleets, and unvalidated imaging states are explicitly labeled.' },
          ].map((r) => (
            <div key={r.title} className="p-5 rounded-2xl bg-white dark:bg-[#071B33] border border-slate-200 dark:border-slate-800 space-y-2">
              <ShieldCheck className="w-5 h-5 text-[#0D9488]" />
              <div className="font-bold text-sm text-[#071B33] dark:text-white">{r.title}</div>
              <p className="text-slate-500 dark:text-slate-300 leading-relaxed">{r.desc}</p>
            </div>
          ))}
        </div>
      )}

      {/* TAB 6: FEATURE IMPLEMENTATION STATUS */}
      {tab === 'status' && (
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4 text-xs">
          {[
            { label: 'Live Functionality', items: 'Cloud Firestore Auth & Login, 28 Dashboard Routes, Multi-Provider AI Gateway (Gemini/OpenAI/Anthropic/Groq), SearchApi.io, Google Routes API v2, Atomic Bed/Pharmacy/Lab Backend APIs.' },
            { label: 'Isolated Simulated Demo', items: 'Pre-seeded synthetic hospitals, patients, and ambulance fleet telemetry labeled for evaluator walkthroughs and zero-risk clinical testing.' },
            { label: 'External Approval / Clinical Validation Needed', items: 'Google Cloud Billing for Geocoding API, live 108 EMRI partner dispatch, ABDM/NHCX sandbox keys, SMS/SMTP keys, and clinically approved vision model weights.' },
          ].map((col) => (
            <div key={col.label} className="p-5 rounded-2xl bg-white dark:bg-[#071B33] border border-slate-200 dark:border-slate-800 space-y-2">
              <div className="font-bold text-sm text-[#0D9488] dark:text-[#22D3EE]">{col.label}</div>
              <p className="text-slate-600 dark:text-slate-300 leading-relaxed">{col.items}</p>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};
