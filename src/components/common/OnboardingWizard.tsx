import React, { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useApp } from '../../context/AppContext';
import { Language } from '../../types';
import {
  Sparkles,
  Calendar,
  FileCheck2,
  Bot,
  Siren,
  X,
  ArrowRight,
  ArrowLeft,
  Volume2,
  Globe,
  CheckCircle2,
} from 'lucide-react';
import { speakClinicalText, stopClinicalSpeech } from '../../utils/i18n';

const STORAGE_KEY = 'bhc_onboarding_completed_v2';
const REPLAY_EVENT = 'bhc:open-onboarding';

export function triggerOnboardingTour() {
  window.dispatchEvent(new CustomEvent(REPLAY_EVENT));
}

const STEPS: Record<Language, Array<{ title: string; subtitle: string; body: string; ctaLabel: string; route: string }>> = {
  en: [
    {
      title: 'Welcome to Bharat HealthConnect',
      subtitle: 'Step 1 of 5 • Choose Your Preferred Indian Language',
      body: 'Switch seamlessly between English (en-IN), हिन्दी (hi-IN), and తెలుగు (te-IN) with persistent preferences and voice playback support.',
      ctaLabel: 'Open Patient Portal',
      route: '/patient',
    },
    {
      title: 'Hospital Discovery & Zero-Double-Book Appointments',
      subtitle: 'Step 2 of 5 • OPD Booking & Live Queue Tokens',
      body: 'Discover verified hospitals and specialists near you, book an exact slot with atomic conflict protection, and track live OPD queue tokens.',
      ctaLabel: 'Find Doctors',
      route: '/doctors',
    },
    {
      title: 'E-Prescriptions, Pharmacy, Labs & HL7 FHIR R4',
      subtitle: 'Step 3 of 5 • Longitudinal Health Locker',
      body: 'Every doctor consultation, atomic batch-checked pharmacy dispensation, diagnostic lab report, and HL7 FHIR R4 bundle syncs directly to your ABHA record.',
      ctaLabel: 'Open Medical Records',
      route: '/patient/records',
    },
    {
      title: 'Evidence-Based AI Health Copilot & Voice Readout',
      subtitle: 'Step 4 of 5 • Curated WHO / ICMR Guidelines',
      body: 'Ask health questions or explain lab values with units & ranges. Clinical advice never fabricates citations or replaces a licensed doctor.',
      ctaLabel: 'Open AI Copilot',
      route: '/assistant',
    },
    {
      title: 'Zero-Login Emergency SOS (112 / 108)',
      subtitle: 'Step 5 of 5 • Always Accessible on Every Screen',
      body: 'Use the red SOS button at any time without logging in or paying to share GPS location and trigger ambulance dispatch alerts.',
      ctaLabel: 'View SOS Page',
      route: '/emergency',
    },
  ],
  hi: [
    {
      title: 'भारत हेल्थकनेक्ट में आपका स्वागत है',
      subtitle: 'चरण 1 / 5 • अपनी पसंदीदा भाषा चुनें',
      body: 'आप अंग्रेज़ी, हिन्दी और తెలుగు के बीच कभी भी स्विच कर सकते हैं और वॉइस रीडआउट का उपयोग कर सकते हैं।',
      ctaLabel: 'रोगी पोर्टल खोलें',
      route: '/patient',
    },
    {
      title: 'अस्पताल खोज और अपॉइंटमेंट बुकिंग',
      subtitle: 'चरण 2 / 5 • OPD बुकिंग और लाइव कतार',
      body: 'नज़दीकी सत्यापित डॉक्टरों और अस्पतालों से बिना डबल-बुकिंग के स्लॉट बुक करें और लाइव कतार टोकन देखें।',
      ctaLabel: 'डॉक्टर खोजें',
      route: '/doctors',
    },
    {
      title: 'ई-प्रिस्क्रिप्शन, फार्मेसी, लैब और FHIR R4',
      subtitle: 'चरण 3 / 5 • ABHA हेल्थ लॉकर',
      body: 'डॉक्टर का पर्चा, बैच-जांच की गई दवाएं, जांच रिपोर्ट और HL7 FHIR R4 रिकॉर्ड एक जगह सुरक्षित रहते हैं।',
      ctaLabel: 'मेडिकल रिकॉर्ड खोलें',
      route: '/patient/records',
    },
    {
      title: 'WHO / ICMR आधारित AI स्वास्थ्य सहायक',
      subtitle: 'चरण 4 / 5 • प्रमाणित मार्गदर्शन और वॉइस आउटपुट',
      body: 'लक्षणों और लैब रिपोर्ट यूनिट्स को सरल भाषा में समझें। AI कभी दवा प्रिस्क्राइब नहीं करता।',
      ctaLabel: 'AI सहायक खोलें',
      route: '/assistant',
    },
    {
      title: 'तुरंत इमरजेंसी SOS (112 / 108)',
      subtitle: 'चरण 5 / 5 • बिना लॉगिन हर स्क्रीन पर उपलब्ध',
      body: 'आपात स्थिति में लाल SOS बटन दबाएं — बिना किसी भुगतान या लॉगिन के लोकेशन और एम्बुलेंस अलर्ट भेजें।',
      ctaLabel: 'SOS पेज देखें',
      route: '/emergency',
    },
  ],
  te: [
    {
      title: 'భారత్ హెల్త్‌కనెక్ట్‌కు స్వాగతం',
      subtitle: 'దశ 1 / 5 • మీ ఇష్టమైన భాషను ఎంచుకోండి',
      body: 'మీరు ఎప్పుడైనా English, हिन्दी, లేదా తెలుగు భాషలలోకి మారవచ్చు మరియు వాయిస్ రీడ్‌అవుట్ వినవచ్చు.',
      ctaLabel: 'పేషెంట్ పోర్టల్ తెరవండి',
      route: '/patient',
    },
    {
      title: 'ఆసుపత్రి & డాక్టర్ అపాయింట్‌మెంట్ బుకింగ్',
      subtitle: 'దశ 2 / 5 • OPD స్లాట్లు & లైవ్ క్యూ టోకెన్లు',
      body: 'సమీపంలోని ధృవీకరించబడిన డాక్టర్లతో డబుల్-బుకింగ్ లేకుండా స్లాట్ బుక్ చేసి లైవ్ క్యూ టోకెన్ పొందండి.',
      ctaLabel: 'డాక్టర్లను కనుగొనండి',
      route: '/doctors',
    },
    {
      title: 'డిజిటల్ ప్రిస్క్రిప్షన్, ఫార్మసీ, ల్యాబ్ & FHIR R4',
      subtitle: 'దశ 3 / 5 • మీ ABHA హెల్త్ లాకర్',
      body: 'డాక్టర్ ప్రిస్క్రిప్షన్లు, బ్యాచ్ తనిఖీ చేసిన మందులు, ల్యాబ్ రిపోర్టులు మరియు FHIR R4 రికార్డులు ఇక్కడ ఉంటాయి.',
      ctaLabel: 'వైద్య రికార్డులు తెరవండి',
      route: '/patient/records',
    },
    {
      title: 'WHO / ICMR ఆధారిత AI ఆరోగ్య సహాయకుడు',
      subtitle: 'దశ 4 / 5 • వాయిస్ & రిపోర్ట్ వివరణ',
      body: 'ల్యాబ్ విలువలు మరియు లక్షణాలను సులభంగా అర్థం చేసుకోండి. AI మందులను సూచించదు; ఎల్లప్పుడూ డాక్టర్‌ను సంప్రదించండి.',
      ctaLabel: 'AI సహాయకుడిని తెరవండి',
      route: '/assistant',
    },
    {
      title: 'లాగిన్ లేని అత్యవసర SOS (112 / 108)',
      subtitle: 'దశ 5 / 5 • ప్రతి స్క్రీన్‌లో ఎప్పుడూ సిద్ధంగా ఉంటుంది',
      body: 'అత్యవసర పరిస్థితుల్లో ఎరుపు SOS బటన్‌ను నొక్కండి — ఎటువంటి లాగిన్ లేదా చెల్లింపు లేకుండా అంబులెన్స్ సహాయం పొందండి.',
      ctaLabel: 'SOS పేజీ చూడండి',
      route: '/emergency',
    },
  ],
  ta: [],
  kn: [],
};

