import React, { useState } from 'react';
import { View, Text, ScrollView, TextInput, RefreshControl, Alert, StyleSheet } from 'react-native';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { healthcareApi } from '@/services/api/healthcareApi';
import { useSettingsStore } from '@/stores/useSettingsStore';
import { useSyncStore } from '@/services/sync/syncEngine';
import { ActionButton, BadgePill, HealthcareCard, useAppTheme } from '@/components/ui/ThemePrimitives';
import { COLORS } from '@/utils/theme';

export default function PatientAppointmentsScreen() {
  const theme = useAppTheme();
  const qc = useQueryClient();
  const { manualOffline, networkConnected } = useSettingsStore();
  const { enqueueAppointmentDraft } = useSyncStore();
  const isOffline = manualOffline || !networkConnected;

  const [search, setSearch] = useState('');
  const [slotDate, setSlotDate] = useState('2026-12-30');
  const [slotTime, setSlotTime] = useState('10:30 AM');
  const [symptoms, setSymptoms] = useState('');
  const [bookingDocId, setBookingDocId] = useState<string | null>(null);

  const { data: docsRes, isFetching: fetchingDocs, refetch: refetchDocs } = useQuery({
    queryKey: ['doctors-directory', search],
    queryFn: () => healthcareApi.listDoctors(search),
  });
  const { data: apptsRes, isFetching: fetchingAppts, refetch: refetchAppts } = useQuery({
    queryKey: ['patient-appointments'],
    queryFn: () => healthcareApi.listAppointments(),
  });

  const doctors = docsRes?.doctors || [];
  const appointments = apptsRes?.appointments || [];

  const handleBook = async (doc: any) => {
    if (isOffline) {
      await enqueueAppointmentDraft({
        doctorId: doc.id,
        hospitalId: doc.hospitalId || doc.hospital?.id,
        date: slotDate,
        timeSlot: slotTime,
        symptoms: symptoms || 'Offline requested OPD visit',
      });
      Alert.alert(
        'Saved Offline Draft (Not Confirmed)',
        'Your appointment request is queued in SQLite and will sync for server confirmation when back online.'
      );
      return;
    }

    setBookingDocId(doc.id);
    try {
      const res: any = await healthcareApi.bookAppointment({
        doctorId: doc.id,
        hospitalId: doc.hospitalId || doc.hospital?.id,
        date: slotDate,
        timeSlot: slotTime,
        type: 'OPD',
        symptoms: symptoms || 'General consultation',
      });
      Alert.alert('Booked', res?.message || 'Appointment confirmed.');
      qc.invalidateQueries({ queryKey: ['patient-appointments'] });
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
    } catch (err: any) {
      Alert.alert('Cancel Error', err?.message || 'Failed to cancel.');
    }
  };

  return (
    <ScrollView
      style={{ flex: 1, backgroundColor: theme.bg }}
      contentContainerStyle={styles.container}
      refreshControl={
        <RefreshControl
          refreshing={fetchingDocs || fetchingAppts}
          onRefresh={() => {
            refetchDocs();
            refetchAppts();
          }}
        />
      }
    >
      <HealthcareCard>
        <Text style={[styles.heading, { color: theme.text }]}>Book Doctor Consultation</Text>
        <TextInput
          value={search}
          onChangeText={setSearch}
          placeholder="Filter doctors by name or specialty..."
          placeholderTextColor="#94A3B8"
          style={[styles.input, { color: theme.text, borderColor: theme.cardBorder }]}
        />
        <View style={{ flexDirection: 'row', gap: 8 }}>
          <TextInput value={slotDate} onChangeText={setSlotDate} placeholder="YYYY-MM-DD" placeholderTextColor="#94A3B8" style={[styles.input, { flex: 1, color: theme.text, borderColor: theme.cardBorder }]} />
          <TextInput value={slotTime} onChangeText={setSlotTime} placeholder="10:30 AM" placeholderTextColor="#94A3B8" style={[styles.input, { flex: 1, color: theme.text, borderColor: theme.cardBorder }]} />
        </View>
        <TextInput value={symptoms} onChangeText={setSymptoms} placeholder="Primary symptoms / reason for visit" placeholderTextColor="#94A3B8" style={[styles.input, { color: theme.text, borderColor: theme.cardBorder }]} />
      </HealthcareCard>

      {doctors.slice(0, 6).map((doc: any) => (
        <HealthcareCard key={doc.id}>
          <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
            <Text style={{ fontWeight: '800', fontSize: 15, color: theme.text }}>{doc.user?.fullName || doc.name}</Text>
            <BadgePill label={`₹${doc.consultationFee || 500}`} color={COLORS.healthcareBlue} />
          </View>
          <Text style={{ color: theme.textMuted, fontSize: 12, marginTop: 2, marginBottom: 10 }}>
            {doc.specialty} · {doc.hospital?.name || 'Verified Hospital'}
          </Text>
          <ActionButton
            label={isOffline ? 'Queue Request Offline (Pending)' : 'Confirm Slot Booking'}
            loading={bookingDocId === doc.id}
            onPress={() => handleBook(doc)}
          />
        </HealthcareCard>
      ))}

      <HealthcareCard>
        <Text style={[styles.heading, { color: theme.text, marginBottom: 8 }]}>My Appointment History ({appointments.length})</Text>
        {appointments.map((a: any) => (
          <View key={a.id} style={[styles.histCard, { borderColor: theme.cardBorder }]}>
            <Text style={{ color: theme.text, fontWeight: '700' }}>{a.doctor?.user?.fullName || 'Doctor'} — {a.status}</Text>
            <Text style={{ color: theme.textMuted, fontSize: 12 }}>{a.date} · {a.timeSlot}</Text>
            {a.status !== 'Cancelled' && a.status !== 'Completed' && (
              <View style={{ marginTop: 8 }}>
                <ActionButton label="Cancel Slot" variant="outline" onPress={() => handleCancel(a.id)} />
              </View>
            )}
          </View>
        ))}
      </HealthcareCard>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { padding: 16, paddingBottom: 32 },
  heading: { fontSize: 16, fontWeight: '800', marginBottom: 10 },
  input: { borderWidth: 1, borderRadius: 12, paddingHorizontal: 12, paddingVertical: 10, fontSize: 14, marginBottom: 8 },
  histCard: { borderWidth: 1, borderRadius: 12, padding: 10, marginBottom: 8 },
});
