import i18next from 'i18next';
import { initReactI18next } from 'react-i18next';
import { Language } from '../types';

export const SPEECH_LANG_MAP: Record<Language, string> = {
  en: 'en-IN',
  hi: 'hi-IN',
  te: 'te-IN',
  ta: 'ta-IN',
  kn: 'kn-IN',
};

export const UI_TRANSLATIONS: Record<Language, Record<string, string>> = {
  en: {
    tagline: 'One Nation. One Healthcare Ecosystem.',
    hospitals: 'Hospitals',
    doctors: 'Doctors',
    diagnostics: 'Diagnostics',
    pharmacy: 'Pharmacy',
    emergency: 'Emergency SOS (108/112)',
    emergencyShort: 'SOS',
    aiAssistant: 'AI Assistant',
    search: 'Search...',
    signIn: 'Sign In',
    signOut: 'Sign Out',
    findDoctors: 'Find Doctors',
    telemedicine: 'Telemedicine',
    hospitalWingMenu: 'Hospital Wing Menu',
    patientDashboard: 'Patient Health Command',
    aiCopilot: 'AI Multi-Agent Copilot',
    myAppointments: 'My Appointments',
    liveQueueTokens: 'Live Queue Tokens',
    medicalRecords: 'Medical Records',
    aiReportAnalyzer: 'AI Report Analyzer',
    upcomingAppointments: 'Upcoming Appointments',
    bookAppointment: 'Book Appointment',
    quickActions: 'Quick Care Actions',
    loginHeading: 'Sign in to Bharat HealthConnect',
    emailOrPhone: 'Email or Phone Number',
    passwordLabel: 'Password',
    listenSummary: 'Listen',
    stopSpeaking: 'Stop Audio',
    speechUnsupported: 'Speech output is not supported in this browser.',
    guideTour: 'Guide Tour',
    drugNameNotice: 'Medicine names are shown in standard clinical English for dispensing safety.',
    upcomingConsultations: 'Upcoming Consultations',
    allAppointments: 'All Appointments',
    completedTab: 'Completed',
    cancelledTab: 'Cancelled & Refunded',
    myDiagnosticReports: 'My Diagnostic Reports',
    searchReports: 'Search reports by test name, laboratory name...',
    doctorDirectoryTitle: 'Specialist Doctor Directory & Symptom Search',
    askAiTriage: 'Ask AI Symptom Triage',
    hospitalDiscoveryTitle: 'Hospital Discovery & Facility Locator',
    needEmergencyHelp: 'Need Immediate Emergency Help?',
    dial112: 'DIAL 112',
    dial108: 'DIAL 108',
    instantSosAlert: 'Instant Ambulance SOS Alert',
    abhaLockerTitle: 'Unified Personal Health Record (ABHA Locker)',
    voiceFallbackNotice: 'Native speech voice pack for this language is not installed on this browser/OS; showing on-screen text guidance.',
  },
  hi: {
    tagline: 'एक राष्ट्र. एक स्वास्थ्य तंत्र.',
    hospitals: 'अस्पताल',
    doctors: 'डॉक्टर',
    diagnostics: 'जांच केंद्र',
    pharmacy: 'फार्मेसी',
    emergency: 'आपातकालीन SOS (108/112)',
    emergencyShort: 'SOS',
    aiAssistant: 'AI सहायक',
    search: 'खोजें...',
    signIn: 'लॉगिन करें',
    signOut: 'लॉगआउट',
    findDoctors: 'डॉक्टर खोजें',
    telemedicine: 'टेलीमेडिसिन',
    hospitalWingMenu: 'अस्पताल मेनू',
    patientDashboard: 'रोगी स्वास्थ्य डैशबोर्ड',
    aiCopilot: 'AI स्वास्थ्य सहायक',
    myAppointments: 'मेरी अपॉइंटमेंट्स',
    liveQueueTokens: 'लाइव कतार टोकन',
    medicalRecords: 'मेडिकल रिकॉर्ड',
    aiReportAnalyzer: 'AI रिपोर्ट विश्लेषक',
    upcomingAppointments: 'आगामी अपॉइंटमेंट्स',
    bookAppointment: 'अपॉइंटमेंट बुक करें',
    quickActions: 'त्वरित स्वास्थ्य सेवाएं',
    loginHeading: 'भारत हेल्थकनेक्ट में साइन इन करें',
    emailOrPhone: 'ईमेल या फ़ोन नंबर',
    passwordLabel: 'पासवर्ड',
    listenSummary: 'सुनें',
    stopSpeaking: 'रोकें',
    speechUnsupported: 'इस ब्राउज़र में वॉइस प्लेबैक उपलब्ध नहीं है।',
    guideTour: 'गाइड टूर',
    drugNameNotice: 'दवाओं के नाम सुरक्षित वितरण के लिए मानक अंग्रेज़ी में दिखाए जाते हैं।',
    upcomingConsultations: 'आगामी परामर्श',
    allAppointments: 'सभी अपॉइंटमेंट्स',
    completedTab: 'पूर्ण',
    cancelledTab: 'रद्द और रिफंड',
    myDiagnosticReports: 'मेरी जांच रिपोर्ट्स',
    searchReports: 'जांच या लैब के नाम से खोजें...',
    doctorDirectoryTitle: 'विशेषज्ञ डॉक्टर निर्देशिका और लक्षण खोज',
    askAiTriage: 'AI लक्षण सहायता पूछें',
    hospitalDiscoveryTitle: 'अस्पताल खोज और सुविधा लोकेटर',
    needEmergencyHelp: 'क्या आपको तुरंत आपातकालीन सहायता चाहिए?',
    dial112: '112 डायल करें',
    dial108: '108 डायल करें',
    instantSosAlert: 'तत्काल एम्बुलेंस SOS अलर्ट',
    abhaLockerTitle: 'एकीकृत व्यक्तिगत स्वास्थ्य रिकॉर्ड (ABHA लॉकर)',
    voiceFallbackNotice: 'इस डिवाइस पर हिन्दी वॉइस पैक उपलब्ध नहीं है; स्क्रीन पर हिन्दी मार्गदर्शन दिखाया जा रहा है।',
  },
  te: {
    tagline: 'ఒక దేశం. ఒకే ఆరోగ్య వ్యవస్థ.',
    hospitals: 'ఆసుపత్రులు',
    doctors: 'వైద్యులు',
    diagnostics: 'ల్యాబ్ పరీక్షలు',
    pharmacy: 'ఫార్మసీ',
    emergency: 'అత్యవసర SOS (108/112)',
    emergencyShort: 'SOS',
    aiAssistant: 'AI సహాయకుడు',
    search: 'వెతకండి...',
    signIn: 'లాగిన్',
    signOut: 'లాగౌట్',
    findDoctors: 'డాక్టర్లను కనుగొనండి',
    telemedicine: 'టెలిమెడిసిన్',
    hospitalWingMenu: 'ఆసుపత్రి మెనూ',
    patientDashboard: 'రోగి ఆరోగ్య డ్యాష్‌బోర్డ్',
    aiCopilot: 'AI ఆరోగ్య సహాయకుడు',
    myAppointments: 'నా అపాయింట్‌మెంట్లు',
    liveQueueTokens: 'లైవ్ క్యూ టోకెన్లు',
    medicalRecords: 'వైద్య రికార్డులు',
    aiReportAnalyzer: 'AI రిపోర్ట్ విశ్లేషణ',
    upcomingAppointments: 'రాబోయే అపాయింట్‌మెంట్లు',
    bookAppointment: 'అపాయింట్‌మెంట్ బుక్ చేయండి',
    quickActions: 'త్వరిత ఆరోగ్య సేవలు',
    loginHeading: 'భారత్ హెల్త్‌కనెక్ట్‌లోకి సైన్ ఇన్ చేయండి',
    emailOrPhone: 'ఈమెయిల్ లేదా ఫోన్ నంబర్',
    passwordLabel: 'పాస్‌వర్డ్',
    listenSummary: 'వినండి',
    stopSpeaking: 'ఆపండి',
    speechUnsupported: 'ఈ బ్రౌజర్‌లో వాయిస్ ప్లేబ్యాక్ అందుబాటులో లేదు.',
    guideTour: 'గైడ్ టూర్',
    drugNameNotice: 'మందుల పేర్లు సురక్షిత పంపిణీ కోసం ప్రామాణిక ఆంగ్లంలో చూపబడతాయి.',
    upcomingConsultations: 'రాబోయే కన్సల్టేషన్లు',
    allAppointments: 'అన్ని అపాయింట్‌మెంట్లు',
    completedTab: 'పూర్తయినవి',
    cancelledTab: 'రద్దు చేయబడినవి',
    myDiagnosticReports: 'నా డయాగ్నోస్టిక్ రిపోర్టులు',
    searchReports: 'పరీక్ష లేదా ల్యాబ్ పేరుతో వెతకండి...',
    doctorDirectoryTitle: 'స్పెషలిస్ట్ డాక్టర్లు & లక్షణాల శోధన',
    askAiTriage: 'AI లక్షణ సహాయం అడగండి',
    hospitalDiscoveryTitle: 'ఆసుపత్రుల శోధన & లొకేటర్',
    needEmergencyHelp: 'మీకు తక్షణ అత్యవసర సహాయం అవసరమా?',
    dial112: '112 డయల్ చేయండి',
    dial108: '108 డయల్ చేయండి',
    instantSosAlert: 'తక్షణ అంబులెన్స్ SOS అలర్ట్',
    abhaLockerTitle: 'వ్యక్తిగత ఆరోగ్య రికార్డు (ABHA లాకర్)',
    voiceFallbackNotice: 'ఈ పరికరంలో తెలుగు వాయిస్ ప్యాక్ అందుబాటులో లేదు; తెలుగు టెక్స్ట్ మార్గదర్శనం చూపబడుతోంది.',
  },
  ta: {
    tagline: 'ஒரே நாடு. ஒரே சுகாதார அமைப்பு.',
    hospitals: 'மருத்துவமனைகள்',
    doctors: 'மருத்துவர்கள்',
    diagnostics: 'ஆய்வகங்கள்',
    pharmacy: 'மருந்தகம்',
    emergency: 'அவசர SOS (108/112)',
    emergencyShort: 'SOS',
    aiAssistant: 'AI உதவியாளர்',
    search: 'தேடு...',
    signIn: 'உள்நுழைக',
    signOut: 'வெளியேறு',
    findDoctors: 'மருத்துவர்களைத் தேடு',
    telemedicine: 'தொலைமருத்துவம்',
    hospitalWingMenu: 'மருத்துவமனை மெனு',
    patientDashboard: 'நோயாளர் முகப்பு',
    aiCopilot: 'AI உதவியாளர்',
    myAppointments: 'என் சந்திப்புகள்',
    liveQueueTokens: 'நேரடி வரிசை எண்',
    medicalRecords: 'மருத்துவ பதிவுகள்',
    aiReportAnalyzer: 'AI அறிக்கை பகுப்பாய்வு',
    upcomingAppointments: 'வரவிருக்கும் சந்திப்புகள்',
    bookAppointment: 'சந்திப்பு முன்பதிவு',
    quickActions: 'விரைவு சேவைகள்',
    loginHeading: 'பாரத் ஹெல்த்கனெக்டில் உள்நுழையவும்',
    emailOrPhone: 'மின்னஞ்சல் அல்லது தொலைபேசி',
    passwordLabel: 'கடவுச்சொல்',
    listenSummary: 'கேள்',
    stopSpeaking: 'நிறுத்து',
    speechUnsupported: 'இந்த உலாவியில் குரல் வசதி இல்லை.',
    guideTour: 'வழிகாட்டி',
    drugNameNotice: 'மருந்துப் பெயர்கள் பாதுகாப்புக்காக ஆங்கிலத்தில் காட்டப்படுகின்றன.',
  },
  kn: {
    tagline: 'ಒಂದು ರಾಷ್ಟ್ರ. ಒಂದು ಆರೋಗ್ಯ ವ್ಯವಸ್ಥೆ.',
    hospitals: 'ಆಸ್ಪತ್ರೆಗಳು',
    doctors: 'ವೈದ್ಯರು',
    diagnostics: 'ಪ್ರಯೋಗಾಲಯಗಳು',
    pharmacy: 'ಫಾರ್ಮಸಿ',
    emergency: 'ತುರ್ತು SOS (108/112)',
    emergencyShort: 'SOS',
    aiAssistant: 'AI ಸಹಾಯಕ',
    search: 'ಹುಡುಕಿ...',
    signIn: 'ಸೈನ್ ಇನ್',
    signOut: 'ಸೈನ್ ಔಟ್',
    findDoctors: 'ವೈದ್ಯರನ್ನು ಹುಡುಕಿ',
    telemedicine: 'ಟೆಲಿಮೆಡಿಸಿನ್',
    hospitalWingMenu: 'ಆಸ್ಪತ್ರೆ ಮೆನು',
    patientDashboard: 'ರೋಗಿ ಆರೋಗ್ಯ ಡ್ಯಾಶ್‌ಬೋರ್ಡ್',
    aiCopilot: 'AI ಆರೋಗ್ಯ ಸಹಾಯಕ',
    myAppointments: 'ನನ್ನ ನೇಮಕಾತಿಗಳು',
    liveQueueTokens: 'ಲೈವ್ ಕ್ಯೂ ಟೋಕನ್',
    medicalRecords: 'ವೈದ್ಯಕೀಯ ದಾಖಲೆಗಳು',
    aiReportAnalyzer: 'AI ವರದಿ ವಿಶ್ಲೇಷಕ',
    upcomingAppointments: 'ಮುಂಬರುವ ನೇಮಕಾತಿಗಳು',
    bookAppointment: 'ನೇಮಕಾತಿ ಕಾಯ್ದಿರಿಸಿ',
    quickActions: 'ತ್ವರಿತ ಸೇವೆಗಳು',
    loginHeading: 'ಭಾರತ್ ಹೆಲ್ತ್‌ಕನೆಕ್ಟ್‌ಗೆ ಸೈನ್ ಇನ್ ಮಾಡಿ',
    emailOrPhone: 'ಇಮೇಲ್ ಅಥವಾ ಫೋನ್ ಸಂಖ್ಯೆ',
    passwordLabel: 'ಪಾಸ್‌ವರ್ಡ್',
    listenSummary: 'ಕೇಳಿ',
    stopSpeaking: 'ನಿಲ್ಲಿಸಿ',
    speechUnsupported: 'ಈ ಬ್ರೌಸರ್‌ನಲ್ಲಿ ಧ್ವನಿ ಸೌಲಭ್ಯ ಲಭ್ಯವಿಲ್ಲ.',
    guideTour: 'ಮಾರ್ಗದರ್ಶಿ',
    drugNameNotice: 'ಔಷಧಿ ಹೆಸರುಗಳನ್ನು ಸುರಕ್ಷತೆಗಾಗಿ ಇಂಗ್ಲಿಷ್‌ನಲ್ಲಿ ತೋರಿಸಲಾಗಿದೆ.',
  },
};

