import React, { useState } from 'react';
import { View, Text, ScrollView, TextInput, RefreshControl, Switch, Alert, StyleSheet } from 'react-native';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import * as Location from 'expo-location';
import { healthcareApi } from '@/services/api/healthcareApi';
import { useSettingsStore } from '@/stores/useSettingsStore';
import { useSyncStore } from '@/services/sync/syncEngine';
import { ActionButton, BadgePill, HealthcareCard, useAppTheme } from '@/components/ui/ThemePrimitives';
import { COLORS } from '@/utils/theme';

export default function MobileMedicalUnitDashboardScreen() {
  const theme = useAppTheme();
  const qc = useQueryClient();
  const { manualOffline, networkConnected } = useSettingsStore();
  const { enqueueMobileClinicVisit } = useSyncStore();
  const isOffline = manualOffline || !networkConnected;

  const [dutyGpsActive, setDutyGpsActive] = useState(false);
  const [patientFirstName, setPatientFirstName] = useState('');
  const [chiefComplaint, setChiefComplaint] = useState('');

  const { data: unitRes, isFetching: f1, refetch: r1 } = useQuery({
    queryKey: ['mobile-units'],
    queryFn: () => healthcareApi.listMobileUnits(),
    enabled: !isOffline,
  });
  const { data: campRes, isFetching: f2, refetch: r2 } = useQuery({
    queryKey: ['medical-camps'],
    queryFn: () => healthcareApi.listMedicalCamps(),
    enabled: !isOffline,
  });

  const units = unitRes?.units || unitRes?.mobileUnits || [];
  const camps = campRes?.camps || [];

  const shareDutyLocation = async (unitId: string) => {
    if (!dutyGpsActive) {
      Alert.alert('On-Duty Required', 'Toggle Active Camp Duty ON before sharing vehicle coordinates.');
      return;
    }
    try {
      const perm = await Location.requestForegroundPermissionsAsync();
      if (perm.status !== 'granted') {
        Alert.alert('Location Denied', 'Enable foreground GPS permission or update stop arrival manually.');
        return;
      }
      const pos = await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Balanced });
      await healthcareApi.updateMobileUnitLocation(unitId, {
        latitude: pos.coords.latitude,
        longitude: pos.coords.longitude,
        dutyActive: true,
      });
      Alert.alert('Updated', 'On-duty Mobile Medical Unit location updated.');
    } catch (err: any) {
      Alert.alert('Notice', err?.message || 'Unable to update vehicle location.');
    }
  };

  const logCampPatient = async (campId: string) => {
    if (!patientFirstName.trim()) {
      Alert.alert('Required', 'Enter patient first name for camp queue.');
      return;
    }
    try {
      if (isOffline) {
        await enqueueMobileClinicVisit({ campId, patientFirstName: patientFirstName.trim(), chiefComplaint: chiefComplaint || 'Camp OPD' });
        Alert.alert('Saved Offline', 'Camp patient registration queued locally in SQLite.');
      } else {
        await healthcareApi.recordCampVisit(campId, { patientFirstName: patientFirstName.trim(), chiefComplaint: chiefComplaint || 'Camp OPD' });
        Alert.alert('Recorded', 'Camp visit registered & atomic camp inventory updated.');
        qc.invalidateQueries({ queryKey: ['medical-camps'] });
      }
      setPatientFirstName('');
      setChiefComplaint('');
    } catch (err: any) {
      Alert.alert('Notice', err?.message || 'Unable to register camp patient.');
    }
  };

  return (
    <ScrollView
      style={{ flex: 1, backgroundColor: theme.bg }}
      contentContainerStyle={styles.container}
      refreshControl={<RefreshControl refreshing={f1 || f2} onRefresh={() => { r1(); r2(); }} />}
    >
      <HealthcareCard>
        <Text style={[styles.title, { color: theme.text }]}>Mobile Medical Unit (MMU) Console</Text>
        <Text style={{ color: theme.textMuted, fontSize: 12, marginTop: 4 }}>
          Demo Vehicle Registry — GPS updates operate strictly during authorized camp duty hours.
        </Text>
        <View style={styles.toggleRow}>
          <Text style={{ color: theme.text, fontWeight: '700' }}>Authorized Camp Duty GPS</Text>
          <Switch value={dutyGpsActive} onValueChange={setDutyGpsActive} />
        </View>
      </HealthcareCard>

      <HealthcareCard>
        <Text style={[styles.section, { color: theme.text }]}>Registered MMUs ({units.length})</Text>
        {units.map((u: any) => (
          <View key={u.id} style={[styles.row, { borderColor: theme.cardBorder }]}>
            <View style={{ flex: 1 }}>
              <Text style={{ color: theme.text, fontWeight: '800' }}>{u.unitRef || u.vehicleReg || u.id}</Text>
              <Text style={{ color: theme.textMuted, fontSize: 12 }}>District: {u.districtId || 'Guntur'} · Status: {u.status}</Text>
            </View>
            <ActionButton label="Update Duty GPS" variant="outline" onPress={() => shareDutyLocation(u.id)} />
          </View>
        ))}
      </HealthcareCard>

      <HealthcareCard>
        <Text style={[styles.section, { color: theme.text }]}>Scheduled Village Camps ({camps.length})</Text>
        <TextInput
          value={patientFirstName}
          onChangeText={setPatientFirstName}
          placeholder="Camp Patient Name"
          placeholderTextColor="#94A3B8"
          style={[styles.input, { color: theme.text, borderColor: theme.cardBorder }]}
        />
        <TextInput
          value={chiefComplaint}
          onChangeText={setChiefComplaint}
          placeholder="Service / Chief Complaint"
          placeholderTextColor="#94A3B8"
          style={[styles.input, { color: theme.text, borderColor: theme.cardBorder }]}
        />
        {camps.map((c: any) => (
          <View key={c.id} style={[styles.campItem, { borderColor: theme.cardBorder }]}>
            <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 6 }}>
              <Text style={{ color: theme.text, fontWeight: '800', flex: 1 }}>{c.campRef || c.villageName || c.id}</Text>
              <BadgePill label={c.status || 'SCHEDULED'} color={COLORS.emerald} />
            </View>
            <Text style={{ color: theme.textMuted, fontSize: 12, marginBottom: 8 }}>
              Date: {c.scheduledDate || 'Upcoming'} · Registered: {c.registeredCount ?? 0}
            </Text>
            <ActionButton label="Register Camp Visit" onPress={() => logCampPatient(c.id)} />
          </View>
        ))}
      </HealthcareCard>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { padding: 16, paddingBottom: 32 },
  title: { fontSize: 18, fontWeight: '800' },
  section: { fontSize: 15, fontWeight: '800', marginBottom: 8 },
  toggleRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginTop: 10 },
  row: { borderTopWidth: 1, paddingVertical: 10, gap: 8 },
  campItem: { borderTopWidth: 1, paddingVertical: 10 },
  input: { borderWidth: 1, borderRadius: 12, padding: 10, marginBottom: 8 },
});
