import React from 'react';
import { View, Text, ScrollView, RefreshControl } from 'react-native';
import { useQuery } from '@tanstack/react-query';
import { useRouter } from 'expo-router';
import { healthcareApi } from '@/services/api/healthcareApi';
import { useAuthStore } from '@/stores/useAuthStore';
import { ActionButton, BadgePill, HealthcareCard, useAppTheme } from '@/components/ui/ThemePrimitives';
import { COLORS } from '@/utils/theme';

export default function DoctorDashboardScreen() {
  const router = useRouter();
  const theme = useAppTheme();
  const { user } = useAuthStore();

  const { data: apptsRes, isFetching, refetch } = useQuery({
    queryKey: ['doctor-appointments'],
    queryFn: () => healthcareApi.listAppointments(),
  });
  const appointments = apptsRes?.appointments || [];
  const pending = appointments.filter((a: any) => a.status !== 'Completed' && a.status !== 'Cancelled');

  return (
    <ScrollView
      style={{ flex: 1, backgroundColor: theme.bg }}
      contentContainerStyle={{ padding: 16 }}
      refreshControl={<RefreshControl refreshing={isFetching} onRefresh={() => refetch()} />}
    >
      <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 }}>
        <View>
          <Text style={{ fontSize: 20, fontWeight: '900', color: theme.text }}>{user?.fullName || 'Doctor Console'}</Text>
          <Text style={{ color: theme.textMuted, fontSize: 12 }}>Verified Clinician · OPD & Ward Queue</Text>
        </View>
        <BadgePill label="DOCTOR" color={COLORS.healthcareBlue} />
      </View>

      <HealthcareCard>
        <Text style={{ fontWeight: '800', fontSize: 15, color: theme.text, marginBottom: 6 }}>
          Today&apos;s OPD Queue ({pending.length} Active / {appointments.length} Total)
        </Text>
        {pending.slice(0, 5).map((a: any) => (
          <View key={a.id} style={{ borderWidth: 1, borderColor: theme.cardBorder, borderRadius: 12, padding: 10, marginTop: 8 }}>
            <Text style={{ fontWeight: '700', color: theme.text }}>{a.patient?.user?.fullName || 'Patient'} · {a.date} {a.timeSlot}</Text>
            <Text style={{ color: theme.textMuted, fontSize: 12, marginBottom: 6 }}>Symptoms: {a.symptoms || 'OPD Follow-up'}</Text>
            <ActionButton label="Open Consultation & Write Rx" onPress={() => router.push('/(doctor)/consultations')} />
          </View>
        ))}
      </HealthcareCard>

      <HealthcareCard>
        <Text style={{ fontWeight: '800', color: theme.text, marginBottom: 8 }}>Clinical Tools</Text>
        <View style={{ gap: 8 }}>
          <ActionButton label="Review MedVision AI Queue" variant="secondary" onPress={() => router.push('/medvision')} />
          <ActionButton label="Telemedicine Consultations" variant="outline" onPress={() => router.push('/(hospital)/telemedicine')} />
        </View>
      </HealthcareCard>
    </ScrollView>
  );
}
