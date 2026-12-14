import React, { useState, useRef, useEffect } from 'react';
import { useApp } from '../../context/AppContext';
import { Globe, Check } from 'lucide-react';
import { Language } from '../../types';

export const languages: { code: Language; name: string; native: string }[] = [
  { code: 'en', name: 'English', native: 'English' },
  { code: 'hi', name: 'Hindi', native: 'हिन्दी' },
  { code: 'te', name: 'Telugu', native: 'తెలుగు' },
  { code: 'ta', name: 'Tamil', native: 'தமிழ்' },
  { code: 'kn', name: 'Kannada', native: 'ಕನ್ನಡ' },
];

export const LanguageSelector: React.FC = () => {
  const { language, setLanguage } = useApp();
  const [isOpen, setIsOpen] = useState(false);
  const [lowBandwidth, setLowBandwidth] = useState(() => localStorage.getItem('bhc_low_bandwidth') === '1');
  const dropdownRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (dropdownRef.current && !dropdownRef.current.contains(e.target as Node)) {
        setIsOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  const toggleLowBandwidth = () => {
    const next = !lowBandwidth;
    setLowBandwidth(next);
    localStorage.setItem('bhc_low_bandwidth', next ? '1' : '0');
    document.documentElement.classList.toggle('bhc-low-bandwidth', next);
  };

  const current = languages.find((l) => l.code === language) || languages[0];

  return (
    <div className="relative inline-block text-left" ref={dropdownRef}>
      <button
        type="button"
        onClick={() => setIsOpen(!isOpen)}
        className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-semibold text-slate-700 dark:text-slate-100 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200/80 dark:hover:bg-slate-700 rounded-xl transition-colors border border-slate-200 dark:border-slate-700 whitespace-nowrap"
        aria-expanded={isOpen}
        aria-haspopup="true"
        title="Change Language & Data Mode"
      >
        <Globe className="w-3.5 h-3.5 text-teal-600 dark:text-[#22D3EE]" />
        <span>{current.native}</span>
      </button>

      {isOpen && (
        <div className="absolute right-0 mt-1.5 w-52 rounded-xl bg-white dark:bg-[#071B33] shadow-elevated border border-slate-100 dark:border-slate-700 py-1.5 z-50">
          <div className="px-3 py-1 text-[11px] font-semibold text-slate-400 uppercase tracking-wider">
            Select Indian Language
          </div>
          {languages.map((lang) => (
            <button
              key={lang.code}
              onClick={() => {
                setLanguage(lang.code);
                setIsOpen(false);
              }}
              className={`w-full flex items-center justify-between px-3 py-2 text-xs text-left transition-colors ${
                language === lang.code
                  ? 'bg-teal-50 dark:bg-teal-950/60 text-teal-700 dark:text-[#22D3EE] font-semibold'
                  : 'text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800'
              }`}
            >
              <div>
                <span className="block font-medium">{lang.native}</span>
                <span className="block text-[10px] text-slate-400">{lang.name}</span>
              </div>
              {language === lang.code && <Check className="w-4 h-4 text-teal-600 dark:text-[#22D3EE]" />}
            </button>
          ))}

          <div className="border-t border-slate-100 dark:border-slate-800 mt-1 pt-1 px-3 py-2">
            <label className="flex items-center justify-between text-[11px] text-slate-700 dark:text-slate-200 font-medium cursor-pointer">
              <span>Low-Bandwidth Mode</span>
              <input type="checkbox" checked={lowBandwidth} onChange={toggleLowBandwidth} className="rounded text-teal-600" />
            </label>
          </div>
        </div>
      )}
    </div>
  );
};