if (!i18next.isInitialized) {
  i18next.use(initReactI18next).init({
    resources: Object.fromEntries(
      Object.entries(UI_TRANSLATIONS).map(([lng, translation]) => [lng, { translation }])
    ),
    lng: 'en',
    fallbackLng: 'en',
    interpolation: { escapeValue: false },
  }).catch(() => {});
}

export { i18next };

export const t = (key: string, lang: Language = 'en'): string => {
  if (i18next.isInitialized && i18next.hasResourceBundle(lang, 'translation')) {
    const val = i18next.getResource(lang, 'translation', key);
    if (typeof val === 'string' && val.length > 0) return val;
  }
  return UI_TRANSLATIONS[lang]?.[key] ?? UI_TRANSLATIONS.en[key] ?? key;
};

export function getSpeechVoiceStatus(lang: Language = 'en'): {
  supported: boolean;
  nativeVoiceFound: boolean;
  langTag: string;
  voiceName?: string;
} {
  const langTag = SPEECH_LANG_MAP[lang] || 'en-IN';
  if (typeof window === 'undefined' || !('speechSynthesis' in window)) {
    return { supported: false, nativeVoiceFound: false, langTag };
  }
  const voices = window.speechSynthesis.getVoices?.() || [];
  const prefix = langTag.split('-')[0].toLowerCase();
  const matched = voices.find((v) => v.lang.toLowerCase().startsWith(prefix));
  return {
    supported: true,
    nativeVoiceFound: Boolean(matched),
    langTag,
    voiceName: matched?.name,
  };
}

