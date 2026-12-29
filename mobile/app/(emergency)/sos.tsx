import React, { useEffect, useState } from 'react';
import { View, Text, TextInput, StyleSheet, ScrollView, Linking, Alert } from 'react-native';
import * as Location from 'expo-location';
import { useRouter } from 'expo-router';
import { useQuery } from '@tanstack/react-query';
import { healthcareApi } from '@/services/api/healthcareApi';
import { useSettingsStore } from '@/stores/useSettingsStore';
import { useAuthStore } from '@/stores/useAuthStore';
import { BUNDLED_WHO_ICMR_FIRST_AID } from '@/database/sqlite';
import { ActionButton, BadgePill, ErrorBannerCard, HealthcareCard, SkeletonCard, useAppTheme } from '@/components/ui/ThemePrimitives';
import { COLORS } from '@/utils/theme';

const EMERGENCY_TYPES = [
  { label: 'Cardiac / Chest Pain', code: 'CARDIAC' },
  { label: 'Road Accident / Trauma', code: 'TRAUMA_ACCIDENT' },
  { label: 'Breathing Difficulty', code: 'RESPIRATORY' },
  { label: 'Stroke Symptoms', code: 'STROKE' },
  { label: 'Obstetric / Maternal', code: 'OBSTETRIC' },
  { label: 'Other Emergency', code: 'GENERAL_EMERGENCY' },
];

