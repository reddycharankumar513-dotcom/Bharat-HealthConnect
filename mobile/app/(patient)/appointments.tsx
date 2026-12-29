import React, { useEffect, useMemo, useState } from 'react';
import { View, Text, ScrollView, TextInput, RefreshControl, Alert, Pressable, StyleSheet } from 'react-native';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { healthcareApi } from '@/services/api/healthcareApi';
import { useSettingsStore } from '@/stores/useSettingsStore';
import { useSyncStore } from '@/services/sync/syncEngine';
import {
  ActionButton,
  BadgePill,
  EmptyStateCard,
  ErrorBannerCard,
  HealthcareCard,
  SkeletonCard,
  useAppTheme,
} from '@/components/ui/ThemePrimitives';
import { COLORS } from '@/utils/theme';

function nextDates(days = 5): string[] {
  const out: string[] = [];
  const base = new Date();
  for (let i = 0; i < days; i++) {
    const d = new Date(base.getTime() + i * 86_400_000);
    out.push(d.toISOString().slice(0, 10));
  }
  return out;
}

export default function PatientAppointmentsScreen() {
  const theme = useAppTheme();
  const qc = useQueryClient();
  const { manualOffline, networkConnected } = useSettingsStore();
  const { enqueueAppointmentDraft } = useSyncStore();
  const isOffline = manualOffline || !networkConnected;

  const dateChoices = useMemo(() => nextDates(5), []);
  const [selectedCategoryId, setSelectedCategoryId] = useState<string>('');
  const [selectedHospitalId, setSelectedHospitalId] = useState<string>('');
  const [selectedDoctorId, setSelectedDoctorId] = useState<string>('');
  const [search, setSearch] = useState('');
  const [slotDate, setSlotDate] = useState(dateChoices[0]);
  const [slotTime, setSlotTime] = useState('');
  const [symptoms, setSymptoms] = useState('');
  const [bookingDocId, setBookingDocId] = useState<string | null>(null);
  const [rescheduleTargetId, setRescheduleTargetId] = useState<string | null>(null);

  const { data: catRes, error: catErr, refetch: refetchCats } = useQuery({
    queryKey: ['medical-categories'],
    queryFn: () => healthcareApi.listCategories(),
    enabled: !isOffline,
  });

  const { data: catHospRes } = useQuery({
    queryKey: ['category-hospitals', selectedCategoryId],
    queryFn: () => healthcareApi.listCategoryHospitals(selectedCategoryId),
    enabled: !isOffline && Boolean(selectedCategoryId),
  });

  const { data: docsRes, isFetching: fetchingDocs, error: docsErr, refetch: refetchDocs } = useQuery({
    queryKey: ['doctors-directory', selectedCategoryId, search],
    queryFn: () =>
      selectedCategoryId
        ? healthcareApi.listCategoryDoctors(selectedCategoryId)
        : healthcareApi.listDoctors(search),
    enabled: !isOffline,
  });

  const { data: availRes, isFetching: fetchingSlots, error: availErr, refetch: refetchSlots } = useQuery({
    queryKey: ['doctor-availability', selectedDoctorId, slotDate],
    queryFn: () => healthcareApi.getDoctorAvailability(selectedDoctorId, slotDate),
    enabled: !isOffline && Boolean(selectedDoctorId) && /^\d{4}-\d{2}-\d{2}$/.test(slotDate),
  });

  const { data: apptsRes, isFetching: fetchingAppts, error: apptsErr, refetch: refetchAppts } = useQuery({
    queryKey: ['patient-appointments'],
    queryFn: () => healthcareApi.listAppointments(),
  });

  const categories = catRes?.categories || [];
  const hospitals = catHospRes?.hospitals || [];
  const doctors = (docsRes?.doctors || []).filter((d: any) => {
    const matchesHosp = !selectedHospitalId || d.hospitalId === selectedHospitalId || d.hospital?.id === selectedHospitalId;
    const matchesSearch = !search.trim()
      ? true
      : String(d.user?.fullName || d.name || d.specialty || '').toLowerCase().includes(search.toLowerCase());
    return matchesHosp && matchesSearch;
  });
  const selectedDoctor = doctors.find((d: any) => d.id === selectedDoctorId) || doctors[0] || null;
  const availableSlots: string[] = availRes?.availability?.availableSlots || availRes?.availableSlots || [];
  const availReason: string | undefined = availRes?.availability?.reason || availRes?.reason;
  const appointments = apptsRes?.appointments || [];

  useEffect(() => {
    if (selectedDoctor && !selectedDoctorId) {
      setSelectedDoctorId(selectedDoctor.id);
    }
  }, [selectedDoctor, selectedDoctorId]);

  const firstAvailableSlot = availableSlots[0] || '';
  useEffect(() => {
    setSlotTime(firstAvailableSlot);
  }, [selectedDoctorId, slotDate, firstAvailableSlot]);

  const handleBook = async (doc: any) => {
    const chosenSlot = slotTime.trim();
    if (!chosenSlot) {
      Alert.alert('Select Time Slot', 'Choose an available database time slot before confirming.');
      return;
    }
    if (!symptoms.trim() || symptoms.trim().length < 3) {
      Alert.alert('Reason Required', 'Briefly enter your primary symptoms or reason for consultation.');
      return;
    }

    if (isOffline) {
      await enqueueAppointmentDraft({
        doctorId: doc.id,
        hospitalId: doc.hospitalId || doc.hospital?.id,
        date: slotDate,
        timeSlot: chosenSlot,
        symptoms: symptoms.trim(),
      });
      Alert.alert(
        'Saved Encrypted Offline Draft (Not Confirmed)',
        'Your appointment draft is queued cleanly in encrypted SQLite and will sync for server slot confirmation when online.'
      );
      return;
    }

    setBookingDocId(doc.id);
    try {
      const res: any = await healthcareApi.bookAppointment({
        doctorId: doc.id,
        hospitalId: doc.hospitalId || doc.hospital?.id,
        date: slotDate,
        timeSlot: chosenSlot,
        type: 'OPD',
        symptoms: symptoms.trim(),
      });
      Alert.alert('Appointment Confirmed', res?.appointment?.appointmentNumber ? `Ref: ${res.appointment.appointmentNumber}` : res?.message || 'Booking confirmed.');
      setSymptoms('');
      qc.invalidateQueries({ queryKey: ['patient-appointments'] });
      qc.invalidateQueries({ queryKey: ['doctor-availability', doc.id, slotDate] });
    } catch (err: any) {
      Alert.alert('Booking Notice', err?.message || 'Slot unavailable or conflict (409).');
    } finally {
      setBookingDocId(null);
    }
  };

  const handleCancel = async (id: string) => {
    try {
      await healthcareApi.cancelAppointment(id);
      qc.invalidateQueries({ queryKey: ['patient-appointments'] });
      Alert.alert('Cancelled', 'Appointment cancelled cleanly.');
    } catch (err: any) {
      Alert.alert('Cancel Error', err?.message || 'Failed to cancel.');
    }
  };

  const handleReschedule = async (id: string) => {
    const newSlot = slotTime.trim();
    if (!newSlot || !/^\d{4}-\d{2}-\d{2}$/.test(slotDate)) {
      Alert.alert('Select New Date & Slot', 'Pick an available date & slot in the scheduler above first.');
      return;
    }
    try {
      const res: any = await healthcareApi.rescheduleAppointment(id, slotDate, newSlot);
      setRescheduleTargetId(null);
      qc.invalidateQueries({ queryKey: ['patient-appointments'] });
      Alert.alert('Rescheduled', res?.message || `Moved to ${slotDate} at ${newSlot}.`);
    } catch (err: any) {
      Alert.alert('Reschedule Notice', err?.message || 'Unable to reschedule into chosen slot.');
    }
  };

  return (
    <ScrollView
      style={{ flex: 1, backgroundColor: theme.bg }}
      contentContainerStyle={styles.container}
      refreshControl={
        <RefreshControl
          refreshing={fetchingDocs || fetchingAppts || fetchingSlots}
          onRefresh={() => {
            refetchCats();
            refetchDocs();
            refetchSlots();
            refetchAppts();
          }}
        />
      }
    >
      {!!(catErr || docsErr || availErr || apptsErr) && (
        <ErrorBannerCard
          message={((catErr || docsErr || availErr || apptsErr) as any)?.message || 'Error loading scheduling data'}
          code={((catErr || docsErr || availErr || apptsErr) as any)?.code}
          onRetry={() => {
            refetchCats();
            refetchDocs();
            refetchAppts();
          }}
        />
      )}

      <HealthcareCard>
        <Text style={[styles.heading, { color: theme.text }]}>1. Category &amp; Hospital Filter</Text>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginBottom: 10 }}>
          <View style={{ flexDirection: 'row', gap: 8 }}>
            <Pressable
              onPress={() => {
                setSelectedCategoryId('');
                setSelectedHospitalId('');
                setSelectedDoctorId('');
              }}
              accessibilityRole="button"
              style={[
                styles.catChip,
                {
                  borderColor: !selectedCategoryId ? COLORS.medicalTeal : theme.cardBorder,
                  backgroundColor: !selectedCategoryId ? `${COLORS.medicalTeal}22` : theme.surface,
                },
              ]}
            >
              <Text style={{ color: theme.text, fontWeight: '700', fontSize: 12 }}>All Specialties</Text>
            </Pressable>
            {categories.slice(0, 15).map((cat: any) => {
              const active = selectedCategoryId === cat.id;
              return (
                <Pressable
                  key={cat.id}
                  onPress={() => {
                    setSelectedCategoryId(cat.id);
                    setSelectedHospitalId('');
                    setSelectedDoctorId('');
                  }}
                  accessibilityRole="button"
                  style={[
                    styles.catChip,
                    {
                      borderColor: active ? COLORS.medicalTeal : theme.cardBorder,
                      backgroundColor: active ? `${COLORS.medicalTeal}22` : theme.surface,
                    },
                  ]}
                >
                  <Text style={{ color: theme.text, fontWeight: '700', fontSize: 12 }}>{cat.nameEn || cat.name}</Text>
                </Pressable>
              );
            })}
          </View>
        </ScrollView>

        {hospitals.length > 0 && (
          <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginBottom: 10 }}>
            <View style={{ flexDirection: 'row', gap: 8 }}>
              <Pressable
                onPress={() => setSelectedHospitalId('')}
                style={[styles.catChip, { borderColor: !selectedHospitalId ? COLORS.healthcareBlue : theme.cardBorder }]}
              >
                <Text style={{ color: theme.text, fontSize: 12, fontWeight: '700' }}>All Hospitals ({hospitals.length})</Text>
              </Pressable>
              {hospitals.map((h: any) => (
                <Pressable
                  key={h.id}
                  onPress={() => setSelectedHospitalId(h.id)}
                  style={[styles.catChip, { borderColor: selectedHospitalId === h.id ? COLORS.healthcareBlue : theme.cardBorder }]}
                >
                  <Text style={{ color: theme.text, fontSize: 12, fontWeight: '700' }}>{h.name}</Text>
                </Pressable>
              ))}
            </View>
          </ScrollView>
        )}

        <TextInput
          value={search}
          onChangeText={setSearch}
          placeholder="Search doctors by name or specialty..."
          placeholderTextColor="#94A3B8"
          style={[styles.input, { color: theme.text, borderColor: theme.cardBorder }]}
        />
      </HealthcareCard>

      <HealthcareCard>
        <Text style={[styles.heading, { color: theme.text }]}>2. Pick Date, Reason &amp; Verified Slot</Text>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginBottom: 8 }}>
          <View style={{ flexDirection: 'row', gap: 8 }}>
            {dateChoices.map((d) => (
              <Pressable
                key={d}
                onPress={() => setSlotDate(d)}
                accessibilityRole="button"
                style={[
                  styles.catChip,
                  {
                    borderColor: slotDate === d ? COLORS.medicalTeal : theme.cardBorder,
                    backgroundColor: slotDate === d ? `${COLORS.medicalTeal}22` : theme.surface,
                  },
                ]}
              >
                <Text style={{ color: theme.text, fontWeight: '700', fontSize: 12 }}>{d}</Text>
              </Pressable>
            ))}
          </View>
        </ScrollView>
        <TextInput
          value={slotDate}
          onChangeText={setSlotDate}
          placeholder="Custom Date (YYYY-MM-DD)"
          placeholderTextColor="#94A3B8"
          style={[styles.input, { color: theme.text, borderColor: theme.cardBorder }]}
        />

        {fetchingSlots ? (
          <SkeletonCard lines={2} />
        ) : availableSlots.length > 0 ? (
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginBottom: 10 }}>
            {availableSlots.slice(0, 10).map((s) => (
              <Pressable
                key={s}
                onPress={() => setSlotTime(s)}
                accessibilityRole="button"
                style={[
                  styles.catChip,
                  {
                    borderColor: slotTime === s ? COLORS.healthcareBlue : theme.cardBorder,
                    backgroundColor: slotTime === s ? `${COLORS.healthcareBlue}22` : theme.surface,
                  },
                ]}
              >
                <Text style={{ color: theme.text, fontWeight: '700', fontSize: 12 }}>{s}</Text>
              </Pressable>
            ))}
          </View>
        ) : (
          <Text style={{ color: COLORS.warningAmber, fontSize: 12, marginBottom: 8 }}>
            {isOffline
              ? 'Offline: enter a preferred slot below to queue a draft (confirmed only when synced online).'
              : availReason || 'Select a doctor below to load live database time slots for this date.'}
          </Text>
        )}

        {isOffline && (
          <TextInput
            value={slotTime}
            onChangeText={setSlotTime}
            placeholder="Preferred Slot (e.g. 10:30 AM)"
            placeholderTextColor="#94A3B8"
            style={[styles.input, { color: theme.text, borderColor: theme.cardBorder }]}
          />
        )}

        <TextInput
          value={symptoms}
          onChangeText={setSymptoms}
          placeholder="Reason / Primary symptoms (required)"
          placeholderTextColor="#94A3B8"
          style={[styles.input, { color: theme.text, borderColor: theme.cardBorder }]}
        />
      </HealthcareCard>

      {fetchingDocs && doctors.length === 0 ? (
        <SkeletonCard lines={3} />
      ) : doctors.length === 0 && !isOffline ? (
        <EmptyStateCard
          title="No Doctors Match Filters"
          description="Try clearing category, hospital, or text filters."
          actionLabel="Reset Filters"
          onAction={() => {
            setSelectedCategoryId('');
            setSelectedHospitalId('');
            setSearch('');
          }}
        />
      ) : (
        doctors.slice(0, 6).map((doc: any) => {
          const activeDoc = selectedDoctor?.id === doc.id;
          return (
            <HealthcareCard key={doc.id} style={activeDoc ? { borderColor: COLORS.medicalTeal } : undefined}>
              <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
                <Text style={{ fontWeight: '800', fontSize: 15, color: theme.text }}>{doc.user?.fullName || doc.name}</Text>
                <BadgePill label={`₹${doc.consultationFee || 500}`} color={COLORS.healthcareBlue} />
              </View>
              <Text style={{ color: theme.textMuted, fontSize: 12, marginTop: 2, marginBottom: 10 }}>
                {doc.specialty} · {doc.hospital?.name || 'Verified Hospital'}
              </Text>
              <View style={{ flexDirection: 'row', gap: 8 }}>
                {!activeDoc && (
                  <View style={{ flex: 1 }}>
                    <ActionButton label="Load Slots" variant="outline" onPress={() => setSelectedDoctorId(doc.id)} />
                  </View>
                )}
                <View style={{ flex: 1 }}>
                  <ActionButton
                    label={isOffline ? 'Queue Offline Draft' : activeDoc && slotTime ? `Book ${slotTime}` : 'Book Slot'}
                    loading={bookingDocId === doc.id}
                    onPress={() => {
                      if (!activeDoc) {
                        setSelectedDoctorId(doc.id);
                      } else {
                        handleBook(doc);
                      }
                    }}
                  />
                </View>
              </View>
            </HealthcareCard>
          );
        })
      )}

      <HealthcareCard>
        <Text style={[styles.heading, { color: theme.text, marginBottom: 8 }]}>
          My Appointments ({appointments.length})
        </Text>
        {fetchingAppts && appointments.length === 0 ? (
          <SkeletonCard lines={3} />
        ) : appointments.length === 0 ? (
          <EmptyStateCard title="No Appointments Yet" description="Booked consultations appear here with live status updates." />
        ) : (
          appointments.map((a: any) => (
            <View key={a.id} style={[styles.histCard, { borderColor: theme.cardBorder }]}>
              <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
                <Text style={{ color: theme.text, fontWeight: '700', flex: 1 }}>
                  {a.doctor?.user?.fullName || 'Doctor'}
                </Text>
                <BadgePill label={a.status} color={a.status === 'Cancelled' ? COLORS.emergencyRed : COLORS.medicalTeal} />
              </View>
              <Text style={{ color: theme.textMuted, fontSize: 12, marginTop: 2 }}>
                {a.appointmentNumber ? `${a.appointmentNumber} · ` : ''}{a.date} · {a.timeSlot}
              </Text>
              {a.status !== 'Cancelled' && a.status !== 'Completed' && (
                <View style={{ flexDirection: 'row', gap: 8, marginTop: 8 }}>
                  <View style={{ flex: 1 }}>
                    <ActionButton
                      label={rescheduleTargetId === a.id ? `Confirm Move (${slotDate} ${slotTime || 'slot'})` : 'Reschedule'}
                      variant="outline"
                      onPress={() => {
                        if (rescheduleTargetId === a.id) handleReschedule(a.id);
                        else {
                          setSelectedDoctorId(a.doctorId);
                          setRescheduleTargetId(a.id);
                        }
                      }}
                    />
                  </View>
                  <View style={{ flex: 1 }}>
                    <ActionButton label="Cancel" variant="danger" onPress={() => handleCancel(a.id)} />
                  </View>
                </View>
              )}
            </View>
          ))
        )}
      </HealthcareCard>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { padding: 16, paddingBottom: 32 },
  heading: { fontSize: 16, fontWeight: '800', marginBottom: 10 },
  input: { borderWidth: 1, borderRadius: 12, paddingHorizontal: 12, paddingVertical: 10, fontSize: 14, marginBottom: 8, minHeight: 48 },
  histCard: { borderWidth: 1, borderRadius: 12, padding: 12, marginBottom: 8 },
  catChip: { paddingHorizontal: 12, paddingVertical: 10, borderRadius: 999, borderWidth: 1, minHeight: 44, justifyContent: 'center' },
});
