import React, { useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { api } from '../../services/api';
import { MedicalCategory } from '../../types';
import { AppointmentBookingModal } from '../../components/patient/AppointmentBookingModal';
import { useApp } from '../../context/AppContext';
import { SPEECH_LANG_MAP, t } from '../../utils/i18n';
import {
  getCategoryIcon,
  getLocalizedCategoryDescription,
  getLocalizedCategoryName,
} from '../../utils/categoryIcons';
import {
  Activity,
  AlertTriangle,
  Building2,
  Calendar,
  CheckCircle2,
  Filter,
  HeartPulse,
  Languages,
  Loader2,
  MapPin,
  Mic,
  MicOff,
  RotateCcw,
  Search,
  Sparkles,
  Star,
  Stethoscope,
  X,
} from 'lucide-react';

export const DoctorSearchPage: React.FC = () => {
  const [searchParams, setSearchParams] = useSearchParams();
  const { setIsAiModalOpen, language, showToast } = useApp();

  const initialCategoryParam = searchParams.get('category') || 'all';
  const symptomParam = searchParams.get('symptom') || '';

  const [categories, setCategories] = useState<MedicalCategory[]>([]);
  const [categorySearch, setCategorySearch] = useState('');
  const [selectedCategoryId, setSelectedCategoryId] = useState<string>(initialCategoryParam);

  const [doctors, setDoctors] = useState<any[]>([]);
  const [hospitalsList, setHospitalsList] = useState<any[]>([]);
  const [loadingCategories, setLoadingCategories] = useState(true);
  const [loadingDoctors, setLoadingDoctors] = useState(true);

  // 9 Doctor Filters
  const [searchTerm, setSearchTerm] = useState('');
  const [selectedSymptom, setSelectedSymptom] = useState<string>(symptomParam);
  const [selectedHospitalId, setSelectedHospitalId] = useState<string>('all');
  const [selectedCity, setSelectedCity] = useState<string>('all');
  const [selectedSpecialty, setSelectedSpecialty] = useState<string>('all');
  const [maxFee, setMaxFee] = useState<string>('');
  const [minExperience, setMinExperience] = useState<string>('');
  const [availableDate, setAvailableDate] = useState<string>('');
  const [selectedLanguage, setSelectedLanguage] = useState<string>('all');
  const [selectedConsultType, setSelectedConsultType] = useState<string>('all');

  // AI Category Recommender state
  const [aiSymptomInput, setAiSymptomInput] = useState<string>(symptomParam);
  const [aiLoading, setAiLoading] = useState(false);
  const [aiRecommendation, setAiRecommendation] = useState<any>(null);
  const [listeningVoice, setListeningVoice] = useState(false);

  // 7-step Booking Modal state
  const [bookingModalOpen, setBookingModalOpen] = useState(false);
  const [modalCategoryId, setModalCategoryId] = useState<string | undefined>(undefined);
  const [modalDoctorId, setModalDoctorId] = useState<string | undefined>(undefined);

  useEffect(() => {
    Promise.all([api.get('/v1/categories'), api.get('/hospitals')]).then(([catRes, hospRes]: any[]) => {
      if (catRes.success && Array.isArray(catRes.categories)) {
        setCategories(catRes.categories);
      }
      if (hospRes.success && Array.isArray(hospRes.hospitals)) {
        setHospitalsList(hospRes.hospitals);
      }
      setLoadingCategories(false);
    });
  }, []);

  useEffect(() => {
    if (symptomParam) {
      setSelectedSymptom(symptomParam);
      setAiSymptomInput(symptomParam);
    }
  }, [symptomParam]);

  useEffect(() => {
    const controller = new AbortController();
    setLoadingDoctors(true);
    const params = new URLSearchParams();
    if (searchTerm.trim()) params.set('search', searchTerm.trim());
    if (selectedSymptom.trim()) params.set('symptom', selectedSymptom.trim());
    if (selectedHospitalId !== 'all') params.set('hospitalId', selectedHospitalId);
    if (selectedCity !== 'all') params.set('city', selectedCity);
    if (selectedSpecialty !== 'all') params.set('specialty', selectedSpecialty);
    if (maxFee) params.set('maxFee', maxFee);
    if (minExperience) params.set('minExperience', minExperience);
    if (availableDate) params.set('date', availableDate);
    if (selectedLanguage !== 'all') params.set('language', selectedLanguage);
    if (selectedConsultType !== 'all') params.set('consultationType', selectedConsultType);

    const endpoint =
      selectedCategoryId && selectedCategoryId !== 'all'
        ? `/v1/categories/${encodeURIComponent(selectedCategoryId)}/doctors?${params.toString()}`
        : `/v1/appointments/doctors?${params.toString()}`;

    api
      .get(endpoint)
      .then((res: any) => {
        if (!controller.signal.aborted) {
          if (res.success && Array.isArray(res.doctors)) {
            setDoctors(res.doctors);
          } else {
            setDoctors([]);
          }
        }
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoadingDoctors(false);
      });

    return () => controller.abort();
  }, [
    selectedCategoryId,
    searchTerm,
    selectedSymptom,
    selectedHospitalId,
    selectedCity,
    selectedSpecialty,
    maxFee,
    minExperience,
    availableDate,
    selectedLanguage,
    selectedConsultType,
  ]);

  const handleRunAiRecommend = async (overrideText?: string) => {
    const text = (overrideText ?? aiSymptomInput).trim();
    if (!text) {
      showToast('Please enter or speak your symptoms first.', 'warning');
      return;
    }
    setAiLoading(true);
    try {
      const res: any = await api.post('/v1/ai/recommend-category', {
        symptoms: text,
        language,
      });
      if (res.success) {
        setAiRecommendation(res);
        setSelectedSymptom(text);
        if (!res.redFlagTriggered && res.recommendedCategory?.id) {
          setSelectedCategoryId(res.recommendedCategory.id);
        }
      } else {
        showToast(res.message || 'Unable to recommend specialty.', 'error');
      }
    } finally {
      setAiLoading(false);
    }
  };

  const handleVoiceSymptomInput = () => {
    const SpeechRec = (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;
    if (!SpeechRec) {
      showToast('Voice recognition is not supported in this browser. Type symptoms directly.', 'info');
      return;
    }
    try {
      const rec = new SpeechRec();
      rec.lang = SPEECH_LANG_MAP[language] || 'en-IN';
      rec.interimResults = false;
      rec.maxAlternatives = 1;
      setListeningVoice(true);
      rec.onresult = (event: any) => {
        const transcript = event.results?.[0]?.[0]?.transcript || '';
        setAiSymptomInput(transcript);
        setListeningVoice(false);
        if (transcript) {
          handleRunAiRecommend(transcript);
        }
      };
      rec.onerror = () => {
        setListeningVoice(false);
        showToast('Could not capture voice audio cleanly. Please type your symptoms.', 'warning');
      };
      rec.onend = () => setListeningVoice(false);
      rec.start();
    } catch {
      setListeningVoice(false);
    }
  };

  const handleResetFilters = () => {
    setSelectedCategoryId('all');
    setSearchTerm('');
    setSelectedSymptom('');
    setSelectedHospitalId('all');
    setSelectedCity('all');
    setSelectedSpecialty('all');
    setMaxFee('');
    setMinExperience('');
    setAvailableDate('');
    setSelectedLanguage('all');
    setSelectedConsultType('all');
    setAiRecommendation(null);
    setAiSymptomInput('');
    setSearchParams({});
  };

  const handleBookCategory = (catId: string) => {
    setModalCategoryId(catId);
    setModalDoctorId(undefined);
    setBookingModalOpen(true);
  };

  const handleBookDoctor = (doc: any) => {
    setModalDoctorId(doc.id);
    setModalCategoryId(doc.categoryId || (selectedCategoryId !== 'all' ? selectedCategoryId : undefined));
    setBookingModalOpen(true);
  };

  const visibleCategories = useMemo(() => {
    const q = categorySearch.trim().toLowerCase();
    if (!q) return categories;
    return categories.filter(
      (c) =>
        c.name.toLowerCase().includes(q) ||
        c.nameHi.toLowerCase().includes(q) ||
        c.nameTe.toLowerCase().includes(q) ||
        c.description.toLowerCase().includes(q) ||
        c.specialties.some((s) => s.toLowerCase().includes(q))
    );
  }, [categories, categorySearch]);

  const uniqueCities = useMemo(() => {
    const s = new Set<string>();
    hospitalsList.forEach((h) => h.city && s.add(h.city));
    return Array.from(s);
  }, [hospitalsList]);

  const selectedCategoryObj = useMemo(
    () => categories.find((c) => c.id === selectedCategoryId) || null,
    [categories, selectedCategoryId]
  );

  return (
    <div className="space-y-6 pb-12 min-w-0">
      {/* Header */}
      <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
        <div className="min-w-0">
          <h1 className="text-xl sm:text-2xl font-bold text-slate-900 tracking-tight flex items-center gap-2">
            <Stethoscope className="w-6 h-6 text-teal-600 shrink-0" />
            <span>{t('doctorDirectoryTitle', language)}</span>
          </h1>
          <p className="text-xs text-slate-500 mt-1">
            {t('medicalCategoriesSub', language)}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => {
              setModalCategoryId(selectedCategoryId !== 'all' ? selectedCategoryId : undefined);
              setModalDoctorId(undefined);
              setBookingModalOpen(true);
            }}
            className="px-4 py-2 bg-teal-600 hover:bg-teal-700 text-white text-xs font-bold rounded-xl shadow-xs flex items-center gap-1.5"
          >
            <Calendar className="w-4 h-4" />
            <span>{t('bookByCategory', language)}</span>
          </button>

          <button
            type="button"
            onClick={() => setIsAiModalOpen(true)}
            className="px-3.5 py-2 bg-teal-50 hover:bg-teal-100 text-teal-800 text-xs font-semibold rounded-xl border border-teal-200 flex items-center gap-1.5 transition-colors"
          >
            <Sparkles className="w-4 h-4 text-teal-600" />
            <span>{t('askAiTriage', language)}</span>
          </button>
        </div>
      </div>

      {/* AI SYMPTOM-BASED CATEGORY RECOMMENDER (VOICE + MULTILINGUAL) */}
      <div className="bg-gradient-to-br from-teal-900 to-medblue-950 text-white rounded-3xl p-5 sm:p-6 shadow-elevated space-y-4">
        <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-2">
          <div>
            <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wider bg-teal-500/20 text-teal-300 border border-teal-500/30">
              <HeartPulse className="w-3.5 h-3.5" />
              {t('aiRecommendTitle', language)}
            </span>
            <h2 className="text-base sm:text-lg font-bold mt-1.5">
              Describe your symptoms (English, తెలుగు, हिन्दी) for specialty guidance
            </h2>
          </div>
        </div>

        <div className="flex flex-col sm:flex-row gap-2.5">
          <div className="relative flex-1">
            <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-3.5" />
            <input
              type="text"
              value={aiSymptomInput}
              onChange={(e) => setAiSymptomInput(e.target.value)}
              onKeyDown={(e) => e.key === 'Enter' && handleRunAiRecommend()}
              placeholder="e.g., skin rash on forearm, knee discomfort, dental checkup, diabetes follow-up..."
              className="w-full pl-10 pr-9 py-3 bg-white text-slate-900 placeholder:text-slate-400 rounded-2xl text-xs sm:text-sm font-medium focus:outline-hidden focus:ring-2 focus:ring-teal-400"
            />
            {aiSymptomInput && (
              <button
                type="button"
                aria-label="Clear symptom text"
                onClick={() => {
                  setAiSymptomInput('');
                  setAiRecommendation(null);
                  setSelectedSymptom('');
                }}
                className="absolute right-3 top-3.5 text-slate-400 hover:text-slate-600"
              >
                <X className="w-4 h-4" />
              </button>
            )}
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={handleVoiceSymptomInput}
              className={`px-3.5 py-3 rounded-2xl text-xs font-bold border flex items-center gap-1.5 transition-colors ${
                listeningVoice
                  ? 'bg-rose-600 border-rose-500 text-white animate-pulse'
                  : 'bg-white/15 hover:bg-white/25 border-white/20 text-white'
              }`}
            >
              {listeningVoice ? <MicOff className="w-4 h-4" /> : <Mic className="w-4 h-4" />}
              <span>{listeningVoice ? t('voiceInputListening', language) : t('speakSymptomsBtn', language)}</span>
            </button>

            <button
              type="button"
              onClick={() => handleRunAiRecommend()}
              disabled={aiLoading}
              className="px-4 py-3 bg-teal-400 hover:bg-teal-300 text-slate-950 rounded-2xl text-xs font-extrabold flex items-center gap-1.5 transition-colors disabled:opacity-60"
            >
              {aiLoading ? <Loader2 className="w-4 h-4 animate-spin" /> : <Sparkles className="w-4 h-4" />}
              <span>{t('aiRecommendBtn', language)}</span>
            </button>
          </div>
        </div>

        {/* AI Output: Red-Flag Emergency Bypass OR Recommended Specialty */}
        {aiRecommendation && aiRecommendation.redFlagTriggered && (
          <div className="p-4 rounded-2xl bg-rose-600/95 border border-rose-300 text-white space-y-2">
            <div className="flex items-center gap-2 font-extrabold text-xs sm:text-sm">
              <AlertTriangle className="w-5 h-5 shrink-0" />
              <span>{t('emergencyBypassNotice', language)}</span>
            </div>
            <p className="text-xs leading-relaxed text-rose-50">{aiRecommendation.urgentEmergencyGuidance}</p>
            <div className="flex flex-wrap gap-2 pt-1">
              <a href="tel:112" className="px-3.5 py-1.5 rounded-xl bg-white text-rose-700 font-extrabold text-xs">
                Call 112 (Emergency)
              </a>
              <a href="tel:108" className="px-3.5 py-1.5 rounded-xl bg-rose-900 text-white font-extrabold text-xs">
                Call 108 (Ambulance)
              </a>
            </div>
          </div>
        )}

        {aiRecommendation && !aiRecommendation.redFlagTriggered && aiRecommendation.recommendedCategory && (
          <div className="p-4 rounded-2xl bg-white/10 border border-white/20 space-y-2 text-xs">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Activity className="w-4 h-4 text-teal-300 shrink-0" />
                <span>
                  Suggested Specialty:{' '}
                  <strong className="text-teal-200">{getLocalizedCategoryName(aiRecommendation.recommendedCategory, language)}</strong>
                </span>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => handleBookCategory(aiRecommendation.recommendedCategory.id)}
                  className="px-3 py-1.5 rounded-xl bg-teal-400 text-slate-950 font-bold text-[11px]"
                >
                  {t('bookByCategory', language)}
                </button>
                <select
                  aria-label={t('manualChangeSpecialty', language)}
                  value={selectedCategoryId}
                  onChange={(e) => setSelectedCategoryId(e.target.value)}
                  className="px-2.5 py-1.5 rounded-xl bg-slate-900/90 text-white border border-white/20 text-[11px]"
                >
                  <option value="all">All Categories</option>
                  {categories.map((c) => (
                    <option key={c.id} value={c.id}>
                      {getLocalizedCategoryName(c, language)}
                    </option>
                  ))}
                </select>
              </div>
            </div>
            <p className="text-[11px] text-teal-100 leading-relaxed">{aiRecommendation.explanation}</p>
            <p className="text-[10px] text-slate-300">{aiRecommendation.disclaimer}</p>
          </div>
        )}
      </div>

      {/* CATEGORY DASHBOARD CARDS SECTION */}
      <div className="bg-white rounded-3xl border border-slate-200 p-5 sm:p-6 shadow-card space-y-4">
        <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3">
          <div>
            <h2 className="text-base sm:text-lg font-bold text-slate-900">{t('medicalCategoriesTitle', language)}</h2>
            <p className="text-xs text-slate-500">
              {categories.length} active clinical categories powered by Firestore
            </p>
          </div>

          <div className="flex items-center gap-2 w-full sm:w-72">
            <div className="relative flex-1">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
              <input
                type="text"
                value={categorySearch}
                onChange={(e) => setCategorySearch(e.target.value)}
                placeholder={t('searchCategoriesPlaceholder', language)}
                className="w-full pl-9 pr-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs focus:outline-hidden focus:ring-2 focus:ring-teal-500"
              />
            </div>
            {selectedCategoryId !== 'all' && (
              <button
                type="button"
                onClick={() => setSelectedCategoryId('all')}
                className="px-2.5 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-[11px] font-bold text-slate-700 shrink-0"
              >
                All
              </button>
            )}
          </div>
        </div>

        {loadingCategories ? (
          <div className="py-8 text-center text-xs text-slate-500 flex items-center justify-center gap-2">
            <Loader2 className="w-4 h-4 animate-spin text-teal-600" />
            <span>Loading medical categories...</span>
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
            {visibleCategories.map((cat) => {
              const Icon = getCategoryIcon(cat.icon);
              const isSelected = selectedCategoryId === cat.id;
              return (
                <div
                  key={cat.id}
                  className={`rounded-2xl border p-4 transition-all flex flex-col justify-between gap-3 ${
                    isSelected
                      ? 'bg-teal-50/70 border-teal-500 ring-2 ring-teal-500/20 shadow-sm'
                      : 'bg-slate-50/70 border-slate-200 hover:border-teal-300 hover:bg-white'
                  }`}
                >
                  <button
                    type="button"
                    onClick={() => setSelectedCategoryId(isSelected ? 'all' : cat.id)}
                    className="text-left space-y-2 w-full"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div className="w-9 h-9 rounded-xl bg-teal-100 text-teal-700 flex items-center justify-center shrink-0">
                        <Icon className="w-5 h-5" />
                      </div>
                      <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-white border border-slate-200 text-slate-600">
                        {cat.doctorCount} {t('doctorsCountLabel', language)} &bull; {cat.hospitalCount} {t('hospitalsCountLabel', language)}
                      </span>
                    </div>
                    <h3 className="font-bold text-xs sm:text-sm text-slate-900">
                      {getLocalizedCategoryName(cat, language)}
                    </h3>
                    <p className="text-[11px] text-slate-500 line-clamp-2 leading-relaxed">
                      {getLocalizedCategoryDescription(cat, language)}
                    </p>
                  </button>

                  <div className="flex items-center justify-between gap-2 pt-2 border-t border-slate-200/70">
                    <button
                      type="button"
                      onClick={() => setSelectedCategoryId(isSelected ? 'all' : cat.id)}
                      className="text-[11px] font-bold text-slate-600 hover:text-teal-700"
                    >
                      {isSelected ? 'Showing Doctors' : 'Filter Doctors'}
                    </button>
                    <button
                      type="button"
                      onClick={() => handleBookCategory(cat.id)}
                      className="px-3 py-1.5 rounded-xl bg-teal-600 hover:bg-teal-700 text-white text-[11px] font-bold"
                    >
                      {t('bookByCategory', language)}
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* 9-CRITERIA DOCTOR FILTER BAR */}
      <div className="bg-white p-4 sm:p-5 rounded-3xl border border-slate-200 shadow-card space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2 text-xs font-bold text-slate-700">
            <Filter className="w-4 h-4 text-teal-600" />
            <span>
              Doctor Directory Filters
              {selectedCategoryObj ? ` — ${getLocalizedCategoryName(selectedCategoryObj, language)}` : ''}
            </span>
          </div>
          <button
            type="button"
            onClick={handleResetFilters}
            className="text-xs font-semibold text-teal-700 hover:underline inline-flex items-center gap-1"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span>{t('clearAllFilters', language)}</span>
          </button>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 text-xs">
          <div className="relative">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-3" />
            <input
              type="text"
              placeholder="Search doctor, hospital, symptom..."
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              className="w-full pl-8 pr-3 py-2 bg-slate-50 border border-slate-200 rounded-xl"
            />
          </div>

          <select
            aria-label="Category filter"
            value={selectedCategoryId}
            onChange={(e) => setSelectedCategoryId(e.target.value)}
            className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl"
          >
            <option value="all">All Categories ({categories.length})</option>
            {categories.map((c) => (
              <option key={c.id} value={c.id}>
                {getLocalizedCategoryName(c, language)}
              </option>
            ))}
          </select>

          <select
            aria-label="Hospital filter"
            value={selectedHospitalId}
            onChange={(e) => setSelectedHospitalId(e.target.value)}
            className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl"
          >
            <option value="all">All Hospitals</option>
            {hospitalsList.map((h) => (
              <option key={h.id} value={h.id}>
                {h.name}
              </option>
            ))}
          </select>

          <select
            aria-label={t('filterLocation', language)}
            value={selectedCity}
            onChange={(e) => setSelectedCity(e.target.value)}
            className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl"
          >
            <option value="all">{t('filterLocation', language)}: All</option>
            {uniqueCities.map((city) => (
              <option key={city} value={city}>
                {city}
              </option>
            ))}
          </select>

          <select
            aria-label="Specialization filter"
            value={selectedSpecialty}
            onChange={(e) => setSelectedSpecialty(e.target.value)}
            className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl"
          >
            <option value="all">All Specializations</option>
            {categories.map((c) => (
              <option key={c.id} value={c.name}>
                {c.name}
              </option>
            ))}
          </select>

          <select
            aria-label={t('filterMaxFee', language)}
            value={maxFee}
            onChange={(e) => setMaxFee(e.target.value)}
            className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl"
          >
            <option value="">{t('filterMaxFee', language)}: Any</option>
            <option value="500">Up to ₹500</option>
            <option value="700">Up to ₹700</option>
            <option value="1000">Up to ₹1,000</option>
          </select>

          <select
            aria-label={t('filterMinExperience', language)}
            value={minExperience}
            onChange={(e) => setMinExperience(e.target.value)}
            className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl"
          >
            <option value="">{t('filterMinExperience', language)}: Any</option>
            <option value="5">5+ Years</option>
            <option value="10">10+ Years</option>
            <option value="15">15+ Years</option>
          </select>

          <div className="grid grid-cols-2 gap-2">
            <input
              type="date"
              aria-label={t('filterAvailableDate', language)}
              value={availableDate}
              onChange={(e) => setAvailableDate(e.target.value)}
              className="w-full px-2.5 py-2 bg-slate-50 border border-slate-200 rounded-xl text-[11px]"
            />
            <select
              aria-label={t('filterLanguage', language)}
              value={selectedLanguage}
              onChange={(e) => setSelectedLanguage(e.target.value)}
              className="w-full px-2.5 py-2 bg-slate-50 border border-slate-200 rounded-xl text-[11px]"
            >
              <option value="all">Language: All</option>
              <option value="English">English</option>
              <option value="Telugu">Telugu</option>
              <option value="Hindi">Hindi</option>
              <option value="Kannada">Kannada</option>
              <option value="Tamil">Tamil</option>
            </select>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 pt-1 text-xs">
          <span className="text-[11px] font-semibold text-slate-500">{t('filterConsultType', language)}:</span>
          {['all', 'In-Person', 'Video Consultation', 'Follow-up'].map((ct) => (
            <button
              key={ct}
              type="button"
              onClick={() => setSelectedConsultType(ct)}
              className={`px-3 py-1 rounded-full text-[11px] font-semibold border transition-colors ${
                selectedConsultType === ct
                  ? 'bg-teal-600 text-white border-teal-600'
                  : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100'
              }`}
            >
              {ct === 'all' ? 'All Types' : ct}
            </button>
          ))}
        </div>
      </div>

      {/* DOCTOR RESULTS GRID */}
      {loadingDoctors ? (
        <div className="p-12 text-center bg-white rounded-3xl border border-slate-200 text-xs text-slate-500 flex items-center justify-center gap-2">
          <Loader2 className="w-5 h-5 animate-spin text-teal-600" />
          <span>Loading matching specialist doctors from Firestore...</span>
        </div>
      ) : doctors.length === 0 ? (
        <div className="p-10 text-center bg-white rounded-3xl border border-dashed border-slate-200 space-y-3">
          <Stethoscope className="w-10 h-10 text-slate-300 mx-auto" />
          <h3 className="text-sm font-bold text-slate-800">No doctors match the active filter combination</h3>
          <p className="text-xs text-slate-500 max-w-md mx-auto">
            Try resetting the date, consultation fee ceiling, or medical category filter.
          </p>
          <button
            type="button"
            onClick={handleResetFilters}
            className="px-4 py-2 bg-teal-600 hover:bg-teal-700 text-white text-xs font-bold rounded-xl"
          >
            {t('clearAllFilters', language)}
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {doctors.map((doc) => {
            const slots: string[] = doc.availabilityForDate?.availableSlots || doc.availableSlotsList || [];
            const symptomsList: string[] = doc.treatedSymptomsList || [];
            return (
              <div
                key={doc.id}
                className="bg-white rounded-3xl border border-slate-200 p-5 shadow-card hover:shadow-elevated transition-all flex flex-col justify-between min-w-0"
              >
                <div className="space-y-3">
                  <div className="flex items-start gap-3">
                    <div className="w-12 h-12 rounded-2xl bg-teal-100 text-teal-800 flex items-center justify-center font-bold shrink-0">
                      <Stethoscope className="w-6 h-6" />
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-1.5 flex-wrap">
                        <h3 className="font-bold text-sm sm:text-base text-slate-900">{doc.user?.fullName}</h3>
                        {doc.verified && (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-teal-50 text-teal-700 border border-teal-200">
                            <CheckCircle2 className="w-3 h-3" />
                            Verified
                          </span>
                        )}
                      </div>
                      <p className="text-xs font-semibold text-teal-700">{doc.specialty}</p>
                      <p className="text-[11px] text-slate-400">{doc.qualification}</p>
                      <div className="flex items-center gap-2 text-xs pt-1 text-slate-600">
                        <span className="inline-flex items-center gap-1 font-semibold">
                          <Star className="w-3.5 h-3.5 text-amber-400 fill-amber-400" />
                          {doc.rating || 4.8}
                        </span>
                        <span>&bull;</span>
                        <span>{doc.experienceYears}+ Years Exp</span>
                      </div>
                    </div>
                  </div>

                  <div className="bg-slate-50 p-3 rounded-2xl border border-slate-100 text-xs text-slate-600 space-y-1">
                    <div className="flex items-center gap-1.5">
                      <Building2 className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                      <span className="truncate">{doc.hospital?.name} ({doc.hospital?.city})</span>
                    </div>
                    <div className="flex items-center gap-1.5">
                      <Languages className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                      <span>{doc.languages}</span>
                    </div>
                  </div>

                  {symptomsList.length > 0 && (
                    <div className="flex flex-wrap gap-1">
                      {symptomsList.slice(0, 4).map((sym) => (
                        <span key={sym} className="px-2 py-0.5 text-[10px] bg-slate-100 text-slate-700 rounded-md border border-slate-200">
                          {sym}
                        </span>
                      ))}
                    </div>
                  )}

                  {slots.length > 0 && (
                    <div className="flex flex-wrap gap-1.5">
                      {slots.slice(0, 4).map((slot) => (
                        <span key={slot} className="px-2 py-0.5 rounded-md text-[10px] font-semibold bg-teal-50 text-teal-800 border border-teal-100">
                          {slot}
                        </span>
                      ))}
                    </div>
                  )}
                </div>

                <div className="pt-4 mt-4 border-t border-slate-100 flex items-center justify-between gap-3">
                  <div>
                    <span className="text-[10px] text-slate-400 block">Consultation Fee</span>
                    <strong className="text-base font-extrabold text-slate-900">₹{doc.consultationFee}</strong>
                  </div>
                  <button
                    type="button"
                    onClick={() => handleBookDoctor(doc)}
                    className="px-4 py-2 bg-teal-600 hover:bg-teal-700 text-white rounded-xl text-xs font-bold inline-flex items-center gap-1.5"
                  >
                    <Calendar className="w-4 h-4" />
                    <span>{t('bookByCategory', language)}</span>
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}

      <AppointmentBookingModal
        isOpen={bookingModalOpen}
        onClose={() => setBookingModalOpen(false)}
        preselectedCategoryId={modalCategoryId}
        preselectedDoctorId={modalDoctorId}
        initialSymptoms={selectedSymptom || aiSymptomInput}
      />
    </div>
  );
};
