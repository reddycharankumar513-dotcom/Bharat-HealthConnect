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
    doctorDashboard: 'Doctor Clinical Console',
    hospitalDashboard: 'Hospital Command Center',
    staffDashboard: 'Staff & Triage Desk Hub',
    pharmacyDashboard: 'Pharmacy & POS Counter',
    labDashboard: 'Diagnostic Laboratory',
    supplierDashboard: 'Medical Supplier Portal',
    adminDashboard: 'Central Platform Admin',
    receptionistDashboard: 'Reception & OPD Desk',
    nurseDashboard: 'Nursing Station Hub',
    ambulanceDashboard: 'Ambulance Dispatch',
    bloodBankDashboard: 'Blood Bank Management',
    insuranceDashboard: 'Insurance & TPA Desk',
    notificationsTitle: 'Notifications & Alerts',
    markAllRead: 'Mark all read',
    loadingText: 'Loading healthcare records...',
    emptyRecords: 'No records available yet.',
    confirmAction: 'Confirm',
    cancelAction: 'Cancel',
    saveChanges: 'Save Changes',
    retryAction: 'Retry',
    validationRequired: 'Please complete all required fields.',
    errorOccurred: 'Unable to complete the request. Please try again.',
    replayTour: 'Replay Onboarding Tour',
    voiceControls: 'Multilingual Voice Readout',
    speakLabel: 'Speak',
    pauseLabel: 'Pause',
    resumeLabel: 'Resume',
    stopLabel: 'Stop',
    speechSpeed: 'Speed',
    voiceLanguage: 'Voice Language',
    voiceAvailableLabel: 'Voice Ready',
    voiceUnavailableLabel: 'OS Voice Pack Unavailable',
    accessibilityMenuLabel: 'Accessibility & Display Controls',
    landingHeroBadge: 'ABDM & HL7 FHIR R4 Ready Healthcare OS',
    landingPrimaryCta: 'Explore Care Ecosystem',
    landingEmergencyCta: 'Emergency SOS (112/108)',
    ruralModeLabel: 'Simplified Rural Mode',
    ruralModeSub: 'Large buttons, clear icons & voice instructions',
    standardModeLabel: 'Full Health Dashboard',
    bookDoctorSimple: 'Book Doctor',
    myHealthRecordsSimple: 'My Health Records',
    myPrescriptionsSimple: 'My Prescriptions',
    myLabReportsSimple: 'My Lab Reports',
    emergencyHelpSimple: 'Emergency Help (112)',
    fhirSharingTitle: 'HL7 FHIR R4 Sharing & Interoperability',
    consentManagerTitle: 'Patient Consent Manager',
    approveConsent: 'Approve Consent',
    rejectConsent: 'Reject',
    revokeConsent: 'Revoke Access',
    voiceInputStart: 'Speak Symptoms',
    voiceInputListening: 'Listening...',
    onboardingNext: 'Next',
    onboardingBack: 'Back',
    onboardingSkip: 'Skip',
    onboardingFinish: 'Finish',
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
    doctorDashboard: 'डॉक्टर क्लिनिकल कंसोल',
    hospitalDashboard: 'अस्पताल संचालन केंद्र',
    staffDashboard: 'स्टाफ और ट्रायज डेस्क',
    pharmacyDashboard: 'फार्मेसी और POS काउंटर',
    labDashboard: 'डायग्नोस्टिक प्रयोगशाला',
    supplierDashboard: 'मेडिकल सप्लायर पोर्टल',
    adminDashboard: 'केंद्रीय प्लेटफ़ॉर्म एडमिन',
    receptionistDashboard: 'रिसेप्शन और OPD डेस्क',
    nurseDashboard: 'नर्सिंग स्टेशन हब',
    ambulanceDashboard: 'एम्बुलेंस डिस्पैच',
    bloodBankDashboard: 'ब्लड बैंक प्रबंधन',
    insuranceDashboard: 'बीमा और TPA डेस्क',
    notificationsTitle: 'सूचनाएं और अलर्ट',
    markAllRead: 'सभी को पढ़ा हुआ चिह्नित करें',
    loadingText: 'स्वास्थ्य रिकॉर्ड लोड हो रहे हैं...',
    emptyRecords: 'अभी तक कोई रिकॉर्ड उपलब्ध नहीं है।',
    confirmAction: 'पुष्टि करें',
    cancelAction: 'रद्द करें',
    saveChanges: 'परिवर्तन सहेजें',
    retryAction: 'पुनः प्रयास करें',
    validationRequired: 'कृपया सभी आवश्यक फ़ील्ड भरें।',
    errorOccurred: 'अनुरोध पूरा करने में असमर्थ। कृपया पुनः प्रयास करें।',
    replayTour: 'ऑनबोर्डिंग टूर फिर चलाएं',
    voiceControls: 'बहुभाषी वॉइस रीडआउट',
    speakLabel: 'सुनें',
    pauseLabel: 'रोकें (Pause)',
    resumeLabel: 'जारी रखें',
    stopLabel: 'बंद करें',
    speechSpeed: 'गति',
    voiceLanguage: 'आवाज़ की भाषा',
    voiceAvailableLabel: 'वॉइस तैयार है',
    voiceUnavailableLabel: 'OS वॉइस पैक अनुपलब्ध',
    accessibilityMenuLabel: 'एक्सेसिबिलिटी और डिस्प्ले नियंत्रण',
    landingHeroBadge: 'ABDM और HL7 FHIR R4 समर्थित स्वास्थ्य प्रणाली',
    landingPrimaryCta: 'स्वास्थ्य सेवाएं देखें',
    landingEmergencyCta: 'आपातकालीन SOS (112/108)',
    ruralModeLabel: 'सरल ग्रामीण मोड',
    ruralModeSub: 'बड़े बटन, स्पष्ट आइकन और आवाज़ सहायता',
    standardModeLabel: 'पूर्ण स्वास्थ्य डैशबोर्ड',
    bookDoctorSimple: 'डॉक्टर बुक करें',
    myHealthRecordsSimple: 'मेरे स्वास्थ्य रिकॉर्ड',
    myPrescriptionsSimple: 'मेरी दवाइयां और पर्चे',
    myLabReportsSimple: 'मेरी लैब रिपोर्ट्स',
    emergencyHelpSimple: 'आपातकालीन मदद (112)',
    fhirSharingTitle: 'HL7 FHIR R4 रिकॉर्ड शेयरिंग',
    consentManagerTitle: 'रोगी सहमति प्रबंधक (Consent)',
    approveConsent: 'सहमति दें',
    rejectConsent: 'अस्वीकार करें',
    revokeConsent: 'अनुमति रद्द करें',
    voiceInputStart: 'लक्षण बोलकर बताएं',
    voiceInputListening: 'सुन रहे हैं...',
    onboardingNext: 'आगे',
    onboardingBack: 'पीछे',
    onboardingSkip: 'छोड़ें',
    onboardingFinish: 'समाप्त',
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
    doctorDashboard: 'డాక్టర్ క్లినికల్ కన్సోల్',
    hospitalDashboard: 'ఆసుపత్రి నిర్వహణ కేంద్రం',
    staffDashboard: 'సిబ్బంది & ట్రయేజ్ డెస్క్',
    pharmacyDashboard: 'ఫార్మసీ & POS కౌంటర్',
    labDashboard: 'డయాగ్నోస్టిక్ ప్రయోగశాల',
    supplierDashboard: 'మెడికల్ సప్లయర్ పోర్టల్',
    adminDashboard: 'కేంద్ర ప్లాట్‌ఫారమ్ అడ్మిన్',
    receptionistDashboard: 'రిసెప్షన్ & OPD డెస్క్',
    nurseDashboard: 'నర్సింగ్ స్టేషన్ హబ్',
    ambulanceDashboard: 'అంబులెన్స్ డిస్పాచ్',
    bloodBankDashboard: 'బ్లడ్ బ్యాంక్ నిర్వహణ',
    insuranceDashboard: 'బీమా & TPA డెస్క్',
    notificationsTitle: 'నోటిఫికేషన్లు & అలర్ట్‌లు',
    markAllRead: 'అన్నీ చదివినట్లు గుర్తించండి',
    loadingText: 'ఆరోగ్య రికార్డులు లోడ్ అవుతున్నాయి...',
    emptyRecords: 'ఇంకా ఎటువంటి రికార్డులు లేవు.',
    confirmAction: 'నిర్ధారించండి',
    cancelAction: 'రద్దు చేయండి',
    saveChanges: 'మార్పులను సేవ్ చేయండి',
    retryAction: 'మళ్లీ ప్రయత్నించండి',
    validationRequired: 'దయచేసి అన్ని అవసరమైన వివరాలను నమోదు చేయండి.',
    errorOccurred: 'అభ్యర్థన పూర్తి కాలేదు. దయచేసి మళ్లీ ప్రయత్నించండి.',
    replayTour: 'ఆన్‌బోర్డింగ్ టూర్ మళ్లీ చూడండి',
    voiceControls: 'బహుభాషా వాయిస్ రీడ్‌అవుట్',
    speakLabel: 'వినండి',
    pauseLabel: 'పాజ్',
    resumeLabel: 'కొనసాగించు',
    stopLabel: 'ఆపు',
    speechSpeed: 'వేగం',
    voiceLanguage: 'వాయిస్ భాష',
    voiceAvailableLabel: 'వాయిస్ సిద్ధంగా ఉంది',
    voiceUnavailableLabel: 'OS వాయిస్ ప్యాక్ లేదు',
    accessibilityMenuLabel: 'యాక్సెసిబిలిటీ & డిస్‌ప్లే నియంత్రణలు',
    landingHeroBadge: 'ABDM & HL7 FHIR R4 ఆధారిత ఆరోగ్య వ్యవస్థ',
    landingPrimaryCta: 'ఆరోగ్య సేవలు చూడండి',
    landingEmergencyCta: 'అత్యవసర SOS (112/108)',
    ruralModeLabel: 'సరళ గ్రామీణ మోడ్',
    ruralModeSub: 'పెద్ద బటన్లు, స్పష్టమైన గుర్తులు & వాయిస్ సహాయం',
    standardModeLabel: 'పూర్తి ఆరోగ్య డ్యాష్‌బోర్డ్',
    bookDoctorSimple: 'డాక్టర్‌ను బుక్ చేయండి',
    myHealthRecordsSimple: 'నా ఆరోగ్య రికార్డులు',
    myPrescriptionsSimple: 'నా మందుల చీటీలు',
    myLabReportsSimple: 'నా ల్యాబ్ రిపోర్టులు',
    emergencyHelpSimple: 'అత్యవసర సహాయం (112)',
    fhirSharingTitle: 'HL7 FHIR R4 రికార్డ్ షేరింగ్',
    consentManagerTitle: 'రోగి సమ్మతి నిర్వహణ (Consent)',
    approveConsent: 'అనుమతించండి',
    rejectConsent: 'తిరస్కరించండి',
    revokeConsent: 'అనుమతి రద్దు చేయండి',
    voiceInputStart: 'లక్షణాలను మాట్లాడండి',
    voiceInputListening: 'వింటోంది...',
    onboardingNext: 'తదుపరి',
    onboardingBack: 'వెనుకకు',
    onboardingSkip: 'దాటవేయి',
    onboardingFinish: 'పూర్తి',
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

export function pauseClinicalSpeech(): void {
  if (typeof window !== 'undefined' && 'speechSynthesis' in window && window.speechSynthesis.speaking) {
    window.speechSynthesis.pause();
  }
}

export function resumeClinicalSpeech(): void {
  if (typeof window !== 'undefined' && 'speechSynthesis' in window && window.speechSynthesis.paused) {
    window.speechSynthesis.resume();
  }
}

export function subscribeVoicesChanged(callback: () => void): () => void {
  if (typeof window === 'undefined' || !('speechSynthesis' in window)) {
    return () => {};
  }
  const synth = window.speechSynthesis;
  if (typeof synth.addEventListener === 'function') {
    synth.addEventListener('voiceschanged', callback);
    return () => synth.removeEventListener('voiceschanged', callback);
  }
  synth.onvoiceschanged = callback;
  return () => {
    if (synth.onvoiceschanged === callback) synth.onvoiceschanged = null;
  };
}
