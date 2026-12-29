import React, { useState } from 'react';
import { View, Text, ScrollView, RefreshControl, Switch, Alert } from 'react-native';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useRouter } from 'expo-router';
import { healthcareApi } from '@/services/api/healthcareApi';
import { useAuthStore } from '@/stores/useAuthStore';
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

export default function DoctorDashboardScreen() {
  const router = useRouter();
  const qc = useQueryClient();
  const theme = useAppTheme();
  const { user } = useAuthStore();
  const [updatingAvail, setUpdatingAvail] = useState(false);

  const { data: apptsRes, isFetching, error: apptsErr, refetch } = useQuery({
    queryKey: ['doctor-appointments'],
    queryFn: () => healthcareApi.listAppointments(),
  });
  const { data: profRes } = useQuery({
    queryKey: ['doctor-me'],
    queryFn: () => healthcareApi.getDoctorProfile(),
  });

  const doctorProfile = profRes?.doctor;
  const appointments = apptsRes?.appointments || [];
  const pending = appointments.filter((a: any) => a.status !== 'Completed' && a.status !== 'Cancelled');

  const toggleOpdAccepting = async (next: boolean) => {
    setUpdatingAvail(true);
    try {
      await healthcareApi.updateDoctorAvailability({ available: next });
      qc.invalidateQueries({ queryKey: ['doctor-me'] });
      Alert.alert('Schedule Updated', next ? 'Accepting OPD bookings.' : 'OPD bookings paused.');
    } catch (err: any) {
      Alert.alert('Availability Error', err?.message || 'Unable to update schedule.');
    } finally {
      setUpdatingAvail(false);
    }
  };

  return (
    <ScrollView
      style={{ flex: 1, backgroundColor: theme.bg }}
      contentContainerStyle={{ padding: 16, paddingBottom: 32 }}
      refreshControl={<RefreshControl refreshing={isFetching} onRefresh={() => refetch()} />}
    >
      <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 }}>
        <View style={{ flex: 1 }}>
          <Text style={{ fontSize: 20, fontWeight: '900', color: theme.text }}>{user?.fullName || 'Doctor Console'}</Text>
          <Text style={{ color: theme.textMuted, fontSize: 12 }}>
            {doctorProfile?.specialty || 'Verified Clinician'} · {doctorProfile?.hospital?.name || 'OPD & Ward Queue'}
          </Text>
        </View>
        <BadgePill label="DOCTOR" color={COLORS.healthcareBlue} />
      </View>

      {!!apptsErr && (
        <ErrorBannerCard
          message={(apptsErr as any)?.message || 'Unable to load OPD queue'}
          code={(apptsErr as any)?.code}
          onRetry={() => refetch()}
        />
      )}

      {doctorProfile && (
        <HealthcareCard>
          <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
            <View style={{ flex: 1, paddingRight: 8 }}>
              <Text style={{ fontWeight: '800', color: theme.text }}>Accepting Patient Appointments</Text>
              <Text style={{ color: theme.textMuted, fontSize: 11 }}>Updates live slot availability across mobile &amp; web.</Text>
            </View>
            <Switch value={doctorProfile.available !== false} disabled={updatingAvail} onValueChange={toggleOpdAccepting} />
          </View>
        </HealthcareCard>
      )}

      <HealthcareCard>
        <Text style={{ fontWeight: '800', fontSize: 15, color: theme.text, marginBottom: 6 }}>
          Active OPD Queue ({pending.length} Active / {appointments.length} Total)
        </Text>
        {isFetching && appointments.length === 0 ? (
          <SkeletonCard lines={3} />
        ) : pending.length === 0 ? (
          <EmptyStateCard title="Queue Clear" description="No pending patient appointments right now." />
        ) : (
          pending.slice(0, 8).map((a: any) => (
            <View key={a.id} style={{ borderWidth: 1, borderColor: theme.cardBorder, borderRadius: 12, padding: 12, marginTop: 8 }}>
              <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
                <Text style={{ fontWeight: '700', color: theme.text, flex: 1 }}>
                  {a.patient?.user?.fullName || 'Patient'} · {a.date} {a.timeSlot}
                </Text>
                <BadgePill label={a.status || 'Scheduled'} />
              </View>
              <Text style={{ color: theme.textMuted, fontSize: 12, marginVertical: 6 }}>
                Symptoms: {a.symptoms || 'OPD Follow-up'}
              </Text>
              <ActionButton
                label="Start Consultation & Issue e-Rx"
                onPress={() => router.push({ pathname: '/(doctor)/consultations', params: { appointmentId: a.id } } as any)}
              />
            </View>
          ))
        )}
      </HealthcareCard>

      <HealthcareCard>
        <Text style={{ fontWeight: '800', color: theme.text, marginBottom: 8 }}>Clinical Tools</Text>
        <View style={{ gap: 8 }}>
          <ActionButton label="Consent-Gated Patient History" variant="secondary" onPress={() => router.push('/(doctor)/patients')} />
          <ActionButton label="Medical Guideline & Report AI" variant="outline" onPress={() => router.push('/assistant')} />
        </View>
      </HealthcareCard>
    </ScrollView>
  );
}
