import React, { useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useApp } from '../../context/AppContext';
import { api } from '../../services/api';
import { Appointment, AppointmentStatus, Language, MedicalCategory } from '../../types';
import { Modal } from '../common/Modal';
import { ClinicalVoiceBar } from '../common/ClinicalVoiceBar';
import { t } from '../../utils/i18n';
import { getCategoryIcon, getLocalizedCategoryDescription, getLocalizedCategoryName } from '../../utils/categoryIcons';
import {
  ArrowLeft,
  ArrowRight,
  Building2,
  Calendar,
  CheckCircle2,
  Clock,
  CreditCard,
  Loader2,
  MapPin,
  Search,
  Stethoscope,
  Ticket,
  User,
  Video,
  Repeat,
  AlertCircle,
} from 'lucide-react';

export interface AppointmentBookingModalProps {
  isOpen: boolean;
  onClose: () => void;
  preselectedCategoryId?: string;
  preselectedDoctorId?: string;
  preselectedHospitalId?: string;
  appointmentToReschedule?: Appointment;
  initialSymptoms?: string;
  onSuccess?: () => void;
}

type WizardStep = 1 | 2 | 3 | 4 | 5 | 6 | 7;
type ConsultationTypeOption = 'In-Person' | 'Video Consultation' | 'Follow-up';

function getTodayDateString(): string {
  const now = new Date();
  const ist = new Date(now.getTime() + 5.5 * 60 * 60 * 1000);
  return ist.toISOString().slice(0, 10);
}

function getNextBusinessDateString(): string {
  const d = new Date(Date.now() + 24 * 60 * 60 * 1000 + 5.5 * 60 * 60 * 1000);
  return d.toISOString().slice(0, 10);
}

