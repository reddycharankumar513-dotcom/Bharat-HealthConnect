import React from 'react';
import { View, Text, ScrollView, RefreshControl, Alert, StyleSheet } from 'react-native';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { healthcareApi } from '@/services/api/healthcareApi';
import { ActionButton, BadgePill, HealthcareCard, SkeletonCard, useAppTheme } from '@/components/ui/ThemePrimitives';
import { COLORS } from '@/utils/theme';

export default function SpecialistConsultationScreen() {
  const theme = useAppTheme();
  const qc = useQueryClient();

  const { data: specRes, isFetching: f1, refetch: r1 } = useQuery({
    queryKey: ['remote-specialists'],
    queryFn: () => healthcareApi.listSpecialists(),
  });
  const { data: refRes, isFetching: f2, refetch: r2 } = useQuery({
    queryKey: ['specialist-referrals'],
    queryFn: () => healthcareApi.listSpecialistReferrals(),
  });
  const { data: consultRes, refetch: r3 } = useQuery({
    queryKey: ['remote-consultations'],
    queryFn: () => healthcareApi.listRemoteConsultations(),
  });

  const specialists = specRes?.specialists || [];
  const referrals = refRes?.referrals || [];
  const consultations = consultRes?.consultations || [];

  const handleAccept = async (id: string) => {
    try {
      await healthcareApi.acceptSpecialistReferral(id, { notes: 'Accepted for low-bandwidth remote consultation' });
      Alert.alert('Accepted', 'Referral accepted.');
      qc.invalidateQueries({ queryKey: ['specialist-referrals'] });
    } catch (err: any) {
      Alert.alert('Notice', err?.message || 'Consent required or role unauthorized.');
    }
  };

  return (
    <ScrollView
      style={{ flex: 1, backgroundColor: theme.bg }}
      contentContainerStyle={styles.container}
      refreshControl={<RefreshControl refreshing={f1 || f2} onRefresh={() => { r1(); r2(); r3(); }} />}
    >
      <HealthcareCard>
        <Text style={[styles.title, { color: theme.text }]}>Remote Specialist Tele-Consultation</Text>
        <Text style={{ color: theme.textMuted, fontSize: 12, marginTop: 4 }}>
          Consent-gated PHC-to-specialist referrals across 15 medical departments. Low-bandwidth audio/async summary mode works without WebRTC TURN keys; consultations are never recorded by default.
        </Text>
      </HealthcareCard>

      {f1 && specialists.length === 0 ? (
        <SkeletonCard lines={3} />
      ) : (
        <HealthcareCard>
          <Text style={[styles.section, { color: theme.text }]}>Verified Specialists ({specialists.length})</Text>
          {specialists.slice(0, 5).map((s: any) => (
            <View key={s.id} style={[styles.row, { borderColor: theme.cardBorder }]}>
              <View style={{ flex: 1 }}>
                <Text style={{ color: theme.text, fontWeight: '700' }}>{s.fullName || s.name}</Text>
                <Text style={{ color: theme.textMuted, fontSize: 12 }}>{s.department || s.specialty} · {s.hospitalName || 'District Hub'}</Text>
              </View>
              <BadgePill label={s.availabilityStatus || 'AVAILABLE'} color={COLORS.emerald} />
            </View>
          ))}
        </HealthcareCard>
      )}

      <HealthcareCard>
        <Text style={[styles.section, { color: theme.text }]}>PHC Specialist Referrals ({referrals.length})</Text>
        {referrals.map((r: any) => (
          <View key={r.id} style={[styles.row, { borderColor: theme.cardBorder, flexDirection: 'column', alignItems: 'stretch' }]}>
            <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
              <Text style={{ color: theme.text, fontWeight: '800' }}>{r.referralRef || r.id}</Text>
              <BadgePill label={r.status || 'PENDING'} />
            </View>
            <Text style={{ color: theme.textMuted, fontSize: 12, marginVertical: 4 }}>
              Consent: {r.patientConsentGranted ? 'Granted' : 'Pending'} · Mode: {r.consultationMode || 'AUDIO_ASYNC'}
            </Text>
            {r.status !== 'ACCEPTED' && r.status !== 'COMPLETED' && (
              <ActionButton label="Accept Referral" onPress={() => handleAccept(r.id)} />
            )}
          </View>
        ))}
      </HealthcareCard>

      {consultations.length > 0 && (
        <HealthcareCard>
          <Text style={[styles.section, { color: theme.text }]}>Remote Consultations ({consultations.length})</Text>
          {consultations.slice(0, 4).map((c: any) => (
            <View key={c.id} style={[styles.row, { borderColor: theme.cardBorder }]}>
              <Text style={{ color: theme.text, fontWeight: '700', flex: 1 }}>{c.consultationRef || c.id}</Text>
              <BadgePill label={c.status || 'ACTIVE'} color={COLORS.healthcareBlue} />
            </View>
          ))}
        </HealthcareCard>
      )}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { padding: 16, paddingBottom: 32 },
  title: { fontSize: 18, fontWeight: '800' },
  section: { fontSize: 15, fontWeight: '800', marginBottom: 8 },
  row: { borderTopWidth: 1, paddingVertical: 8, flexDirection: 'row', alignItems: 'center', gap: 8 },
});
