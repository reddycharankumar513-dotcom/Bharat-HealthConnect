import { FirestoreDbClient } from '../db.js';

export type NotificationEventType =
  | 'APPOINTMENT_CONFIRMED'
  | 'PRESCRIPTION_ISSUED'
  | 'PHARMACY_RX_RECEIVED'
  | 'MEDICINE_DISPENSED'
  | 'LAB_REQUEST_RECEIVED'
  | 'REPORT_PUBLISHED'
  | 'REPORT_CORRECTED';

interface LocalizedMsg {
  title: string;
  message: string;
}

function buildLocalizedCopy(
  event: NotificationEventType,
  lang: string,
  vars: { ref: string; actor?: string; subject?: string; reason?: string }
): LocalizedMsg {
  const actor = vars.actor || 'Clinician';
  const subject = vars.subject || 'Clinical Record';
  const reason = vars.reason || '';

  if (lang === 'hi') {
    switch (event) {
      case 'APPOINTMENT_CONFIRMED':
        return {
          title: `अपॉइंटमेंट पुष्टि: ${vars.ref}`,
          message: `${actor} के साथ आपकी नियुक्ति (${subject}) की पुष्टि हो गई है। संदर्भ: ${vars.ref}।`,
        };
      case 'PRESCRIPTION_ISSUED':
        return {
          title: `डिजिटल प्रिस्क्रिप्शन जारी: ${vars.ref}`,
          message: `${actor} ने आपका डिजिटल प्रिस्क्रिप्शन (${vars.ref}) जारी किया है। आप इसे रिकॉर्ड्स में देख और PDF डाउनलोड कर सकते हैं।`,
        };
      case 'PHARMACY_RX_RECEIVED':
        return {
          title: `नया सत्यापित प्रिस्क्रिप्शन प्राप्त: ${vars.ref}`,
          message: `${actor} द्वारा जारी प्रिस्क्रिप्शन ${vars.ref} वितरण सत्यापन के लिए तैयार है।`,
        };
      case 'MEDICINE_DISPENSED':
        return {
          title: `दवाइयां वितरित: ${vars.ref}`,
          message: `${actor} ने प्रिस्क्रिप्शन (${subject}) की दवाइयां वितरित कीं। रसीद संख्या: ${vars.ref}।`,
        };
      case 'LAB_REQUEST_RECEIVED':
        return {
          title: `नई लैब जांच अनुरोध: ${vars.ref}`,
          message: `${subject} के लिए जांच अनुरोध ${vars.ref} (${actor}) प्रयोगशाला में प्राप्त हुआ है।`,
        };
      case 'REPORT_PUBLISHED':
        return {
          title: `लैब रिपोर्ट सत्यापित और प्रकाशित: ${vars.ref}`,
          message: `${subject} की आपकी सत्यापित रिपोर्ट (${vars.ref}) अब देखने और PDF डाउनलोड के लिए उपलब्ध है।`,
        };
      case 'REPORT_CORRECTED':
        return {
          title: `रिपोर्ट संशोधन प्रकाशित: ${vars.ref}`,
          message: `${subject} की रिपोर्ट (${vars.ref}) संशोधित की गई है। कारण: ${reason}।`,
        };
    }
  }

  if (lang === 'te') {
    switch (event) {
      case 'APPOINTMENT_CONFIRMED':
        return {
          title: `అపాయింట్‌మెంట్ నిర్ధారించబడింది: ${vars.ref}`,
          message: `${actor} తో మీ అపాయింట్‌మెంట్ (${subject}) నిర్ధారించబడింది. రిఫరెన్స్: ${vars.ref}.`,
        };
      case 'PRESCRIPTION_ISSUED':
        return {
          title: `డిజిటల్ ప్రిస్క్రిప్షన్ జారీ: ${vars.ref}`,
          message: `${actor} మీ డిజిటల్ ప్రిస్క్రిప్షన్ (${vars.ref}) జారీ చేశారు. మీరు రికార్డులలో చూసి PDF డౌన్‌లోడ్ చేయవచ్చు.`,
        };
      case 'PHARMACY_RX_RECEIVED':
        return {
          title: `కొత్త ప్రిస్క్రిప్షన్ అందింది: ${vars.ref}`,
          message: `${actor} జారీ చేసిన ప్రిస్క్రిప్షన్ ${vars.ref} ఫార్మసీ పంపిణీకి సిద్ధంగా ఉంది.`,
        };
      case 'MEDICINE_DISPENSED':
        return {
          title: `మందులు పంపిణీ చేయబడ్డాయి: ${vars.ref}`,
          message: `${actor} మీ ప్రిస్క్రిప్షన్ (${subject}) మందులను పంపిణీ చేశారు. రసీదు సంఖ్య: ${vars.ref}.`,
        };
      case 'LAB_REQUEST_RECEIVED':
        return {
          title: `కొత్త ల్యాబ్ పరీక్ష అభ్యర్థన: ${vars.ref}`,
          message: `${subject} కోసం పరీక్ష అభ్యర్థన ${vars.ref} (${actor}) ప్రయోగశాలకు అందింది.`,
        };
      case 'REPORT_PUBLISHED':
        return {
          title: `ల్యాబ్ రిపోర్ట్ ధృవీకరించబడింది & ప్రచురించబడింది: ${vars.ref}`,
          message: `${subject} యొక్క ధృవీకరించబడిన రిపోర్ట్ (${vars.ref}) ఇప్పుడు PDF డౌన్‌లోడ్‌కు సిద్ధంగా ఉంది.`,
        };
      case 'REPORT_CORRECTED':
        return {
          title: `రిపోర్ట్ సవరణ ప్రచురించబడింది: ${vars.ref}`,
          message: `${subject} రిపోర్ట్ (${vars.ref}) సవరించబడింది. కారణం: ${reason}.`,
        };
    }
  }

  switch (event) {
    case 'APPOINTMENT_CONFIRMED':
      return {
        title: `Appointment Confirmed: ${vars.ref}`,
        message: `Your appointment with ${actor} on ${subject} is confirmed. Reference: ${vars.ref}.`,
      };
    case 'PRESCRIPTION_ISSUED':
      return {
        title: `Digital Prescription Issued: ${vars.ref}`,
        message: `${actor} issued your digital prescription (${vars.ref}). View and download the official PDF in Medical Records.`,
      };
    case 'PHARMACY_RX_RECEIVED':
      return {
        title: `Verified E-Prescription Ready: ${vars.ref}`,
        message: `Authorized prescription ${vars.ref} issued by ${actor} is ready for pharmacy verification and dispensing.`,
      };
    case 'MEDICINE_DISPENSED':
      return {
        title: `Medicines Dispensed: ${vars.ref}`,
        message: `${actor} dispensed medications for ${subject}. Dispensing Reference: ${vars.ref}.`,
      };
    case 'LAB_REQUEST_RECEIVED':
      return {
        title: `New Diagnostic Lab Request: ${vars.ref}`,
        message: `Lab request ${vars.ref} for ${subject} (${actor}) has been registered for sample collection.`,
      };
    case 'REPORT_PUBLISHED':
      return {
        title: `Diagnostic Report Verified & Published: ${vars.ref}`,
        message: `Verified report ${vars.ref} for ${subject} (${actor}) is now published and ready for PDF download.`,
      };
    case 'REPORT_CORRECTED':
      return {
        title: `Diagnostic Report Corrected: ${vars.ref}`,
        message: `Revised report ${vars.ref} for ${subject} has been published. Reason: ${reason}.`,
      };
  }
}

export async function createMultilingualNotificationInTx(
  tx: FirestoreDbClient,
  params: {
    userId: string;
    event: NotificationEventType;
    preferredLanguage?: string | null;
    category: string;
    actionUrl: string;
    vars: { ref: string; actor?: string; subject?: string; reason?: string };
  }
): Promise<void> {
  const lang = ['en', 'hi', 'te'].includes(String(params.preferredLanguage || ''))
    ? String(params.preferredLanguage)
    : 'en';
  const copy = buildLocalizedCopy(params.event, lang, params.vars);
  const enCopy = buildLocalizedCopy(params.event, 'en', params.vars);
  const hiCopy = buildLocalizedCopy(params.event, 'hi', params.vars);
  const teCopy = buildLocalizedCopy(params.event, 'te', params.vars);

  await tx.notification.create({
    data: {
      userId: params.userId,
      title: copy.title,
      message: copy.message,
      category: params.category,
      actionUrl: params.actionUrl,
      translationsJson: JSON.stringify({
        en: enCopy,
        hi: hiCopy,
        te: teCopy,
      }),
    },
  });
}
