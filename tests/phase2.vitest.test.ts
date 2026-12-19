import { describe, it, expect } from 'vitest';
import { t, UI_TRANSLATIONS, SPEECH_LANG_MAP, getSpeechVoiceStatus } from '../src/utils/i18n';

describe('Bharat HealthConnect — Phase 2 Multilingual & Accessibility Checks (R5)', () => {
  it('passes automated translation audit with 100% key parity across en-IN, hi-IN, and te-IN', () => {
    const enKeys = Object.keys(UI_TRANSLATIONS.en);
    expect(enKeys.length).toBeGreaterThanOrEqual(50);

    for (const lang of ['en', 'hi', 'te'] as const) {
      expect(SPEECH_LANG_MAP[lang]).toBe(`${lang}-IN`);
      const missingKeys: string[] = [];
      for (const k of enKeys) {
        const val = UI_TRANSLATIONS[lang]?.[k];
        if (typeof val !== 'string' || val.trim().length === 0) {
          missingKeys.push(k);
        }
        expect(t(k, lang)).not.toBe(k);
      }
      expect(missingKeys, `Missing ${lang} translation keys: ${missingKeys.join(', ')}`).toEqual([]);
    }

    // Verify authentic non-English Devanagari (hi) & Telugu (te) script characters are present
    expect(/[\u0900-\u097F]/.test(UI_TRANSLATIONS.hi.patientDashboard)).toBe(true);
    expect(/[\u0C00-\u0C7F]/.test(UI_TRANSLATIONS.te.patientDashboard)).toBe(true);
  });

  it('reports speech voice availability safely without throwing in non-browser runtimes', () => {
    const enStatus = getSpeechVoiceStatus('en');
    const hiStatus = getSpeechVoiceStatus('hi');
    const teStatus = getSpeechVoiceStatus('te');
    expect(enStatus.langTag).toBe('en-IN');
    expect(hiStatus.langTag).toBe('hi-IN');
    expect(teStatus.langTag).toBe('te-IN');
    expect(typeof enStatus.supported).toBe('boolean');
  });
});
