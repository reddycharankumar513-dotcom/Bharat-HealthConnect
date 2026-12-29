import React, { useState } from 'react';
import { View, Text, TextInput, ScrollView, RefreshControl, Alert } from 'react-native';
import { useRouter } from 'expo-router';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { healthcareApi } from '@/services/api/healthcareApi';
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

export default function PharmacyDashboardScreen() {
  const router = useRouter();
  const theme = useAppTheme();
  const qc = useQueryClient();
  const [busyId, setBusyId] = useState<string | null>(null);
  const [rxSearch, setRxSearch] = useState('');

  const { data: rxRes, isFetching: fetchingRx, error: rxErr, refetch: refetchRx } = useQuery({
    queryKey: ['pharmacy-rx'],
    queryFn: () => healthcareApi.listPrescriptions(),
  });
  const { data: invRes, isFetching: fetchingInv, error: invErr, refetch: refetchInv } = useQuery({
    queryKey: ['pharmacy-inv'],
    queryFn: () => healthcareApi.listPharmacyInventory(),
  });

  const rxs = (rxRes?.prescriptions || []).filter((rx: any) =>
    !rxSearch.trim()
      ? true
      : `${rx.prescriptionNumber || ''} ${rx.patient?.user?.fullName || ''}`.toLowerCase().includes(rxSearch.toLowerCase())
  );
  const inventory = invRes?.inventory || invRes?.batches || [];

  const handleDispense = async (rxId: string) => {
    setBusyId(rxId);
    try {
      const res: any = await healthcareApi.dispensePrescription(rxId, 1);
      const dspRef = res?.dispensingRecord?.dispenseNumber;
      Alert.alert(
        'Dispensed Atomically',
        dspRef ? `Receipt: ${dspRef}. Inventory decremented safely.` : res?.message || 'Inventory deducted in transaction.'
      );
      qc.invalidateQueries({ queryKey: ['pharmacy-rx'] });
      qc.invalidateQueries({ queryKey: ['pharmacy-inv'] });
    } catch (err: any) {
      Alert.alert('Dispense Safety Guard', err?.message || 'Blocked expired batch, insufficient stock, or double dispense.');
    } finally {
      setBusyId(null);
    }
  };

  return (
    <ScrollView
      style={{ flex: 1, backgroundColor: theme.bg }}
      contentContainerStyle={{ padding: 16, paddingBottom: 32 }}
      refreshControl={
        <RefreshControl
          refreshing={fetchingRx || fetchingInv}
          onRefresh={() => {
            refetchRx();
            refetchInv();
          }}
        />
      }
    >
      {!!(rxErr || invErr) && (
        <ErrorBannerCard
          message={((rxErr || invErr) as any)?.message || 'Unable to load pharmacy data'}
          code={((rxErr || invErr) as any)?.code}
          onRetry={() => {
            refetchRx();
            refetchInv();
          }}
        />
      )}

      <HealthcareCard>
        <Text style={{ fontWeight: '800', fontSize: 16, color: theme.text, marginBottom: 8 }}>
          Electronic Prescriptions Queue ({rxs.length})
        </Text>
        <TextInput
          value={rxSearch}
          onChangeText={setRxSearch}
          placeholder="Search by BHC-RX ID or patient name..."
          placeholderTextColor="#94A3B8"
          style={{ borderWidth: 1, borderColor: theme.cardBorder, borderRadius: 12, padding: 12, color: theme.text, marginBottom: 10, minHeight: 48 }}
        />
        <View style={{ marginBottom: 10 }}>
          <ActionButton label="Open QR / Batch Scanner" variant="secondary" onPress={() => router.push('/(pharmacy)/scanner')} />
        </View>

        {fetchingRx && rxs.length === 0 ? (
          <SkeletonCard lines={3} />
        ) : rxs.length === 0 ? (
          <EmptyStateCard title="No Matching Prescriptions" description="Authorized e-Prescriptions appear here for verification and FEFO dispensing." />
        ) : (
          rxs.slice(0, 10).map((rx: any) => {
            const fullyDispensed = rx.status === 'DISPENSED' || rx.status === 'FULLY_DISPENSED';
            return (
              <View key={rx.id} style={{ borderWidth: 1, borderColor: theme.cardBorder, borderRadius: 12, padding: 12, marginBottom: 8 }}>
                <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 4 }}>
                  <Text style={{ fontWeight: '800', color: theme.text }}>{rx.prescriptionNumber || rx.id}</Text>
                  <BadgePill label={rx.status || 'ISSUED'} color={fullyDispensed ? COLORS.emerald : COLORS.healthcareBlue} />
                </View>
                <Text style={{ color: theme.textMuted, fontSize: 12, marginBottom: 8 }}>
                  Patient: {rx.patient?.user?.fullName || 'Patient'} · Items: {(rx.items || []).map((i: any) => i.medicineName).join(', ')}
                </Text>
                <ActionButton
                  label={fullyDispensed ? 'Already Dispensed (409 Protected)' : 'Verify & Dispense (FEFO Atomic)'}
                  variant={fullyDispensed ? 'outline' : 'primary'}
                  disabled={fullyDispensed}
                  loading={busyId === rx.id}
                  onPress={() => handleDispense(rx.id)}
                />
              </View>
            );
          })
        )}
      </HealthcareCard>

      <HealthcareCard>
        <Text style={{ fontWeight: '800', fontSize: 16, color: theme.text, marginBottom: 8 }}>
          Live Batch Inventory ({inventory.length})
        </Text>
        {inventory.slice(0, 10).map((b: any) => (
          <View key={b.id} style={{ paddingVertical: 6, borderBottomWidth: 1, borderBottomColor: theme.cardBorder }}>
            <Text style={{ fontWeight: '700', color: theme.text }}>{b.medicine?.name || b.medicineName || 'Medicine'}</Text>
            <Text style={{ color: theme.textMuted, fontSize: 12 }}>
              Qty: {b.totalQuantity ?? b.quantity ?? 0} · Batch: {b.batchNumber || 'Active'} · Exp: {b.expiryDate || 'Tracked'}
            </Text>
          </View>
        ))}
      </HealthcareCard>
    </ScrollView>
  );
}
