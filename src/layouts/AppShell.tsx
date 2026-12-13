import React, { useState } from 'react';
import { Outlet } from 'react-router-dom';
import { Navbar } from '../components/common/Navbar';
import { Sidebar } from '../components/common/Sidebar';
import { ToastContainer } from '../components/common/ToastContainer';
import { AIAssistantModal } from '../components/chat/AIAssistantModal';
import { useApp } from '../context/AppContext';
import { ROLE_LABELS } from '../types';
import { PanelLeft, X } from 'lucide-react';

export const AppShell: React.FC = () => {
  const { currentRole } = useApp();
  const [mobileSidebarOpen, setMobileSidebarOpen] = useState(false);

  return (
    <div className="min-h-screen flex flex-col bg-[#F4F8FC] dark:bg-[#071A2B] text-[#071A2B] dark:text-slate-100 transition-colors">
      <Navbar />

      {/* Mobile Portal Drawer Toggle Bar (prevents sidebar hiding or overlapping on <md viewports) */}
      <div className="md:hidden bg-white dark:bg-[#0b2238] border-b border-slate-200 dark:border-slate-700/80 px-4 py-2 flex items-center justify-between gap-2 sticky top-16 z-30">
        <button
          type="button"
          onClick={() => setMobileSidebarOpen(true)}
          className="inline-flex items-center gap-2 px-3 py-1.5 rounded-xl bg-[#F4F8FC] dark:bg-[#071A2B] border border-slate-200 dark:border-slate-700 text-xs font-bold text-[#071A2B] dark:text-white"
        >
          <PanelLeft className="w-4 h-4 text-[#0D9488]" />
          <span>Hospital Wing Menu</span>
        </button>
        <span className="text-[11px] font-bold text-[#0D9488] truncate">
          {ROLE_LABELS[currentRole] || currentRole}
        </span>
      </div>

      {/* Mobile Portal Slide-Over Drawer */}
      {mobileSidebarOpen && (
        <div className="fixed inset-0 z-50 md:hidden flex">
          <div className="fixed inset-0 bg-slate-950/60" onClick={() => setMobileSidebarOpen(false)} />
          <div className="relative z-10 w-72 max-w-[85vw] bg-white dark:bg-[#0b2238] h-full overflow-y-auto shadow-2xl flex flex-col">
            <div className="p-3 border-b border-slate-200 dark:border-slate-700 flex items-center justify-between">
              <span className="text-xs font-extrabold uppercase tracking-wider text-[#0D9488]">Department Navigation</span>
              <button
                type="button"
                onClick={() => setMobileSidebarOpen(false)}
                className="p-1.5 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800"
                aria-label="Close Department Menu"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div onClick={() => setMobileSidebarOpen(false)} className="flex-1">
              <Sidebar className="w-full border-r-0" />
            </div>
          </div>
        </div>
      )}

      <div className="flex-1 flex max-w-[1440px] w-full mx-auto min-w-0">
        {/* Desktop Sticky Clinical Wing Sidebar */}
        <Sidebar className="hidden md:flex md:sticky md:top-16 md:h-[calc(100vh-4rem)] overflow-y-auto shrink-0" />

        {/* Dynamic Route Content (min-w-0 strictly prevents wide tables/charts from colliding with sidebar) */}
        <main className="flex-1 min-w-0 p-4 sm:p-6 lg:p-8 overflow-x-hidden">
          <div className="max-w-full space-y-6">
            <Outlet />
          </div>
        </main>
      </div>

      <ToastContainer />
      <AIAssistantModal />
    </div>
  );
};