export default function EmergencySosScreen() {
  const router = useRouter();
  const theme = useAppTheme();
  const { user } = useAuthStore();
  const { manualOffline, networkConnected } = useSettingsStore();
  const isOffline = manualOffline || !networkConnected;

  const [coords, setCoords] = useState<{ lat: number; lng: number; acc?: number } | null>(null);
  const [manualAddress, setManualAddress] = useState('');
  const [emergencyType, setEmergencyType] = useState(EMERGENCY_TYPES[0].code);
  const [contactPhone, setContactPhone] = useState('');
  const [loading, setLoading] = useState(false);
  const [activeSosRef, setActiveSosRef] = useState<string | null>(null);
  const [sosState, setSosState] = useState<any | null>(null);
  const [cancelCountdown, setCancelCountdown] = useState<number>(0);

  const captureGps = async () => {
    try {
      const { status } = await Location.requestForegroundPermissionsAsync();
      if (status !== 'granted') {
        Alert.alert('GPS Permission Denied', 'Enter landmark / address manually below or dial 112 / 108 directly.');
        return;
      }
      const pos = await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.High });
      setCoords({
        lat: pos.coords.latitude,
        lng: pos.coords.longitude,
        acc: pos.coords.accuracy ?? undefined,
      });
    } catch {
      Alert.alert('Location Unavailable', 'Use manual location input or dial 112 / 108.');
    }
  };

  useEffect(() => {
    captureGps().catch(() => {});
  }, []);

  useEffect(() => {
    if (cancelCountdown <= 0) return;
    const t = setTimeout(() => setCancelCountdown((c) => c - 1), 1000);
    return () => clearTimeout(t);
  }, [cancelCountdown]);

  const { data: nearbyRes, isFetching: fetchingNearby, error: nearbyErr, refetch: refetchNearby } = useQuery({
    queryKey: ['nearby-er', coords?.lat || 17.4156, coords?.lng || 78.4347],
    queryFn: () => healthcareApi.nearbyEmergency(coords?.lat || 17.4156, coords?.lng || 78.4347),
    enabled: !isOffline,
  });

  const handleTriggerSos = async () => {
    if (isOffline) {
      Alert.alert(
        'Offline Mode — Calling Recommended',
        'Live ambulance dispatch requires internet connectivity. Use the native 112 / 108 phone dialer buttons above; GPS coordinates are shown for voice relay.'
      );
      return;
    }
    if (!coords && !manualAddress.trim()) {
      Alert.alert('Location Required', 'Wait for GPS lock or enter a street landmark before activating SOS.');
      return;
    }
    setLoading(true);
    try {
      const res: any = await healthcareApi.triggerSos({
        callerName: user?.fullName || 'Emergency Mobile Caller',
        callerPhone: contactPhone.trim() || user?.phone || undefined,
        forSelf: true,
        pickupAddress: manualAddress.trim() || (coords ? `GPS ${coords.lat.toFixed(5)}, ${coords.lng.toFixed(5)}` : 'Unknown'),
        lat: coords?.lat,
        lng: coords?.lng,
        gpsAccuracyM: coords?.acc,
        locationSource: coords ? 'GPS' : 'MANUAL',
        emergencyType,
        idempotencyKey: `mob-sos-${Date.now()}`,
      });
      if (res?.success && res?.request) {
        setActiveSosRef(res.request.sosRef || res.request.id);
        setSosState(res);
        setCancelCountdown(10);
      } else {
        Alert.alert('SOS Notice', res?.message || 'Call 112 or 108 immediately.');
      }
    } catch (err: any) {
      Alert.alert('Dispatch Fallback', `${err?.message || 'Network unavailable'}. Dial 112 or 108 immediately.`);
    } finally {
      setLoading(false);
    }
  };

  const handleCancelSos = async () => {
    if (!activeSosRef) return;
    try {
      await healthcareApi.cancelSos(activeSosRef, 'Cancelled by caller via mobile');
      setActiveSosRef(null);
      setSosState(null);
      setCancelCountdown(0);
      Alert.alert('Cancelled', 'Emergency SOS request cancelled cleanly.');
    } catch (err: any) {
      Alert.alert('Cancel Error', err?.message || 'Unable to cancel SOS.');
    }
  };

  const handleRefreshStatus = async () => {
    if (!activeSosRef) return;
    try {
      const tracked: any = await healthcareApi.trackSos(activeSosRef);
      if (tracked) setSosState(tracked);
    } catch (err: any) {
      Alert.alert('Tracking Notice', err?.message || 'Unable to refresh live status.');
    }
  };

  const nearbyHospitals = nearbyRes?.hospitals || [];

  return (
    <ScrollView contentContainerStyle={[styles.container, { backgroundColor: theme.bg }]}>
      <View style={styles.headerRow}>
        <Text style={[styles.title, { color: COLORS.emergencyRed }]}>Emergency SOS &amp; Dispatch</Text>
        <BadgePill label={isOffline ? 'OFFLINE SAFETY MODE' : '24x7 PUBLIC ACCESS'} color={COLORS.emergencyRed} />
      </View>

      <HealthcareCard>
        <Text style={{ fontWeight: '800', color: theme.text, marginBottom: 8 }}>Immediate National Helpline Dialers</Text>
        <View style={{ flexDirection: 'row', gap: 10 }}>
          <View style={{ flex: 1 }}>
            <ActionButton label="Call 112" variant="danger" onPress={() => Linking.openURL('tel:112')} />
          </View>
          <View style={{ flex: 1 }}>
            <ActionButton label="Call 108 (EMS)" variant="danger" onPress={() => Linking.openURL('tel:108')} />
          </View>
        </View>
      </HealthcareCard>

      <HealthcareCard>
        <Text style={{ fontWeight: '800', color: theme.text, marginBottom: 6 }}>Location &amp; Patient Emergency Context</Text>
        <Text style={{ color: theme.textMuted, fontSize: 12, marginBottom: 8 }}>
          {coords
            ? `GPS Locked: ${coords.lat.toFixed(5)}, ${coords.lng.toFixed(5)} (±${Math.round(coords.acc || 25)}m)`
            : 'GPS acquiring or unavailable — enter manual landmark below'}
        </Text>
        <ActionButton label="Refresh GPS Coordinates" variant="outline" onPress={captureGps} />
        <TextInput
          value={manualAddress}
          onChangeText={setManualAddress}
          placeholder="Manual Street / Landmark (if GPS blocked)"
          placeholderTextColor="#94A3B8"
          style={[styles.input, { color: theme.text, borderColor: theme.cardBorder, marginTop: 10 }]}
        />
        <TextInput
          value={contactPhone}
          onChangeText={setContactPhone}
          keyboardType="phone-pad"
          placeholder="Caller Phone (Optional for EMS callback)"
          placeholderTextColor="#94A3B8"
          style={[styles.input, { color: theme.text, borderColor: theme.cardBorder }]}
        />

        <View style={styles.chipWrap}>
          {EMERGENCY_TYPES.map((et) => (
            <ActionButton
              key={et.code}
              label={et.label}
              variant={emergencyType === et.code ? 'secondary' : 'outline'}
              onPress={() => setEmergencyType(et.code)}
            />
          ))}
        </View>

        {!activeSosRef ? (
          <View style={{ marginTop: 14 }}>
            <ActionButton
              label={isOffline ? 'SOS Offline — Use 112 / 108 Above' : 'ACTIVATE EMERGENCY SOS DISPATCH'}
              variant="danger"
              loading={loading}
              onPress={handleTriggerSos}
            />
          </View>
        ) : (
          <View style={{ gap: 10, marginTop: 14 }}>
            <Text style={{ color: COLORS.emergencyRed, fontWeight: '800' }}>
              SOS Reference: {activeSosRef} · State: {sosState?.request?.state || sosState?.request?.status || 'PROVIDERS_ALERTED'}
            </Text>
            <Text style={{ color: theme.textMuted, fontSize: 12 }}>
              Alerted verified nearby ambulances (an ambulance is only confirmed dispatched once an operator accepts). Call 108 for life-threatening delays.
            </Text>
            <ActionButton label="Refresh Live Dispatch Status" variant="secondary" onPress={handleRefreshStatus} />
            <ActionButton
              label={cancelCountdown > 0 ? `Cancel Accidental Activation (${cancelCountdown}s)` : 'Cancel SOS Request'}
              variant="outline"
              onPress={handleCancelSos}
            />
          </View>
        )}
      </HealthcareCard>

      {!isOffline && (
        <HealthcareCard>
          <Text style={{ fontWeight: '800', color: theme.text, marginBottom: 8 }}>
            Nearby Verified Emergency Hospitals ({nearbyHospitals.length})
          </Text>
          {fetchingNearby && nearbyHospitals.length === 0 ? (
            <SkeletonCard lines={2} />
          ) : nearbyErr ? (
            <ErrorBannerCard message={(nearbyErr as any)?.message || 'Unable to load nearby hospitals'} onRetry={() => refetchNearby()} />
          ) : (
            nearbyHospitals.slice(0, 3).map((h: any) => (
              <View key={h.id} style={{ borderWidth: 1, borderColor: theme.cardBorder, borderRadius: 12, padding: 10, marginBottom: 8 }}>
                <Text style={{ fontWeight: '800', color: theme.text }}>{h.name}</Text>
                <Text style={{ color: theme.textMuted, fontSize: 12, marginBottom: 6 }}>
                  {h.city} · {h.distanceKm != null ? `${h.distanceKm.toFixed(1)} km away` : 'ER Verified'}
                </Text>
                {!!h.emergencyPhone && (
                  <ActionButton label={`Call ER: ${h.emergencyPhone}`} variant="outline" onPress={() => Linking.openURL(`tel:${h.emergencyPhone}`)} />
                )}
              </View>
            ))
          )}
        </HealthcareCard>
      )}

      <HealthcareCard>
        <Text style={{ fontWeight: '800', color: theme.text, marginBottom: 8 }}>Offline First-Aid Instructions (Bundled Local Pack)</Text>
        {BUNDLED_WHO_ICMR_FIRST_AID.map((g) => (
          <View key={g.id} style={{ marginBottom: 10 }}>
            <Text style={{ fontWeight: '700', color: COLORS.medicalTeal, fontSize: 13 }}>{g.title}</Text>
            {g.steps.map((s, idx) => (
              <Text key={idx} style={{ color: theme.textMuted, fontSize: 12, marginTop: 2 }}>• {s}</Text>
            ))}
          </View>
        ))}
        <ActionButton label="Back" variant="outline" onPress={() => router.back()} />
      </HealthcareCard>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { flexGrow: 1, padding: 16, paddingTop: 40 },
  headerRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 },
  title: { fontSize: 20, fontWeight: '900' },
  input: { borderWidth: 1, borderRadius: 12, paddingHorizontal: 12, paddingVertical: 10, fontSize: 14, marginBottom: 10, minHeight: 48 },
  chipWrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 6 },
});
