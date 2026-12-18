import { describe, it, expect } from 'vitest';
import { t, UI_TRANSLATIONS, SPEECH_LANG_MAP } from '../src/utils/i18n';

describe('Bharat HealthConnect — Phase 2 Multilingual & Accessibility Checks (R5)', () => {
  it('provides complete en-IN, hi-IN, and te-IN translations across core healthcare workflows', () => {
    const requiredKeys = [
      'tagline',
      'hospitals',
      'doctors',
      'diagnostics',
      'pharmacy',
      'emergency',
      'aiAssistant',
      'bookAppointment',
      'medicalRecords',
      'loginHeading',
      'listenSummary',
      'guideTour',
      'drugNameNotice',
    ];

    for (const lang of ['en', 'hi', 'te'] as const) {
      expect(SPEECH_LANG_MAP[lang]).toBe(`${lang}-IN`);
      for (const k of requiredKeys) {
        const translated = t(k, lang);
        expect(translated, `Missing translation key ${k} for ${lang}`).toBeTruthy();
        expect(translated).not.toBe(k);
        if (lang !== 'en') {
          expect(UI_TRANSLATIONS[lang][k]).toBeTruthy();
        }
      }
    }
  });
});
