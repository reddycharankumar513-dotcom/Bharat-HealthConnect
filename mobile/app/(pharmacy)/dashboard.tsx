import React, { useState } from 'react';
import { View, Text, ScrollView, RefreshControl, Alert } from 'react-native';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { healthcareApi } from '@/services/api/healthcareApi';
import { ActionButton, BadgePill, HealthcareCard, useAppTheme } from '@/components/ui/ThemePrimitives';
import { COLORS } from '@/utils/theme';

export default function PharmacyDashboardScreen() {
  const theme = useAppTheme();
  const qc = useQueryClient();
  const [busyId, setBusyId] = useState<string | null>(null);

  const { data: rxRes, isFetching: fetchingRx, refetch: refetchRx } = useQuery({
    queryKey: ['pharmacy-rx'],
    queryFn: () => healthcareApi.listPrescriptions(),
  });
  const { data: invRes, isFetching: fetchingInv, refetch: refetchInv } = useQuery({
    queryKey: ['pharmacy-inv'],
    queryFn: () => healthcareApi.listPharmacyInventory(),
  });

  const rxs = rxRes?.prescriptions || [];
  const inventory = invRes?.inventory || invRes?.batches || [];

  const handleDispense = async (rxId: string) => {
    setBusyId(rxId);
    try {
      const res: any = await healthcareApi.dispensePrescription(rxId, 1);
      Alert.alert('Dispensed Atomically', res?.message || 'Inventory deducted in Firestore transaction.');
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
      contentContainerStyle={{ padding: 16 }}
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
      <HealthcareCard>
        <Text style={{ fontWeight: '800', fontSize: 16, color: theme.text, marginBottom: 8 }}>
          Doctor Electronic Prescriptions ({rxs.length})
        </Text>
        {rxs.slice(0, 8).map((rx: any) => (
          <View key={rx.id} style={{ borderWidth: 1, borderColor: theme.cardBorder, borderRadius: 12, padding: 10, marginBottom: 8 }}>
            <View style={{ flexDirection: 'row', justifyContent: 'space-between', marginBottom: 4 }}>
              <Text style={{ fontWeight: '800', color: theme.text }}>{rx.prescriptionNumber}</Text>
              <BadgePill label={rx.status} color={rx.status === 'DISPENSED' ? COLORS.emerald : COLORS.healthcareBlue} />
            </View>
            <Text style={{ color: theme.textMuted, fontSize: 12, marginBottom: 8 }}>
              Patient: {rx.patient?.user?.fullName || 'Patient'} · Items: {(rx.items || []).map((i: any) => i.medicineName).join(', ')}
            </Text>
            <ActionButton
              label={rx.status === 'DISPENSED' ? 'Already Dispensed (409 Protected)' : 'Verify & Dispense (FEFO Atomic)'}
              variant={rx.status === 'DISPENSED' ? 'outline' : 'primary'}
              loading={busyId === rx.id}
              onPress={() => handleDispense(rx.id)}
            />
          </View>
        ))}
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
