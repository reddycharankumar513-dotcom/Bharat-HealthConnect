import i18n from 'i18next';
import { initReactI18next } from 'react-i18next';
import { SupportedLanguage } from '@/types';

export const LANGUAGE_STATUS_REGISTRY: Array<{
  code: string;
  label: string;
  nativeLabel: string;
  status: 'VERIFIED_ENABLED' | 'TRANSLATION_PENDING_VERIFICATION';
}> = [
  { code: 'en-IN', label: 'English', nativeLabel: 'English (India)', status: 'VERIFIED_ENABLED' },
  { code: 'te-IN', label: 'Telugu', nativeLabel: 'తెలుగు', status: 'VERIFIED_ENABLED' },
  { code: 'hi-IN', label: 'Hindi', nativeLabel: 'हिन्दी', status: 'VERIFIED_ENABLED' },
  { code: 'ta-IN', label: 'Tamil', nativeLabel: 'தமிழ்', status: 'VERIFIED_ENABLED' },
  { code: 'kn-IN', label: 'Kannada', nativeLabel: 'ಕನ್ನಡ', status: 'VERIFIED_ENABLED' },
  { code: 'ml-IN', label: 'Malayalam', nativeLabel: 'മലയാളം', status: 'VERIFIED_ENABLED' },
  { code: 'mr-IN', label: 'Marathi', nativeLabel: 'मराठी', status: 'TRANSLATION_PENDING_VERIFICATION' },
  { code: 'bn-IN', label: 'Bengali', nativeLabel: 'বাংলা', status: 'TRANSLATION_PENDING_VERIFICATION' },
  { code: 'gu-IN', label: 'Gujarati', nativeLabel: 'ગુજરાતી', status: 'TRANSLATION_PENDING_VERIFICATION' },
  { code: 'pa-IN', label: 'Punjabi', nativeLabel: 'ਪੰਜਾਬੀ', status: 'TRANSLATION_PENDING_VERIFICATION' },
  { code: 'or-IN', label: 'Odia', nativeLabel: 'ଓଡ଼ିଆ', status: 'TRANSLATION_PENDING_VERIFICATION' },
  { code: 'ur-IN', label: 'Urdu', nativeLabel: 'اردو', status: 'TRANSLATION_PENDING_VERIFICATION' },
];

export const SUPPORTED_LANGUAGES: Array<{
  code: SupportedLanguage;
  label: string;
  nativeLabel: string;
  speechTtsSupportedOfflineNote: string;
  whisperSttSupported: boolean;
}> = [
  { code: 'en-IN', label: 'English', nativeLabel: 'English (India)', speechTtsSupportedOfflineNote: 'Device TTS & Piper en_US/en_IN supported', whisperSttSupported: true },
  { code: 'te-IN', label: 'Telugu', nativeLabel: 'తెలుగు', speechTtsSupportedOfflineNote: 'Requires OS Telugu TTS voice or Piper te_IN dev build pack', whisperSttSupported: true },
  { code: 'hi-IN', label: 'Hindi', nativeLabel: 'हिन्दी', speechTtsSupportedOfflineNote: 'Requires OS Hindi TTS voice or Piper hi_IN dev build pack', whisperSttSupported: true },
  { code: 'ta-IN', label: 'Tamil', nativeLabel: 'தமிழ்', speechTtsSupportedOfflineNote: 'Requires OS Tamil voice pack (Piper ta unavailable in lightweight pack)', whisperSttSupported: true },
  { code: 'kn-IN', label: 'Kannada', nativeLabel: 'ಕನ್ನಡ', speechTtsSupportedOfflineNote: 'Requires OS Kannada TTS voice; clear text fallback if absent', whisperSttSupported: true },
  { code: 'ml-IN', label: 'Malayalam', nativeLabel: 'മലയാളം', speechTtsSupportedOfflineNote: 'Requires OS Malayalam TTS voice; clear text fallback if absent', whisperSttSupported: true },
];

