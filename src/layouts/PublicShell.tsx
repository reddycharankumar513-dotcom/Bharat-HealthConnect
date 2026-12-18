import React, { useEffect, useState } from 'react';
import { Outlet, Link, useLocation } from 'react-router-dom';
import { Navbar } from '../components/common/Navbar';
import { ToastContainer } from '../components/common/ToastContainer';
import { AIAssistantModal } from '../components/chat/AIAssistantModal';
import { Heart, Shield, PhoneCall, Menu, X, Sparkles, Lock, Layers } from 'lucide-react';
import { triggerOpenSosModal } from '../components/emergency/GlobalSosWidget';

export const PublicShell: React.FC = () => {
  const location = useLocation();
  const isLanding = location.pathname === '/';
  const [scrolled, setScrolled] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 24);
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  const landingLinks = [
    { label: 'Home', href: '#hero' },
    { label: 'Healthcare Ecosystem', href: '#ecosystem' },
    { label: 'AI Technology', href: '#ai-tech' },
    { label: 'Hospitals', href: '#hospitals-preview' },
    { label: 'How It Works', href: '#journey' },
    { label: 'About', href: '#trust' },
  ];

  return (
    <div className="min-h-screen w-full overflow-x-hidden flex flex-col bg-[#F8FAFC] dark:bg-[#020617] text-[#071B33] dark:text-[#F8FAFC] transition-colors">
      {isLanding ? (
        <header
          className={`fixed top-0 inset-x-0 z-40 transition-all duration-300 ${
            scrolled
              ? 'py-2.5 bg-[#020617]/85 backdrop-blur-xl border-b border-white/10 shadow-lg text-white'
              : 'py-4 bg-gradient-to-b from-[#020617]/75 to-transparent text-white'
          }`}
        >
          <div className="max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-10 flex items-center justify-between gap-4">
            <Link to="/" className="flex items-center gap-2.5 shrink-0">
              <div className="w-9 h-9 rounded-xl bg-[#00D084] flex items-center justify-center text-[#03090C] shadow-md">
                <Heart className="w-4.5 h-4.5" />
              </div>
              <div className="leading-tight">
                <span className="font-display font-extrabold text-base tracking-tight text-white block">
                  Bharat <span className="text-[#00D084]">HealthConnect</span>
                </span>
                <span className="text-[10px] font-mono font-semibold text-slate-300 tracking-wide hidden sm:block">
                  Team HEALTH SYNC
                </span>
              </div>
            </Link>

            <nav aria-label="Landing Navigation" className="hidden lg:flex items-center gap-6">
              {landingLinks.map((item) => (
                <a
                  key={item.href}
                  href={item.href}
                  className="text-xs font-semibold text-slate-200 hover:text-[#22D3EE] transition-colors whitespace-nowrap"
                >
                  {item.label}
                </a>
              ))}
            </nav>

            <div className="flex items-center gap-2 sm:gap-2.5 shrink-0">
              <button
                type="button"
                onClick={triggerOpenSosModal}
                aria-label="Emergency SOS 112"
                className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl text-xs font-black bg-[#DC2626] hover:bg-red-700 text-white shadow-xs transition-colors"
              >
                <span className="w-2 h-2 rounded-full bg-white animate-pulse" />
                <span>SOS</span>
              </button>
              <Link
                to="/login"
                className="hidden sm:inline-flex items-center px-3.5 py-2 rounded-xl text-xs font-semibold text-white bg-white/10 hover:bg-white/20 border border-white/15 transition-colors"
              >
                Login
              </Link>
              <Link
                to="/experience"
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-extrabold bg-[#00D084] hover:bg-[#00b874] text-[#03090C] shadow-[0_0_20px_rgba(0,208,132,0.35)] transition-colors"
              >
                <Sparkles className="w-3.5 h-3.5" />
                <span>Experience Live Demo</span>
              </Link>
              <button
                type="button"
                onClick={() => setMobileOpen((prev) => !prev)}
                aria-label="Toggle Menu"
                className="lg:hidden p-2 rounded-xl bg-white/10 text-white hover:bg-white/20"
              >
                {mobileOpen ? <X className="w-4 h-4" /> : <Menu className="w-4 h-4" />}
              </button>
            </div>
          </div>

          {mobileOpen && (
            <div className="lg:hidden mt-2 mx-4 rounded-2xl bg-[#071B33]/95 backdrop-blur-xl border border-white/15 p-4 space-y-2 shadow-2xl">
              {landingLinks.map((item) => (
                <a
                  key={item.href}
                  href={item.href}
                  onClick={() => setMobileOpen(false)}
                  className="block px-3 py-2 rounded-xl text-xs font-semibold text-slate-200 hover:bg-white/10"
                >
                  {item.label}
                </a>
              ))}
              <div className="pt-2 border-t border-white/10 flex items-center gap-2">
                <Link
                  to="/login"
                  onClick={() => setMobileOpen(false)}
                  className="flex-1 text-center py-2 rounded-xl bg-white/10 text-xs font-bold text-white"
                >
                  Login
                </Link>
                <Link
                  to="/roles"
                  onClick={() => setMobileOpen(false)}
                  className="flex-1 text-center py-2 rounded-xl bg-[#0D9488] text-xs font-bold text-white"
                >
                  28 Dashboards
                </Link>
              </div>
            </div>
          )}
        </header>
      ) : (
        <Navbar />
      )}

      <main className="flex-1">
        <Outlet />
      </main>

      {/* Reusable Public Footer (Section 10) */}
      <footer className="bg-[#020617] text-slate-300 pt-16 pb-12 border-t border-slate-800/80">
        <div className="max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-10">
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-5 gap-10 pb-12 border-b border-slate-800">
            <div className="lg:col-span-2 space-y-4">
              <div className="flex items-center gap-2.5">
                <div className="w-9 h-9 rounded-xl bg-[#0D9488] flex items-center justify-center text-white shadow">
                  <Heart className="w-5 h-5 fill-white/20" />
                </div>
                <div>
                  <span className="font-display font-bold text-lg tracking-tight text-white block">
                    Bharat <span className="text-[#22D3EE]">HealthConnect</span>
                  </span>
                  <span className="text-[11px] font-semibold text-[#CCFBF1]/80">
                    One Nation. One Connected Healthcare Ecosystem. &bull; Team HEALTH SYNC
                  </span>
                </div>
              </div>
              <p className="text-xs text-slate-400 leading-relaxed max-w-md">
                Unified connected healthcare architecture integrating patients, clinicians, hospitals, pharmacies, diagnostic laboratories, emergency response, and responsible AI assistance.
              </p>
              <div className="flex flex-wrap items-center gap-2.5 pt-1">
                <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-slate-900 text-[#22D3EE] text-[11px] font-semibold border border-slate-700">
                  <Shield className="w-3.5 h-3.5" />
                  Consent-Gated RBAC
                </span>
                <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-slate-900 text-[#CCFBF1] text-[11px] font-semibold border border-slate-700">
                  <Lock className="w-3.5 h-3.5" />
                  Firebase Auth &amp; Private Storage
                </span>
              </div>
            </div>

            <div>
              <h2 className="text-xs font-bold uppercase tracking-wider text-white mb-4">Healthcare Modules</h2>
              <ul className="space-y-2 text-xs text-slate-400">
                <li><Link to="/patient" className="hover:text-[#22D3EE] transition-colors">Patient Portal &amp; PHR</Link></li>
                <li><Link to="/doctor" className="hover:text-[#22D3EE] transition-colors">Doctor Clinical Workspace</Link></li>
                <li><Link to="/hospital" className="hover:text-[#22D3EE] transition-colors">Hospital Command Center</Link></li>
                <li><Link to="/pharmacy" className="hover:text-[#22D3EE] transition-colors">Smart Pharmacy &amp; QR Stock</Link></li>
                <li><Link to="/laboratory" className="hover:text-[#22D3EE] transition-colors">Diagnostic Laboratory</Link></li>
                <li><Link to="/assistant" className="hover:text-[#22D3EE] transition-colors">HealthConnect AI Copilot</Link></li>
              </ul>
            </div>

            <div>
              <h2 className="text-xs font-bold uppercase tracking-wider text-white mb-4">Evaluators &amp; Architecture</h2>
              <ul className="space-y-2 text-xs text-slate-400">
                <li>
                  <Link to="/experience" className="text-[#22D3EE] hover:underline font-semibold inline-flex items-center gap-1">
                    <Sparkles className="w-3.5 h-3.5" />
                    <span>Guided Evaluator Demo</span>
                  </Link>
                </li>
                <li>
                  <Link to="/experience#architecture" className="hover:text-[#22D3EE] transition-colors inline-flex items-center gap-1">
                    <Layers className="w-3.5 h-3.5" />
                    <span>Project Architecture</span>
                  </Link>
                </li>
                <li><Link to="/roles" className="hover:text-[#22D3EE] transition-colors">All 28 Role Dashboards</Link></li>
                <li><Link to="/hospitals" className="hover:text-[#22D3EE] transition-colors">Hospital Discovery</Link></li>
                <li><Link to="/vision" className="hover:text-[#22D3EE] transition-colors">Medical Computer Vision</Link></li>
              </ul>
            </div>

            <div>
              <h2 className="text-xs font-bold uppercase tracking-wider text-rose-300 mb-4 flex items-center gap-1.5">
                <PhoneCall className="w-3.5 h-3.5" />
                Emergency &amp; Support
              </h2>
              <ul className="space-y-2 text-xs text-slate-400">
                <li className="flex items-center justify-between text-white font-medium bg-slate-900 p-2 rounded-xl border border-slate-800">
                  <span>National Emergency</span>
                  <strong className="text-[#DC2626]">112</strong>
                </li>
                <li className="flex items-center justify-between text-white font-medium bg-slate-900 p-2 rounded-xl border border-slate-800">
                  <span>Medical Ambulance</span>
                  <strong className="text-[#DC2626]">108</strong>
                </li>
                <li className="pt-1 text-[11px] text-slate-400">
                  Team HEALTH SYNC &bull; India Digital Health Hackathon Architecture
                </li>
              </ul>
            </div>
          </div>

          <div className="pt-8 flex flex-col sm:flex-row items-center justify-between text-xs text-slate-500 gap-4">
            <p>&copy; 2026 Bharat HealthConnect &bull; Built by Team HEALTH SYNC. Demonstration platform using synthetic health profiles alongside live APIs.</p>
            <div className="flex flex-wrap items-center gap-5">
              <Link to="/experience#responsible-ai" className="hover:text-slate-300">Responsible AI Statement</Link>
              <Link to="/patient/profile" className="hover:text-slate-300">Consent &amp; Privacy Controls</Link>
              <Link to="/login" className="text-[#22D3EE] hover:underline font-semibold">Portal Sign In</Link>
            </div>
          </div>
        </div>
      </footer>

      <ToastContainer />
      <AIAssistantModal />
    </div>
  );
};