export function speakClinicalText(
  text: string,
  lang: Language = 'en',
  rate = 1.0,
  onEnd?: () => void,
  onVoiceFallback?: (msg: string) => void
): boolean {
  if (typeof window === 'undefined' || !('speechSynthesis' in window)) {
    onVoiceFallback?.(t('speechUnsupported', lang));
    onEnd?.();
    return false;
  }
  try {
    window.speechSynthesis.cancel();
    const cleanText = text.replace(/[*_`#>\[\]]/g, ' ').replace(/\s+/g, ' ').trim();
    const status = getSpeechVoiceStatus(lang);
    const voices = window.speechSynthesis.getVoices?.() || [];
    const targetPrefix = status.langTag.split('-')[0].toLowerCase();
    const matched = voices.find((v) => v.lang.toLowerCase().startsWith(targetPrefix));

    // Do not silently substitute English speech when user asked for te-IN or hi-IN and OS has no regional voice pack
    if (voices.length > 0 && lang !== 'en' && !matched) {
      onVoiceFallback?.(t('voiceFallbackNotice', lang));
      onEnd?.();
      return false;
    }

    const utterance = new SpeechSynthesisUtterance(cleanText);
    utterance.lang = status.langTag;
    utterance.rate = Math.min(1.5, Math.max(0.7, rate));
    if (matched) utterance.voice = matched;
    utterance.onend = () => onEnd?.();
    utterance.onerror = () => onEnd?.();
    window.speechSynthesis.speak(utterance);
    return true;
  } catch {
    onEnd?.();
    return false;
  }
}

export function stopClinicalSpeech(): void {
  if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
    window.speechSynthesis.cancel();
  }
}