export const resources = {
  'en-IN': {
    translation: {
      appName: 'Bharat HealthConnect',
      tagline: 'One Nation. One Connected Healthcare Ecosystem.',
      emergencySos: 'Emergency SOS',
      call112: 'Call 112 (National)',
      call108: 'Call 108 (Ambulance)',
      home: 'Home',
      appointments: 'Appointments',
      aiAssistant: 'AI Assistant',
      records: 'Health Records',
      profile: 'Profile',
      login: 'Sign In',
      register: 'Create Account',
      offlineBanner: 'Offline Mode Active — Drafts queue locally; Emergency 112/108 available',
      findDoctors: 'Find Doctors',
      hospitals: 'Nearby Hospitals',
      orderMedicines: 'Order Medicines',
      labTests: 'Book Diagnostics',
      aiDisclaimer: 'Preliminary health guidance only — not a medical diagnosis or prescription.',
      drugNameNotice: 'Medicine names stay in standard English to prevent dispensing errors.',
      voiceUnavailableNotice: 'Device TTS voice unavailable for selected language; displaying clear text response.',
      ruralPhcHelp: 'Request PHC Assistance',
      maternalChild: 'Maternal & Child Care',
      submitFeedback: 'Rate Module Service',
      notifications: 'Notifications',
      quotaErrorBanner: 'Service capacity temporarily limited. Saved locally; retry shortly.',
    },
  },
  'te-IN': {
    translation: {
      appName: 'భారత్ హెల్త్‌కనెక్ట్',
      tagline: 'ఒకే దేశం. ఒకే అనుసంధానిత ఆరోగ్య వ్యవస్థ.',
      emergencySos: 'అత్యవసర SOS',
      call112: '112 కి కాల్ చేయండి',
      call108: '108 అంబులెన్స్‌కు కాల్ చేయండి',
      home: 'హోమ్',
      appointments: 'అపాయింట్‌మెంట్లు',
      aiAssistant: 'AI సహాయకుడు',
      records: 'ఆరోగ్య రికార్డులు',
      profile: 'ప్రొఫైల్',
      login: 'లాగిన్',
      register: 'ఖాతా తెరవండి',
      offlineBanner: 'ఆఫ్‌లైన్ మోడ్ — డ్రాఫ్ట్‌లు స్థానికంగా సేవ్ అవుతాయి; 112/108 కాల్ అందుబాటులో ఉంది',
      findDoctors: 'వైద్యులను కనుగొనండి',
      hospitals: 'సమీప ఆసుపత్రులు',
      orderMedicines: 'మందులు ఆర్డర్ చేయండి',
      labTests: 'ల్యాబ్ పరీక్షలు బుక్ చేయండి',
      aiDisclaimer: 'ఇది ప్రాథమిక ఆరోగ్య సమాచారం మాత్రమే — వైద్య నిర్ధారణ లేదా ప్రిస్క్రిప్షన్ కాదు.',
      drugNameNotice: 'మందుల పేర్లు సురక్షిత పంపిణీ కోసం ఆంగ్లంలో ఉంటాయి.',
      voiceUnavailableNotice: 'తెలుగు వాయిస్ ప్యాక్ పరికరంలో లేదు; స్పష్టమైన తెలుగు టెక్స్ట్ చూపబడుతోంది.',
      ruralPhcHelp: 'PHC సహాయం కోరండి',
      maternalChild: 'తల్లి & శిశు ఆరోగ్యం',
      submitFeedback: 'సేవపై అభిప్రాయం తెలపండి',
      notifications: 'నోటిఫికేషన్లు',
      quotaErrorBanner: 'సర్వర్ సామర్థ్యం తాత్కాలికంగా పరిమితంగా ఉంది. స్థానికంగా సేవ్ చేయబడింది.',
    },
  },
  'hi-IN': {
    translation: {
      appName: 'भारत हेल्थकनेक्ट',
      tagline: 'एक राष्ट्र। एक जुड़ा हुआ स्वास्थ्य पारिस्थितिकी तंत्र।',
      emergencySos: 'आपातकालीन SOS',
      call112: '112 पर कॉल करें',
      call108: '108 एम्बुलेंस कॉल करें',
      home: 'होम',
      appointments: 'अपॉइंटमेंट',
      aiAssistant: 'AI सहायक',
      records: 'स्वास्थ्य रिकॉर्ड',
      profile: 'प्रोफ़ाइल',
      login: 'लॉगिन करें',
      register: 'खाता बनाएं',
      offlineBanner: 'ऑफ़लाइन मोड सक्रिय — अनुरोध स्थानीय रूप से सुरक्षित हैं; 112/108 उपलब्ध',
      findDoctors: 'डॉक्टर खोजें',
      hospitals: 'नज़दीकी अस्पताल',
      orderMedicines: 'दवाएं मंगवाएं',
      labTests: 'लैब टेस्ट बुक करें',
      aiDisclaimer: 'यह केवल प्रारंभिक स्वास्थ्य मार्गदर्शन है — चिकित्सीय निदान या नुस्खा नहीं।',
      drugNameNotice: 'सुरक्षित वितरण के लिए दवाओं के नाम अंग्रेजी में रखे गए हैं।',
      voiceUnavailableNotice: 'इस डिवाइस पर हिन्दी आवाज़ उपलब्ध नहीं है; स्पष्ट पाठ दिखाया जा रहा है।',
      ruralPhcHelp: 'PHC सहायता अनुरोध करें',
      maternalChild: 'मातृ एवं शिशु स्वास्थ्य',
      submitFeedback: 'सेवा प्रतिक्रिया दें',
      notifications: 'सूचनाएं',
      quotaErrorBanner: 'सर्वर क्षमता अस्थायी रूप से सीमित है। स्थानीय रूप से सहेजा गया।',
    },
  },
  'ta-IN': {
    translation: {
      appName: 'பாரத் ஹெல்த்கனெக்ட்',
      tagline: 'ஒரே தேசம். ஒரே இணைந்த சுகாதார அமைப்பு.',
      emergencySos: 'அவசர SOS',
      call112: '112 அழைக்கவும்',
      call108: '108 ஆம்புலன்ஸ்',
      home: 'முகப்பு',
      appointments: 'நேர ஒதுக்கீடுகள்',
      aiAssistant: 'AI உதவியாளர்',
      records: 'மருத்துவ பதிவுகள்',
      profile: 'சுயவிவரம்',
      login: 'உள்நுழைக',
      register: 'கணக்கு தொடங்கு',
      offlineBanner: 'ஆஃப்லைன் பயன்முறை — வரைவுகள் சாதனத்தில் சேமிக்கப்படும்; 112/108 தயார்',
      findDoctors: 'மருத்துவர்களை தேடு',
      hospitals: 'அருகிலுள்ள மருத்துவமனைகள்',
      orderMedicines: 'மருந்துகள் ஆர்டர்',
      labTests: 'பரிசோதனைகள் முன்பதிவு',
      aiDisclaimer: 'இது ஆரம்பகட்ட தகவல் மட்டுமே — மருத்துவ பரிந்துரை அல்ல.',
      drugNameNotice: 'மருந்து பெயர்கள் பாதுகாப்புக்காக ஆங்கிலத்தில் காட்டப்படும்.',
      voiceUnavailableNotice: 'தமிழ் குரல் தொகுப்பு சாதனத்தில் இல்லை; உரை மட்டும் காட்டப்படுகிறது.',
    },
  },
  'kn-IN': {
    translation: {
      appName: 'ಭಾರತ್ ಹೆಲ್ತ್‌ಕನೆಕ್ಟ್',
      tagline: 'ಒಂದು ರಾಷ್ಟ್ರ. ಒಂದು ಸಂಪರ್ಕಿತ ಆರೋಗ್ಯ ವ್ಯವಸ್ಥೆ.',
      emergencySos: 'ತುರ್ತು SOS',
      call112: '112 ಕರೆ ಮಾಡಿ',
      call108: '108 ಆಂಬ್ಯುಲೆನ್ಸ್',
      home: 'ಮುಖಪುಟ',
      appointments: 'ಅಪಾಯಿಂಟ್‌ಮೆಂಟ್‌ಗಳು',
      aiAssistant: 'AI ಸಹಾಯಕ',
      records: 'ಆರೋಗ್ಯ ದಾಖಲೆಗಳು',
      profile: 'ಪ್ರೊಫೈಲ್',
      login: 'ಲಾಗಿನ್',
      register: 'ಖಾತೆ ತೆರೆಯಿರಿ',
      offlineBanner: 'ಆಫ್‌ಲೈನ್ ಮೋಡ್ ಸಕ್ರಿಯ — 112/108 ತುರ್ತು ಕರೆ ಲಭ್ಯವಿದೆ',
      findDoctors: 'ವೈದ್ಯರನ್ನು ಹುಡುಕಿ',
      hospitals: 'ಹತ್ತಿರದ ಆಸ್ಪತ್ರೆಗಳು',
      orderMedicines: 'ಔಷಧಿಗಳನ್ನು ಆರ್ಡರ್ ಮಾಡಿ',
      labTests: 'ಲ್ಯಾಬ್ ಪರೀಕ್ಷೆಗಳು',
      aiDisclaimer: 'ಇದು ಪ್ರಾಥಮಿಕ ಆರೋಗ್ಯ ಮಾಹಿತಿ ಮಾತ್ರ — ವೈದ್ಯಕೀಯ ರೋಗನಿರ್ಣಯವಲ್ಲ.',
      drugNameNotice: 'ಸುರಕ್ಷತೆಗಾಗಿ ಔಷಧ ಹೆಸರುಗಳು ಇಂಗ್ಲಿಷ್‌ನಲ್ಲಿ ಇರುತ್ತವೆ.',
      voiceUnavailableNotice: 'ಕನ್ನಡ ಧ್ವನಿ ಪ್ಯಾಕ್ ಸಾಧನದಲ್ಲಿ ಲಭ್ಯವಿಲ್ಲ; ಪಠ್ಯ ತೋರಿಸಲಾಗುತ್ತಿದೆ.',
    },
  },
  'ml-IN': {
    translation: {
      appName: 'ഭാരത് ഹെൽത്ത്കണക്ട്',
      tagline: 'ഒരു രാഷ്ട്രം. ഒരു ബന്ധിപ്പിച്ച ആരോഗ്യ പരിസ്ഥിതി.',
      emergencySos: 'അടിയന്തര SOS',
      call112: '112 വിളിക്കുക',
      call108: '108 ആംബുലൻസ്',
      home: 'ഹോം',
      appointments: 'അപ്പോയിന്റ്മെന്റുകൾ',
      aiAssistant: 'AI സഹായി',
      records: 'ആരോഗ്യ രേഖകൾ',
      profile: 'പ്രൊഫൈൽ',
      login: 'ലോഗിൻ',
      register: 'അക്കൗണ്ട് സൃഷ്ടിക്കുക',
      offlineBanner: 'ഓഫ്‌ലൈൻ മോഡ് സജീവമാണ് — 112/108 കോൾ ലഭ്യമാണ്',
      findDoctors: 'ഡോക്ടർമാരെ കണ്ടെത്തുക',
      hospitals: 'അടുത്തുള്ള ആശുപത്രികൾ',
      orderMedicines: 'മരുന്നുകൾ ഓർഡർ ചെയ്യുക',
      labTests: 'ലാബ് ടെസ്റ്റുകൾ ബുക്ക് ചെയ്യുക',
      aiDisclaimer: 'ഇത് പ്രാഥമിക വിവരം മാത്രമാണ് — വൈദ്യനിർദ്ദേശമല്ല.',
      drugNameNotice: 'സുരക്ഷയ്ക്കായി മരുന്നുകളുടെ പേരുകൾ ഇംഗ്ലീഷിൽ തന്നെ തുടരും.',
      voiceUnavailableNotice: 'മലയാളം ശബ്ദ പായ്ക്ക് ഉപകരണത്തിൽ ലഭ്യമല്ല; ടെക്സ്റ്റ് കാണിക്കുന്നു.',
    },
  },
};

if (!i18n.isInitialized) {
  i18n.use(initReactI18next).init({
    resources,
    lng: 'en-IN',
    fallbackLng: 'en-IN',
    interpolation: { escapeValue: false },
  });
}

export default i18n;