const STEP_ICONS = [
  <Globe key="globe" className="w-6 h-6 text-teal-600" />,
  <Calendar key="calendar" className="w-6 h-6 text-sky-600" />,
  <FileCheck2 key="filecheck" className="w-6 h-6 text-emerald-600" />,
  <Bot key="bot" className="w-6 h-6 text-indigo-600" />,
  <Siren key="siren" className="w-6 h-6 text-rose-600" />,
];

export const OnboardingWizard: React.FC = () => {
  const { language, setLanguage, isAuthenticated } = useApp();
  const navigate = useNavigate();
  const [open, setOpen] = useState(false);
  const [stepIdx, setStepIdx] = useState(0);

  useEffect(() => {
    const handler = () => {
      setStepIdx(0);
      setOpen(true);
    };
    window.addEventListener(REPLAY_EVENT, handler);
    return () => window.removeEventListener(REPLAY_EVENT, handler);
  }, []);

  useEffect(() => {
    if (!isAuthenticated) return;
    try {
      if (!localStorage.getItem(STORAGE_KEY)) {
        setOpen(true);
      }
    } catch {
      // ignore
    }
  }, [isAuthenticated]);

  if (!open) return null;

  const localizedSteps = STEPS[language]?.length ? STEPS[language] : STEPS.en;
  const activeStep = localizedSteps[stepIdx] || localizedSteps[0];

  const handleClose = () => {
    stopClinicalSpeech();
    try {
      localStorage.setItem(STORAGE_KEY, '1');
    } catch {
      // ignore
    }
    setOpen(false);
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Bharat HealthConnect Onboarding Guide"
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/65 backdrop-blur-xs"
    >
      <div className="bg-white dark:bg-[#071B33] border border-slate-200 dark:border-slate-700 rounded-3xl max-w-lg w-full p-6 shadow-2xl space-y-5">
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="w-11 h-11 rounded-2xl bg-slate-100 dark:bg-slate-800 flex items-center justify-center">
              {STEP_ICONS[stepIdx]}
            </div>
            <div>
              <span className="text-[11px] font-bold uppercase tracking-wider text-teal-600 dark:text-[#22D3EE]">
                {activeStep.subtitle}
              </span>
              <h2 className="text-lg font-extrabold text-slate-900 dark:text-white leading-tight mt-0.5">
                {activeStep.title}
              </h2>
            </div>
          </div>
          <button
            type="button"
            onClick={handleClose}
            aria-label="Close Onboarding Guide"
            className="p-2 rounded-xl text-slate-400 hover:text-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed">{activeStep.body}</p>

        {stepIdx === 0 && (
          <div className="flex flex-wrap gap-2">
            {([
              { code: 'en', label: 'English (en-IN)' },
              { code: 'hi', label: 'हिन्दी (hi-IN)' },
              { code: 'te', label: 'తెలుగు (te-IN)' },
            ] as Array<{ code: Language; label: string }>).map((langOpt) => (
              <button
                key={langOpt.code}
                type="button"
                onClick={() => setLanguage(langOpt.code)}
                className={`px-3 py-1.5 rounded-xl text-xs font-bold border transition-colors ${
                  language === langOpt.code
                    ? 'bg-teal-600 text-white border-teal-700'
                    : 'bg-slate-50 dark:bg-slate-800 text-slate-700 dark:text-slate-200 border-slate-200 dark:border-slate-700'
                }`}
              >
                {langOpt.label}
              </button>
            ))}
          </div>
        )}

        <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-100 dark:border-slate-800">
          <button
            type="button"
            onClick={() => speakClinicalText(`${activeStep.title}. ${activeStep.body}`, language, 1.0)}
            className="px-3 py-1.5 rounded-xl text-xs font-bold bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 flex items-center gap-1.5"
          >
            <Volume2 className="w-3.5 h-3.5 text-teal-600" />
            <span>Read Aloud</span>
          </button>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => {
                handleClose();
                navigate(activeStep.route);
              }}
              className="px-3 py-1.5 rounded-xl text-xs font-semibold text-teal-700 dark:text-[#22D3EE] hover:bg-teal-50 dark:hover:bg-teal-950/50"
            >
              {activeStep.ctaLabel}
            </button>
            {stepIdx > 0 && (
              <button
                type="button"
                onClick={() => setStepIdx((i) => Math.max(0, i - 1))}
                className="px-3 py-1.5 rounded-xl text-xs font-bold bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 flex items-center gap-1"
              >
                <ArrowLeft className="w-3.5 h-3.5" /> Back
              </button>
            )}
            {stepIdx < localizedSteps.length - 1 ? (
              <button
                type="button"
                onClick={() => setStepIdx((i) => Math.min(localizedSteps.length - 1, i + 1))}
                className="px-4 py-1.5 rounded-xl text-xs font-bold bg-teal-600 hover:bg-teal-700 text-white flex items-center gap-1"
              >
                Next <ArrowRight className="w-3.5 h-3.5" />
              </button>
            ) : (
              <button
                type="button"
                onClick={handleClose}
                className="px-4 py-1.5 rounded-xl text-xs font-bold bg-emerald-600 hover:bg-emerald-700 text-white flex items-center gap-1"
              >
                <CheckCircle2 className="w-3.5 h-3.5" /> Finish
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
