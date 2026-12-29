import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import { mockHospitals } from '../../data/mockHospitals';
import { GoogleMapPlaceholder } from '../../components/common/GoogleMapPlaceholder';
import { useApp } from '../../context/AppContext';
import { t } from '../../utils/i18n';
import {
  Search,
  MapPin,
  Building2,
  Navigation,
  Star,
  ShieldAlert,
  Calendar,
} from 'lucide-react';

export const HospitalDiscoveryPage: React.FC = () => {
  const { language } = useApp();
  const [searchTerm, setSearchTerm] = useState('');
  const [selectedType, setSelectedType] = useState<string>('All');
  const [selectedCity, setSelectedCity] = useState<string>('All');
  const [selectedSpecialty, setSelectedSpecialty] = useState<string>('All');

  const filteredHospitals = mockHospitals.filter((h) => {
    const matchesSearch =
      h.name.toLowerCase().includes(searchTerm.toLowerCase()) ||
      h.city.toLowerCase().includes(searchTerm.toLowerCase()) ||
      h.specialties.some((s) => s.toLowerCase().includes(searchTerm.toLowerCase()));
    const matchesType = selectedType === 'All' || h.type === selectedType;
    const matchesCity = selectedCity === 'All' || h.city.toLowerCase() === selectedCity.toLowerCase();
    const matchesSpecialty = selectedSpecialty === 'All' || h.specialties.includes(selectedSpecialty);

    return matchesSearch && matchesType && matchesCity && matchesSpecialty;
  });

  const allSpecialties = Array.from(new Set(mockHospitals.flatMap((h) => h.specialties)));

  return (
    <div className="max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-6">
      {/* Header & Compact Filters */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-[11px] font-mono font-bold uppercase tracking-wider text-teal-700 dark:text-[#22D3EE]">
              Map-First Healthcare Discovery (40% Search / 60% Interactive Map)
            </span>
            <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-amber-50 text-amber-800 border border-amber-200">
              Demo Directory Catalog
            </span>
          </div>
          <h1 className="font-display text-2xl sm:text-3xl font-extrabold text-[#080F20] dark:text-white tracking-tight flex items-center gap-2 mt-1">
            <Building2 className="w-6 h-6 text-[#0D9488]" />
            <span>{t('hospitalDiscoveryTitle', language)}</span>
          </h1>
          <p className="text-xs text-[#475569] dark:text-slate-400 mt-1">
            Locate participating tertiary care hospitals, filter specialties, inspect availability, and book appointments.
          </p>
        </div>

        {(searchTerm || selectedType !== 'All' || selectedCity !== 'All' || selectedSpecialty !== 'All') && (
          <button
            type="button"
            onClick={() => {
              setSearchTerm('');
              setSelectedType('All');
              setSelectedCity('All');
              setSelectedSpecialty('All');
            }}
            className="self-start px-3.5 py-2 rounded-xl bg-white dark:bg-[#101C26] border border-slate-200 dark:border-slate-700 text-xs font-bold text-[#2563EB] hover:underline"
          >
            Reset Filters ({filteredHospitals.length} shown)
          </button>
        )}
      </div>

      {/* Filter Bar */}
      <div className="bg-white dark:bg-[#101C26] p-4 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-subtle grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="relative">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-3" />
          <input
            type="text"
            placeholder="Search hospital, city, specialty..."
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            className="w-full pl-9 pr-3 py-2 bg-[#F5F7FA] dark:bg-[#080F20] border border-slate-200 dark:border-slate-700 rounded-xl text-xs sm:text-sm focus:outline-hidden focus:ring-2 focus:ring-[#0D9488]"
          />
        </div>

        <select
          value={selectedCity}
          onChange={(e) => setSelectedCity(e.target.value)}
          aria-label="Filter by city"
          className="w-full p-2 bg-[#F5F7FA] dark:bg-[#080F20] border border-slate-200 dark:border-slate-700 rounded-xl text-xs sm:text-sm"
        >
          <option value="All">All Cities</option>
          <option value="Hyderabad">Hyderabad</option>
          <option value="Bengaluru">Bengaluru</option>
          <option value="Delhi">Delhi NCR</option>
          <option value="Chennai">Chennai</option>
          <option value="Mumbai">Mumbai</option>
          <option value="Visakhapatnam">Visakhapatnam</option>
        </select>

        <select
          value={selectedType}
          onChange={(e) => setSelectedType(e.target.value)}
          aria-label="Filter by hospital type"
          className="w-full p-2 bg-[#F5F7FA] dark:bg-[#080F20] border border-slate-200 dark:border-slate-700 rounded-xl text-xs sm:text-sm"
        >
          <option value="All">All Types (Govt &amp; Private)</option>
          <option value="Government">Government Hospitals</option>
          <option value="Private">Private Hospitals</option>
          <option value="Autonomous">Autonomous / Apex Institutes</option>
        </select>

        <select
          value={selectedSpecialty}
          onChange={(e) => setSelectedSpecialty(e.target.value)}
          aria-label="Filter by specialty"
          className="w-full p-2 bg-[#F5F7FA] dark:bg-[#080F20] border border-slate-200 dark:border-slate-700 rounded-xl text-xs sm:text-sm"
        >
          <option value="All">All Specialties</option>
          {allSpecialties.map((spec) => (
            <option key={spec} value={spec}>
              {spec}
            </option>
          ))}
        </select>
      </div>

      {/* DESKTOP MAP-FIRST LAYOUT: Left 40% (5 cols) Results + Right 60% (7 cols) Sticky Interactive Map */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <div className="lg:col-span-5 space-y-4 lg:max-h-[760px] lg:overflow-y-auto pr-1">
          {filteredHospitals.length === 0 ? (
            <div className="p-8 text-center rounded-2xl bg-white dark:bg-[#101C26] border border-slate-200 dark:border-slate-800 text-xs text-slate-500">
              No participating hospitals match your current filters.
            </div>
          ) : (
            filteredHospitals.map((hospital) => {
              const directionsUrl = `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(
                hospital.name + ' ' + hospital.address
              )}`;

              return (
                <div
                  key={hospital.id}
                  className="bg-white dark:bg-[#101C26] rounded-2xl border border-slate-200 dark:border-slate-800 overflow-hidden shadow-subtle hover:border-[#0D9488] transition-all p-4 space-y-3"
                >
                  <div className="flex gap-3.5">
                    <img
                      src={hospital.image}
                      alt={hospital.name}
                      className="w-20 h-20 rounded-xl object-cover bg-slate-100 shrink-0"
                    />
                    <div className="min-w-0 flex-1 space-y-1">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200">
                          {hospital.type}
                        </span>
                        {hospital.emergencyAvailable && (
                          <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-rose-600 text-white inline-flex items-center gap-1">
                            <ShieldAlert className="w-3 h-3" /> 24x7 Trauma
                          </span>
                        )}
                        <span className="ml-auto inline-flex items-center gap-1 text-[11px] font-bold text-amber-800 dark:text-amber-300">
                          <Star className="w-3 h-3 fill-amber-500 text-amber-600" /> {hospital.rating}
                        </span>
                      </div>

                      <h2 className="font-bold text-sm text-[#080F20] dark:text-white truncate">{hospital.name}</h2>
                      <p className="text-[11px] text-[#475569] dark:text-slate-300 flex items-center gap-1 min-w-0">
                        <MapPin className="w-3 h-3 text-teal-700 shrink-0" />
                        <span className="truncate">
                          {hospital.address}, {hospital.city}
                        </span>
                      </p>
                    </div>
                  </div>

                  <div className="flex flex-wrap gap-1">
                    {hospital.specialties.slice(0, 3).map((spec) => (
                      <span
                        key={spec}
                        className="px-2 py-0.5 text-[10px] font-semibold bg-teal-50 dark:bg-teal-950/60 text-[#0D9488] dark:text-[#22D3EE] rounded-md"
                      >
                        {spec}
                      </span>
                    ))}
                  </div>

                  <div className="flex items-center justify-between pt-2 border-t border-slate-100 dark:border-slate-800 text-xs">
                    <span className="text-[11px] text-slate-500">
                      Capacity: <strong>{hospital.bedCapacity}</strong> &bull; Avail (Demo):{' '}
                      <strong className="text-[#16A34A]">{hospital.availableBedsDemo}</strong>
                    </span>
                    <div className="flex items-center gap-2">
                      <a
                        href={directionsUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="p-1.5 rounded-lg bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 hover:bg-slate-200"
                        title="Get Directions"
                      >
                        <Navigation className="w-3.5 h-3.5 text-[#2563EB]" />
                      </a>
                      <Link
                        to={`/hospitals/${hospital.id}`}
                        className="px-3 py-1.5 rounded-xl bg-[#2563EB] hover:bg-[#1D4ED8] text-white font-bold inline-flex items-center gap-1 text-[11px]"
                      >
                        <Calendar className="w-3 h-3" />
                        <span>Details &amp; Book</span>
                      </Link>
                    </div>
                  </div>
                </div>
              );
            })
          )}
        </div>

        {/* Right 60%: Sticky Interactive Google Maps Workspace */}
        <div className="lg:col-span-7 lg:sticky lg:top-20">
          <GoogleMapPlaceholder hospitals={filteredHospitals} />
        </div>
      </div>
    </div>
  );
};