export const AppointmentBookingModal: React.FC<AppointmentBookingModalProps> = ({
  isOpen,
  onClose,
  preselectedCategoryId,
  preselectedDoctorId,
  preselectedHospitalId,
  appointmentToReschedule,
  initialSymptoms,
  onSuccess,
}) => {
  const navigate = useNavigate();
  const { authUser, patientProfile, isAuthenticated, showToast, bookAppointment, rescheduleAppointment, language } = useApp();

  const [step, setStep] = useState<WizardStep>(1);
  const [categories, setCategories] = useState<MedicalCategory[]>([]);
  const [categorySearch, setCategorySearch] = useState('');
  const [loadingCategories, setLoadingCategories] = useState(false);

  const [selectedCategoryId, setSelectedCategoryId] = useState<string>('');
  const [hospitals, setHospitals] = useState<any[]>([]);
  const [loadingHospitals, setLoadingHospitals] = useState(false);
  const [selectedHospitalId, setSelectedHospitalId] = useState<string>('');

  const [doctors, setDoctors] = useState<any[]>([]);
  const [loadingDoctors, setLoadingDoctors] = useState(false);
  const [selectedDoctorId, setSelectedDoctorId] = useState<string>('');
  const [selectedDoctorObj, setSelectedDoctorObj] = useState<any>(null);

  const [consultationType, setConsultationType] = useState<ConsultationTypeOption>('In-Person');
  const [selectedDate, setSelectedDate] = useState<string>(getNextBusinessDateString());
  const [availability, setAvailability] = useState<any>(null);
  const [loadingSlots, setLoadingSlots] = useState(false);
  const [selectedSlot, setSelectedSlot] = useState<string>('');

  const [patientName, setPatientName] = useState<string>(authUser?.fullName || patientProfile.name || '');
  const [patientPhone, setPatientPhone] = useState<string>(authUser?.phone || patientProfile.phone || '');
  const [patientAge, setPatientAge] = useState<string>('34');
  const [symptoms, setSymptoms] = useState<string>(initialSymptoms || '');

  const [submitting, setSubmitting] = useState(false);
  const [confirmedAppointment, setConfirmedAppointment] = useState<Appointment | null>(null);

  const selectedCategory = useMemo(
    () => categories.find((c) => c.id === selectedCategoryId) || null,
    [categories, selectedCategoryId]
  );

  const selectedHospital = useMemo(
    () => hospitals.find((h) => h.id === selectedHospitalId) || selectedDoctorObj?.hospital || null,
    [hospitals, selectedHospitalId, selectedDoctorObj]
  );

  // Initialize modal state when opened
  useEffect(() => {
    if (!isOpen) return;

    setConfirmedAppointment(null);
    setPatientName(authUser?.fullName || patientProfile.name || 'Patient');
    setPatientPhone(authUser?.phone || patientProfile.phone || '+91 98765 43210');
    if (initialSymptoms) setSymptoms(initialSymptoms);

    const bootstrap = async () => {
      setLoadingCategories(true);
      try {
        const catRes: any = await api.get('/v1/categories');
        const loadedCats: MedicalCategory[] = catRes.success && Array.isArray(catRes.categories) ? catRes.categories : [];
        setCategories(loadedCats);

        if (appointmentToReschedule) {
          setSelectedCategoryId(appointmentToReschedule.categoryId || '');
          setSelectedHospitalId(appointmentToReschedule.hospitalId);
          setSelectedDoctorId(appointmentToReschedule.doctorId);
          setSelectedDate(appointmentToReschedule.date >= getTodayDateString() ? appointmentToReschedule.date : getNextBusinessDateString());
          setSelectedSlot('');
          setSymptoms(appointmentToReschedule.symptoms || '');
          setStep(5);
          return;
        }

        if (preselectedDoctorId) {
          const docRes: any = await api.get('/v1/appointments/doctors');
          const found = (docRes.doctors || []).find((d: any) => d.id === preselectedDoctorId);
          if (found) {
            setSelectedCategoryId(found.categoryId || preselectedCategoryId || '');
            setSelectedHospitalId(found.hospitalId || preselectedHospitalId || '');
            setSelectedDoctorId(found.id);
            setSelectedDoctorObj(found);
            setStep(4);
            return;
          }
        }

        if (preselectedCategoryId) {
          setSelectedCategoryId(preselectedCategoryId);
          setSelectedHospitalId(preselectedHospitalId || '');
          setSelectedDoctorId('');
          setSelectedDoctorObj(null);
          setStep(2);
          return;
        }

        setSelectedCategoryId('');
        setSelectedHospitalId(preselectedHospitalId || '');
        setSelectedDoctorId('');
        setSelectedDoctorObj(null);
        setSelectedSlot('');
        setStep(1);
      } finally {
        setLoadingCategories(false);
      }
    };

    bootstrap();
  }, [isOpen, preselectedCategoryId, preselectedDoctorId, preselectedHospitalId, appointmentToReschedule]);

  // Fetch participating hospitals whenever category changes
  useEffect(() => {
    if (!isOpen || !selectedCategoryId) {
      setHospitals([]);
      return;
    }
    setLoadingHospitals(true);
    api
      .get(`/v1/categories/${encodeURIComponent(selectedCategoryId)}/hospitals`)
      .then((res: any) => {
        if (res.success && Array.isArray(res.hospitals)) {
          setHospitals(res.hospitals);
        } else {
          setHospitals([]);
        }
      })
      .finally(() => setLoadingHospitals(false));
  }, [isOpen, selectedCategoryId]);

  // Fetch doctors whenever category + hospital change
  useEffect(() => {
    if (!isOpen || !selectedCategoryId) {
      setDoctors([]);
      return;
    }
    setLoadingDoctors(true);
    const qs = selectedHospitalId ? `?hospitalId=${encodeURIComponent(selectedHospitalId)}` : '';
    api
      .get(`/v1/categories/${encodeURIComponent(selectedCategoryId)}/doctors${qs}`)
      .then((res: any) => {
        if (res.success && Array.isArray(res.doctors)) {
          setDoctors(res.doctors);
          if (selectedDoctorId) {
            const match = res.doctors.find((d: any) => d.id === selectedDoctorId);
            if (match) setSelectedDoctorObj(match);
          }
        } else {
          setDoctors([]);
        }
      })
      .finally(() => setLoadingDoctors(false));
  }, [isOpen, selectedCategoryId, selectedHospitalId]);

  // Fetch real-time slot availability whenever doctor or date changes
  useEffect(() => {
    if (!isOpen || !selectedDoctorId || !selectedDate) {
      setAvailability(null);
      return;
    }
    setLoadingSlots(true);
    const exclude = appointmentToReschedule ? `&excludeAppointmentId=${encodeURIComponent(appointmentToReschedule.id)}` : '';
    api
      .get(`/v1/doctors/${encodeURIComponent(selectedDoctorId)}/availability?date=${encodeURIComponent(selectedDate)}${exclude}`)
      .then((res: any) => {
        if (res.success) {
          setAvailability(res);
          if (res.availableSlots && !res.availableSlots.includes(selectedSlot)) {
            setSelectedSlot(res.availableSlots[0] || '');
          }
        } else {
          setAvailability(null);
          setSelectedSlot('');
        }
      })
      .finally(() => setLoadingSlots(false));
  }, [isOpen, selectedDoctorId, selectedDate, appointmentToReschedule]);

  const handleSelectCategory = (catId: string) => {
    if (catId !== selectedCategoryId) {
      setSelectedCategoryId(catId);
      setSelectedHospitalId('');
      setSelectedDoctorId('');
      setSelectedDoctorObj(null);
      setSelectedSlot('');
    }
    setStep(2);
  };

  const handleSelectHospital = (hospId: string) => {
    if (hospId !== selectedHospitalId) {
      setSelectedHospitalId(hospId);
      setSelectedDoctorId('');
      setSelectedDoctorObj(null);
      setSelectedSlot('');
    }
    setStep(3);
  };

  const handleSelectDoctor = (doc: any) => {
    if (doc.id !== selectedDoctorId) {
      setSelectedDoctorId(doc.id);
      setSelectedDoctorObj(doc);
      setSelectedSlot('');
      const supported: string[] = doc.consultationTypesList || ['In-Person', 'Video Consultation', 'Follow-up'];
      if (!supported.includes(consultationType)) {
        setConsultationType((supported[0] as ConsultationTypeOption) || 'In-Person');
      }
    }
    setStep(4);
  };

  const handleSubmit = async () => {
    if (!selectedDoctorId || !selectedDate || !selectedSlot) {
      showToast('Please select an available date and time slot.', 'warning');
      return;
    }
    if (!appointmentToReschedule) {
      if (!patientName.trim() || patientName.trim().length < 2) {
        showToast('Please enter the patient full name.', 'warning');
        return;
      }
      const phoneDigits = patientPhone.replace(/\D/g, '');
      if (phoneDigits.length < 10 || phoneDigits.length > 15) {
        showToast('Please enter a valid 10-to-15 digit patient phone number.', 'warning');
        return;
      }
      const parsedAge = Number(patientAge);
      if (!Number.isFinite(parsedAge) || parsedAge < 1 || parsedAge > 115) {
        showToast('Patient age must be between 1 and 115 years.', 'warning');
        return;
      }
    }

    setSubmitting(true);
    try {
      if (appointmentToReschedule) {
        if (isAuthenticated && !appointmentToReschedule.id.startsWith('apt-')) {
          const res: any = await api.patch(`/v1/appointments/${appointmentToReschedule.id}/reschedule`, {
            date: selectedDate,
            timeSlot: selectedSlot,
          });
          if (res.success) {
            showToast('Appointment rescheduled successfully!', 'success');
            onSuccess?.();
            onClose();
          } else {
            showToast(res.message || 'Unable to reschedule slot', 'error');
          }
        } else {
          const res = rescheduleAppointment(appointmentToReschedule.id, selectedDate, selectedSlot);
          if (res.success) {
            onSuccess?.();
            onClose();
          }
        }
        return;
      }

      if (isAuthenticated) {
        const res: any = await api.post('/v1/appointments', {
          categoryId: selectedCategoryId || selectedDoctorObj?.categoryId || undefined,
          departmentId: selectedDoctorObj?.departmentId || undefined,
          doctorId: selectedDoctorId,
          hospitalId: selectedHospitalId || selectedDoctorObj?.hospitalId || undefined,
          date: selectedDate,
          timeSlot: selectedSlot,
          type: consultationType,
          symptoms: symptoms || 'General symptom consultation',
          strictSchedule: true,
        });
        if (res.success && res.appointment) {
          showToast('Appointment confirmed and queue token issued!', 'success');
          const apt = res.appointment;
          setConfirmedAppointment({
            id: apt.id,
            appointmentNumber: apt.appointmentNumber,
            queueTokenNumber: apt.queueTokenNumber || res.queueToken?.tokenNumber,
            patientId: apt.patientId,
            patientName,
            patientPhone,
            patientAge: Number(patientAge) || 34,
            doctorId: apt.doctorId,
            doctorName: apt.doctor?.user?.fullName || selectedDoctorObj?.user?.fullName || 'Specialist',
            doctorSpecialty: selectedDoctorObj?.specialty || selectedCategory?.name || '',
            categoryId: apt.categoryId || selectedCategoryId,
            categoryName: apt.category?.name || (selectedCategory ? getLocalizedCategoryName(selectedCategory, language) : ''),
            departmentName: apt.department?.name,
            hospitalId: apt.hospitalId,
            hospitalName: apt.hospital?.name || selectedHospital?.name || 'Hospital',
            date: apt.date,
            timeSlot: apt.timeSlot,
            type: apt.type,
            status: (apt.status as AppointmentStatus) || 'Scheduled',
            fee: apt.fee,
            paymentStatus: apt.paymentStatus,
            symptoms: apt.symptoms,
            bookedAt: 'Just now',
          });
          onSuccess?.();
          setStep(7);
        } else {
          showToast(res.message || 'Unable to book slot', 'error');
        }
      } else {
        const res = bookAppointment({
          patientId: patientProfile.id,
          patientName,
          patientPhone,
          patientAge: Number(patientAge) || 34,
          doctorId: selectedDoctorId,
          doctorName: selectedDoctorObj?.user?.fullName || 'Specialist',
          doctorSpecialty: selectedDoctorObj?.specialty || selectedCategory?.name || 'Specialist',
          categoryId: selectedCategoryId,
          categoryName: selectedCategory ? getLocalizedCategoryName(selectedCategory, language) : '',
          hospitalId: selectedHospitalId || selectedDoctorObj?.hospitalId || 'hosp-aims-hyd',
          hospitalName: selectedHospital?.name || 'Hospital',
          date: selectedDate,
          timeSlot: selectedSlot,
          type: consultationType,
          fee: Number(selectedDoctorObj?.consultationFee || 500),
          symptoms: symptoms || 'General consultation',
        });
        if (res.success && res.appointment) {
          setConfirmedAppointment(res.appointment);
          onSuccess?.();
          setStep(7);
        }
      }
    } finally {
      setSubmitting(false);
    }
  };

  const filteredCategories = useMemo(() => {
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

  const confirmationSpeechText = useMemo(() => {
    if (!confirmedAppointment) return '';
    const ref = confirmedAppointment.appointmentNumber || confirmedAppointment.id;
    const token = confirmedAppointment.queueTokenNumber || 'OPD-0001';
    if (language === 'hi') {
      return `आपकी अपॉइंटमेंट की पुष्टि हो गई है। संदर्भ संख्या ${ref}। डॉक्टर ${confirmedAppointment.doctorName}, अस्पताल ${confirmedAppointment.hospitalName}, तारीख ${confirmedAppointment.date}, समय ${confirmedAppointment.timeSlot}। आपका कतार टोकन ${token} है।`;
    }
    if (language === 'te') {
      return `మీ అపాయింట్‌మెంట్ నిర్ధారించబడింది. రిఫరెన్స్ నంబర్ ${ref}. డాక్టర్ ${confirmedAppointment.doctorName}, ఆసుపత్రి ${confirmedAppointment.hospitalName}, తేదీ ${confirmedAppointment.date}, సమయం ${confirmedAppointment.timeSlot}. మీ క్యూ టోకెన్ ${token}.`;
    }
    return `Appointment confirmed. Reference ${ref}. Doctor ${confirmedAppointment.doctorName} at ${confirmedAppointment.hospitalName} on ${confirmedAppointment.date} at ${confirmedAppointment.timeSlot}. Queue token ${token}.`;
  }, [confirmedAppointment, language]);

  const stepLabels = [
    { num: 1 as WizardStep, label: t('stepCategory', language) },
    { num: 2 as WizardStep, label: t('stepHospital', language) },
    { num: 3 as WizardStep, label: t('stepDoctor', language) },
    { num: 4 as WizardStep, label: t('stepConsultType', language) },
    { num: 5 as WizardStep, label: t('stepDateTime', language) },
    { num: 6 as WizardStep, label: t('stepPatientInfo', language) },
    { num: 7 as WizardStep, label: t('stepConfirmed', language) },
  ];

  const supportedConsultTypes: ConsultationTypeOption[] = useMemo(() => {
    const raw: string[] = selectedDoctorObj?.consultationTypesList || ['In-Person', 'Video Consultation', 'Follow-up'];
    const allowed: ConsultationTypeOption[] = ['In-Person', 'Video Consultation', 'Follow-up'];
    const matched = allowed.filter((item) => raw.some((r) => r.toLowerCase().includes(item.toLowerCase().split(' ')[0])));
    return matched.length > 0 ? matched : allowed;
  }, [selectedDoctorObj]);

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title={
        step === 7
          ? t('stepConfirmed', language)
          : appointmentToReschedule
            ? 'Reschedule Appointment'
            : t('bookAppointment', language)
      }
      subtitle={
        step === 7
          ? 'Your appointment slot, unique BHC reference, and OPD queue token are reserved'
          : appointmentToReschedule
            ? `Pick a new available slot for ${appointmentToReschedule.doctorName}`
            : 'Guided 7-step specialty appointment booking connected live to Firestore'
      }
      maxWidth="2xl"
    >
      <div className="space-y-4">
        {/* 7-Step Progress Indicator */}
        {!appointmentToReschedule && (
          <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
            {stepLabels.map((st) => {
              const active = step === st.num;
              const completed = step > st.num;
              return (
                <button
                  key={st.num}
                  type="button"
                  disabled={step === 7 || st.num > step}
                  onClick={() => st.num < step && setStep(st.num)}
                  className={`px-2.5 py-1.5 rounded-xl text-[11px] font-bold whitespace-nowrap flex items-center gap-1.5 transition-colors border ${
                    active
                      ? 'bg-teal-600 text-white border-teal-600'
                      : completed
                        ? 'bg-emerald-50 text-emerald-700 border-emerald-200 hover:bg-emerald-100 cursor-pointer'
                        : 'bg-slate-50 text-slate-400 border-slate-200 cursor-not-allowed'
                  }`}
                >
                  <span className="w-4 h-4 rounded-full bg-white/20 flex items-center justify-center text-[10px] font-mono">
                    {st.num}
                  </span>
                  <span>{st.label}</span>
                </button>
              );
            })}
          </div>
        )}

        {/* STEP 1: MEDICAL CATEGORY */}
        {step === 1 && (
          <div className="space-y-3">
            <div className="relative">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-3" />
              <input
                type="text"
                value={categorySearch}
                onChange={(e) => setCategorySearch(e.target.value)}
                placeholder={t('searchCategoriesPlaceholder', language)}
                className="w-full pl-9 pr-3 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-xs focus:outline-hidden focus:ring-2 focus:ring-teal-500"
              />
            </div>

            {loadingCategories ? (
              <div className="py-10 text-center text-xs text-slate-500 flex items-center justify-center gap-2">
                <Loader2 className="w-4 h-4 animate-spin text-teal-600" />
                <span>Loading specialty categories...</span>
              </div>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 max-h-[340px] overflow-y-auto pr-1">
                {filteredCategories.map((cat) => {
                  const Icon = getCategoryIcon(cat.icon);
                  const isSel = selectedCategoryId === cat.id;
                  return (
                    <button
                      key={cat.id}
                      type="button"
                      onClick={() => handleSelectCategory(cat.id)}
                      className={`p-3 rounded-2xl border text-left transition-all flex items-start gap-3 ${
                        isSel
                          ? 'bg-teal-50 border-teal-500 ring-2 ring-teal-500/20'
                          : 'bg-white border-slate-200 hover:border-teal-300 hover:bg-slate-50'
                      }`}
                    >
                      <div className="w-9 h-9 rounded-xl bg-teal-100/70 text-teal-700 flex items-center justify-center shrink-0">
                        <Icon className="w-5 h-5" />
                      </div>
                      <div className="min-w-0 flex-1">
                        <div className="font-bold text-xs text-slate-900 truncate">
                          {getLocalizedCategoryName(cat, language)}
                        </div>
                        <p className="text-[11px] text-slate-500 line-clamp-2 mt-0.5">
                          {getLocalizedCategoryDescription(cat, language)}
                        </p>
                        <div className="flex items-center gap-2 mt-1.5 text-[10px] font-semibold text-teal-700">
                          <span>{cat.doctorCount} {t('doctorsCountLabel', language)}</span>
                          <span>&bull;</span>
                          <span>{cat.hospitalCount} {t('hospitalsCountLabel', language)}</span>
                        </div>
                      </div>
                    </button>
                  );
                })}
              </div>
            )}
          </div>
        )}

        {/* STEP 2: HOSPITAL OFFERING SELECTED CATEGORY */}
        {step === 2 && (
          <div className="space-y-3">
            <div className="p-3 bg-teal-50 border border-teal-200 rounded-xl text-xs text-teal-900 flex items-center justify-between">
              <span>
                {t('stepCategory', language)}: <strong>{selectedCategory ? getLocalizedCategoryName(selectedCategory, language) : selectedCategoryId}</strong>
              </span>
              <button type="button" onClick={() => setStep(1)} className="text-teal-700 underline font-semibold">
                {t('manualChangeSpecialty', language)}
              </button>
            </div>

            {loadingHospitals ? (
              <div className="py-10 text-center text-xs text-slate-500 flex items-center justify-center gap-2">
                <Loader2 className="w-4 h-4 animate-spin text-teal-600" />
                <span>Loading hospitals offering this specialty...</span>
              </div>
            ) : hospitals.length === 0 ? (
              <div className="p-6 text-center bg-slate-50 rounded-2xl border border-dashed border-slate-200 text-xs text-slate-500">
                No participating hospitals available right now for this specialty.
              </div>
            ) : (
              <div className="space-y-2.5 max-h-[320px] overflow-y-auto pr-1">
                {hospitals.map((h) => (
                  <button
                    key={h.id}
                    type="button"
                    onClick={() => handleSelectHospital(h.id)}
                    className={`w-full p-3.5 rounded-2xl border text-left transition-all flex items-center justify-between gap-3 ${
                      selectedHospitalId === h.id
                        ? 'bg-teal-50 border-teal-500 ring-2 ring-teal-500/20'
                        : 'bg-white border-slate-200 hover:border-teal-300'
                    }`}
                  >
                    <div className="flex items-start gap-3 min-w-0">
                      <div className="w-10 h-10 rounded-xl bg-sky-50 text-sky-700 flex items-center justify-center shrink-0">
                        <Building2 className="w-5 h-5" />
                      </div>
                      <div className="min-w-0">
                        <div className="font-bold text-xs sm:text-sm text-slate-900 truncate">{h.name}</div>
                        <div className="text-[11px] text-slate-500 flex items-center gap-1 mt-0.5">
                          <MapPin className="w-3 h-3 shrink-0" />
                          <span>{h.city}, {h.state} &bull; {h.type}</span>
                        </div>
                        <div className="text-[10px] font-semibold text-teal-700 mt-1">
                          {h.doctorCount} specialist(s) &bull; Consultation Fee from ₹{h.minFee}
                        </div>
                      </div>
                    </div>
                    <ArrowRight className="w-4 h-4 text-slate-400 shrink-0" />
                  </button>
                ))}
              </div>
            )}
          </div>
        )}

        {/* STEP 3: DOCTOR BELONGING TO CATEGORY & HOSPITAL */}
        {step === 3 && (
          <div className="space-y-3">
            <div className="p-3 bg-slate-50 border border-slate-200 rounded-xl text-xs text-slate-700 flex flex-wrap items-center justify-between gap-2">
              <span>
                <strong>{selectedCategory ? getLocalizedCategoryName(selectedCategory, language) : ''}</strong> &bull;{' '}
                <span>{selectedHospital?.name || 'Participating Hospital'}</span>
              </span>
              <button type="button" onClick={() => setStep(2)} className="text-teal-700 underline font-semibold">
                Change Hospital
              </button>
            </div>

            {loadingDoctors ? (
              <div className="py-10 text-center text-xs text-slate-500 flex items-center justify-center gap-2">
                <Loader2 className="w-4 h-4 animate-spin text-teal-600" />
                <span>Finding specialist doctors...</span>
              </div>
            ) : doctors.length === 0 ? (
              <div className="p-6 text-center bg-slate-50 rounded-2xl border border-dashed border-slate-200 text-xs text-slate-500">
                No verified doctors matched the selected category and hospital.
              </div>
            ) : (
              <div className="space-y-2.5 max-h-[320px] overflow-y-auto pr-1">
                {doctors.map((doc) => (
                  <button
                    key={doc.id}
                    type="button"
                    onClick={() => handleSelectDoctor(doc)}
                    className={`w-full p-3.5 rounded-2xl border text-left transition-all flex items-center justify-between gap-3 ${
                      selectedDoctorId === doc.id
                        ? 'bg-teal-50 border-teal-500 ring-2 ring-teal-500/20'
                        : 'bg-white border-slate-200 hover:border-teal-300'
                    }`}
                  >
                    <div className="flex items-start gap-3 min-w-0">
                      <div className="w-10 h-10 rounded-xl bg-teal-100 text-teal-800 flex items-center justify-center font-bold shrink-0">
                        <Stethoscope className="w-5 h-5" />
                      </div>
                      <div className="min-w-0">
                        <div className="font-bold text-xs sm:text-sm text-slate-900">{doc.user?.fullName}</div>
                        <div className="text-[11px] text-teal-700 font-semibold">{doc.specialty} &bull; {doc.qualification}</div>
                        <div className="text-[11px] text-slate-500 mt-0.5">
                          {doc.experienceYears}+ yrs exp &bull; Speaks {doc.languages} &bull; ₹{doc.consultationFee}
                        </div>
                      </div>
                    </div>
                    <ArrowRight className="w-4 h-4 text-slate-400 shrink-0" />
                  </button>
                ))}
              </div>
            )}
          </div>
        )}

        {/* STEP 4: CONSULTATION TYPE */}
        {step === 4 && (
          <div className="space-y-4">
            <div className="p-3 bg-slate-50 rounded-2xl border border-slate-200 text-xs">
              <div className="font-bold text-slate-900">{selectedDoctorObj?.user?.fullName || 'Doctor'}</div>
              <div className="text-slate-500">{selectedDoctorObj?.specialty} &bull; Fee: <strong>₹{selectedDoctorObj?.consultationFee || 500}</strong></div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              {supportedConsultTypes.map((cType) => {
                const selected = consultationType === cType;
                const Icon = cType === 'Video Consultation' ? Video : cType === 'Follow-up' ? Repeat : Stethoscope;
                const label =
                  cType === 'In-Person'
                    ? t('inPersonConsult', language)
                    : cType === 'Video Consultation'
                      ? t('videoConsult', language)
                      : t('followUpConsult', language);
                return (
                  <button
                    key={cType}
                    type="button"
                    onClick={() => setConsultationType(cType)}
                    className={`p-4 rounded-2xl border text-left transition-all space-y-2 ${
                      selected
                        ? 'bg-teal-50 border-teal-500 ring-2 ring-teal-500/20 text-teal-950'
                        : 'bg-white border-slate-200 hover:border-teal-300 text-slate-700'
                    }`}
                  >
                    <Icon className={`w-5 h-5 ${selected ? 'text-teal-600' : 'text-slate-400'}`} />
                    <div className="font-bold text-xs">{label}</div>
                    <div className="text-[11px] text-slate-500">₹{selectedDoctorObj?.consultationFee || 500}</div>
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {/* STEP 5: AVAILABLE DATE & REAL-TIME FIRESTORE SLOTS */}
        {step === 5 && (
          <div className="space-y-4">
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1.5 flex items-center gap-1.5">
                <Calendar className="w-3.5 h-3.5 text-teal-600" />
                <span>{t('filterAvailableDate', language)}</span>
              </label>
              <input
                type="date"
                min={getTodayDateString()}
                value={selectedDate}
                onChange={(e) => setSelectedDate(e.target.value)}
                className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-xs sm:text-sm focus:outline-hidden focus:ring-2 focus:ring-teal-500"
              />
            </div>

            {availability && (
              <div className="p-3 bg-slate-50 rounded-xl border border-slate-200 text-[11px] text-slate-600 flex flex-wrap gap-3">
                <span>Working Days: <strong>{(availability.workingDays || []).join(', ')}</strong></span>
                <span>&bull;</span>
                <span>Break: <strong>{availability.breakTimings}</strong></span>
                <span>&bull;</span>
                <span>Duration: <strong>{availability.slotDurationMins} mins</strong></span>
              </div>
            )}

            <div>
              <label className="block text-xs font-bold text-slate-700 mb-2 flex items-center gap-1.5">
                <Clock className="w-3.5 h-3.5 text-teal-600" />
                <span>Available Time Slots (Firestore Real-Time)</span>
              </label>

              {loadingSlots ? (
                <div className="py-6 text-center text-xs text-slate-500 flex items-center justify-center gap-2">
                  <Loader2 className="w-4 h-4 animate-spin text-teal-600" />
                  <span>Checking doctor schedule & booked slots...</span>
                </div>
              ) : !availability || !availability.available || (availability.availableSlots || []).length === 0 ? (
                <div className="p-4 rounded-xl bg-amber-50 border border-amber-200 text-xs text-amber-900 flex items-start gap-2">
                  <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-amber-600" />
                  <span>{availability?.reason || 'No open slots on this date. Please try another working day.'}</span>
                </div>
              ) : (
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                  {(availability.allConfiguredSlots || availability.availableSlots).map((slot: string) => {
                    const booked = (availability.bookedSlots || []).includes(slot);
                    const isSel = selectedSlot === slot && !booked;
                    return (
                      <button
                        key={slot}
                        type="button"
                        disabled={booked}
                        onClick={() => setSelectedSlot(slot)}
                        className={`py-2 px-2.5 rounded-xl text-xs font-semibold border transition-all ${
                          booked
                            ? 'bg-slate-100 text-slate-400 border-slate-200 line-through cursor-not-allowed'
                            : isSel
                              ? 'bg-teal-600 text-white border-teal-600 shadow-xs'
                              : 'bg-white text-slate-700 border-slate-200 hover:border-teal-400'
                        }`}
                      >
                        {slot}
                      </button>
                    );
                  })}
                </div>
              )}
            </div>

            {appointmentToReschedule && (
              <div className="pt-2 flex justify-end gap-2">
                <button
                  type="button"
                  onClick={onClose}
                  className="px-4 py-2 rounded-xl border border-slate-200 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                >
                  {t('cancelAction', language)}
                </button>
                <button
                  type="button"
                  disabled={!selectedSlot || submitting}
                  onClick={handleSubmit}
                  className="px-5 py-2 rounded-xl bg-teal-600 hover:bg-teal-700 disabled:opacity-50 text-white text-xs font-bold flex items-center gap-1.5"
                >
                  {submitting && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                  <span>Confirm New Slot</span>
                </button>
              </div>
            )}
          </div>
        )}

        {/* STEP 6: PATIENT DETAILS & REASON + SUMMARY REVIEW */}
        {step === 6 && (
          <div className="space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div>
                <label className="block text-[11px] font-bold text-slate-700 mb-1">Patient Full Name</label>
                <input
                  type="text"
                  value={patientName}
                  onChange={(e) => setPatientName(e.target.value)}
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs"
                />
              </div>
              <div>
                <label className="block text-[11px] font-bold text-slate-700 mb-1">Phone Number</label>
                <input
                  type="text"
                  value={patientPhone}
                  onChange={(e) => setPatientPhone(e.target.value)}
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs"
                />
              </div>
              <div>
                <label className="block text-[11px] font-bold text-slate-700 mb-1">Age (Years)</label>
                <input
                  type="number"
                  min={1}
                  max={115}
                  value={patientAge}
                  onChange={(e) => setPatientAge(e.target.value)}
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs"
                />
              </div>
            </div>

            <div>
              <label className="block text-[11px] font-bold text-slate-700 mb-1">Reason for Consultation / Symptoms</label>
              <textarea
                rows={3}
                value={symptoms}
                onChange={(e) => setSymptoms(e.target.value)}
                placeholder="Describe symptoms, duration, and any ongoing medications..."
                className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs focus:outline-hidden focus:ring-2 focus:ring-teal-500"
              />
            </div>

            <div className="p-4 rounded-2xl bg-slate-50 border border-slate-200 space-y-2 text-xs">
              <div className="font-bold text-slate-900">Booking Summary</div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5 text-slate-700">
                <div>{t('stepCategory', language)}: <strong>{selectedCategory ? getLocalizedCategoryName(selectedCategory, language) : selectedDoctorObj?.specialty}</strong></div>
                <div>{t('stepHospital', language)}: <strong>{selectedHospital?.name}</strong></div>
                <div>{t('stepDoctor', language)}: <strong>{selectedDoctorObj?.user?.fullName}</strong></div>
                <div>{t('stepConsultType', language)}: <strong>{consultationType}</strong></div>
                <div>{t('stepDateTime', language)}: <strong>{selectedDate} &bull; {selectedSlot}</strong></div>
                <div className="flex items-center gap-1">
                  <CreditCard className="w-3.5 h-3.5 text-teal-600" />
                  <span>Fee (Pay at Clinic): <strong>₹{selectedDoctorObj?.consultationFee || 500}</strong></span>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* STEP 7: CONFIRMED + QUEUE TOKEN + MULTILINGUAL TTS READOUT */}
        {step === 7 && confirmedAppointment && (
          <div className="space-y-4">
            <div className="text-center space-y-2">
              <div className="w-14 h-14 bg-emerald-100 text-emerald-600 rounded-full flex items-center justify-center mx-auto">
                <CheckCircle2 className="w-8 h-8" />
              </div>
              <h3 className="text-lg font-extrabold text-slate-900">{t('stepConfirmed', language)}</h3>
              <p className="text-xs text-slate-500">
                {confirmedAppointment.doctorName} &bull; {confirmedAppointment.hospitalName}
              </p>
            </div>

            <div className="p-4 rounded-2xl bg-slate-50 border border-slate-200 grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
              <div>
                <span className="text-[10px] uppercase font-bold text-slate-400">Reference ID</span>
                <div className="font-mono font-bold text-slate-900">{confirmedAppointment.appointmentNumber || confirmedAppointment.id}</div>
              </div>
              <div>
                <span className="text-[10px] uppercase font-bold text-slate-400 flex items-center gap-1">
                  <Ticket className="w-3 h-3 text-teal-600" />
                  {t('queueTokenLabel', language)}
                </span>
                <div className="font-mono font-extrabold text-teal-700">{confirmedAppointment.queueTokenNumber || 'OPD-0001'}</div>
              </div>
              <div>
                <span className="text-[10px] uppercase font-bold text-slate-400">{t('stepCategory', language)}</span>
                <div className="font-semibold text-slate-800">{confirmedAppointment.categoryName || confirmedAppointment.doctorSpecialty}</div>
              </div>
              <div>
                <span className="text-[10px] uppercase font-bold text-slate-400">{t('stepDateTime', language)}</span>
                <div className="font-semibold text-slate-800">{confirmedAppointment.date} &bull; {confirmedAppointment.timeSlot}</div>
              </div>
            </div>

            <ClinicalVoiceBar
              title={t('readConfirmationVoice', language)}
              defaultLanguage={language as Language}
              text={confirmationSpeechText}
            />

            <div className="flex flex-col sm:flex-row gap-2.5 pt-1">
              <button
                type="button"
                onClick={() => {
                  onClose();
                  navigate('/patient/appointments');
                }}
                className="flex-1 py-2.5 px-4 bg-teal-600 hover:bg-teal-700 text-white rounded-xl text-xs font-bold"
              >
                {t('myAppointments', language)}
              </button>
              <button
                type="button"
                onClick={onClose}
                className="py-2.5 px-4 bg-slate-100 hover:bg-slate-200 text-slate-800 rounded-xl text-xs font-bold"
              >
                Close
              </button>
            </div>
          </div>
        )}

        {/* FOOTER NAVIGATION (Steps 1 - 6 when not in reschedule mode) */}
        {!appointmentToReschedule && step >= 1 && step <= 6 && (
          <div className="flex items-center justify-between pt-3 border-t border-slate-100">
            <button
              type="button"
              disabled={step === 1}
              onClick={() => setStep((prev) => (prev > 1 ? ((prev - 1) as WizardStep) : prev))}
              className="px-3.5 py-2 rounded-xl border border-slate-200 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-40 inline-flex items-center gap-1.5"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span>{t('backStep', language)}</span>
            </button>

            {step < 6 ? (
              <button
                type="button"
                disabled={
                  (step === 1 && !selectedCategoryId) ||
                  (step === 2 && !selectedHospitalId) ||
                  (step === 3 && !selectedDoctorId) ||
                  (step === 5 && (!selectedDate || !selectedSlot))
                }
                onClick={() => setStep((prev) => ((prev + 1) as WizardStep))}
                className="px-4 py-2 rounded-xl bg-teal-600 hover:bg-teal-700 disabled:opacity-40 text-white text-xs font-bold inline-flex items-center gap-1.5"
              >
                <span>{t('nextStep', language)}</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            ) : (
              <button
                type="button"
                disabled={submitting || !selectedSlot}
                onClick={handleSubmit}
                className="px-5 py-2.5 rounded-xl bg-teal-600 hover:bg-teal-700 disabled:opacity-50 text-white text-xs font-bold inline-flex items-center gap-2 shadow-sm"
              >
                {submitting && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                <User className="w-3.5 h-3.5" />
                <span>{t('confirmBooking', language)}</span>
              </button>
            )}
          </div>
        )}
      </div>
    </Modal>
  );
};
