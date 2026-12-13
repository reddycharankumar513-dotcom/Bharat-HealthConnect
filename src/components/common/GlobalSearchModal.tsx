import React, { useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Search, X, ArrowRight, Siren, LayoutGrid } from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { ALL_28_DASHBOARDS } from '../../config/dashboardCatalog';
import { triggerOpenSosModal } from '../emergency/GlobalSosWidget';

export const GlobalSearchModal: React.FC = () => {
  const { isSearchOpen, setIsSearchOpen } = useApp();
  const [query, setQuery] = useState('');
  const navigate = useNavigate();

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setIsSearchOpen(!isSearchOpen);
      } else if (e.key === 'Escape' && isSearchOpen) {
        setIsSearchOpen(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isSearchOpen, setIsSearchOpen]);

  const results = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return ALL_28_DASHBOARDS.slice(0, 10);
    return ALL_28_DASHBOARDS.filter(
      (d) =>
        d.title.toLowerCase().includes(q) ||
        d.category.toLowerCase().includes(q) ||
        d.summary.toLowerCase().includes(q) ||
        d.roles.some((r) => r.includes(q))
    );
  }, [query]);

  if (!isSearchOpen) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-start justify-center bg-slate-950/60 backdrop-blur-xs p-4 pt-16 sm:pt-24"
      role="dialog"
      aria-modal="true"
      aria-label="Global Dashboard Search"
    >
      <div className="w-full max-w-2xl bg-white dark:bg-[#0d253d] rounded-2xl border border-slate-200 dark:border-slate-700 shadow-2xl overflow-hidden">
        <div className="flex items-center gap-3 px-4 py-3 border-b border-slate-100 dark:border-slate-700">
          <Search className="w-4 h-4 text-[#0D9488] shrink-0" />
          <input
            autoFocus
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search all 28 healthcare dashboards, portals, AI, labs, pharmacy, beds..."
            className="flex-1 bg-transparent text-sm text-[#071A2B] dark:text-white placeholder:text-slate-400 focus:outline-none"
          />
          <button
            type="button"
            onClick={() => setIsSearchOpen(false)}
            className="p-1 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-500"
            aria-label="Close Search"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="max-h-96 overflow-y-auto divide-y divide-slate-100 dark:divide-slate-800">
          <button
            type="button"
            onClick={() => {
              setIsSearchOpen(false);
              triggerOpenSosModal();
            }}
            className="w-full px-4 py-3 flex items-center justify-between text-left hover:bg-rose-50 dark:hover:bg-rose-950/30 transition-colors"
          >
            <div className="flex items-center gap-3">
              <Siren className="w-4 h-4 text-[#DC2626]" />
              <div>
                <div className="text-xs font-black text-[#DC2626]">ACTIVATE EMERGENCY SOS (112 / 108)</div>
                <div className="text-[11px] text-slate-500">Zero login, zero payment ambulance alert & tracking</div>
              </div>
            </div>
            <ArrowRight className="w-4 h-4 text-[#DC2626]" />
          </button>

          {results.map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => {
                setIsSearchOpen(false);
                navigate(item.path);
              }}
              className="w-full px-4 py-3 flex items-center justify-between text-left hover:bg-slate-50 dark:hover:bg-slate-800/50 transition-colors"
            >
              <div className="flex items-start gap-3 min-w-0">
                <LayoutGrid className="w-4 h-4 text-[#2563EB] mt-0.5 shrink-0" />
                <div className="min-w-0">
                  <div className="text-xs font-bold text-[#071A2B] dark:text-white flex items-center gap-2">
                    <span>{item.title}</span>
                    <span className="px-1.5 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-[10px] font-semibold text-slate-600 dark:text-slate-300">
                      {item.category}
                    </span>
                  </div>
                  <div className="text-[11px] text-slate-500 truncate">{item.summary}</div>
                </div>
              </div>
              <ArrowRight className="w-4 h-4 text-slate-400 shrink-0 ml-2" />
            </button>
          ))}

          {results.length === 0 && (
            <div className="p-8 text-center text-xs text-slate-400">
              No matching dashboard found for &ldquo;{query}&rdquo;.
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
