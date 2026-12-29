import React, { useState } from 'react';
import { View, Text, ScrollView, TextInput, RefreshControl, Alert, Linking } from 'react-native';
import { useLocalSearchParams } from 'expo-router';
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

export default function PatientConnectedServicesScreen() {
  const { tab } = useLocalSearchParams<{ tab?: string }>();
  const initial = ['hospitals', 'medicines', 'orders', 'labs'].includes(String(tab)) ? String(tab) : 'hospitals';
  const [activeTab, setActiveTab] = useState(initial);
  const [hospSearch, setHospSearch] = useState('');
  const [medSearch, setMedSearch] = useState('');
  const [deliveryAddress, setDeliveryAddress] = useState('');
  const theme = useAppTheme();
  const qc = useQueryClient();

  const { data: hospData, isFetching: fHosp, error: eHosp, refetch: rHosp } = useQuery({
    queryKey: ['hospitals'],
    queryFn: () => healthcareApi.listHospitals(),
    enabled: activeTab === 'hospitals',
  });
  const { data: medData, isFetching: fMed, error: eMed, refetch: rMed } = useQuery({
    queryKey: ['meds'],
    queryFn: () => healthcareApi.listMarketplaceMedicines(),
    enabled: activeTab === 'medicines',
  });
  const { data: orderData, isFetching: fOrd, error: eOrd, refetch: rOrd } = useQuery({
    queryKey: ['my-med-orders'],
    queryFn: () => healthcareApi.listMedicineOrders(),
    enabled: activeTab === 'orders',
  });
  const { data: labData, isFetching: fLab, error: eLab, refetch: rLab } = useQuery({
    queryKey: ['lab-tests'],
    queryFn: () => healthcareApi.listLabTests(),
    enabled: activeTab === 'labs',
  });

  const hospitals = (hospData?.hospitals || []).filter((h: any) =>
    !hospSearch.trim() ? true : `${h.name} ${h.city} ${h.state}`.toLowerCase().includes(hospSearch.toLowerCase())
  );
  const medicines = (medData?.medicines || []).filter((m: any) =>
    !medSearch.trim() ? true : `${m.name} ${m.genericName}`.toLowerCase().includes(medSearch.toLowerCase())
  );
  const orders = orderData?.orders || [];
  const labTests = labData?.tests || [];

  const activeError =
    activeTab === 'hospitals' ? eHosp : activeTab === 'medicines' ? eMed : activeTab === 'orders' ? eOrd : eLab;

  const refreshActive = () => {
    if (activeTab === 'hospitals') rHosp();
    else if (activeTab === 'medicines') rMed();
    else if (activeTab === 'orders') rOrd();
    else rLab();
  };

  return (
    <ScrollView
      style={{ flex: 1, backgroundColor: theme.bg }}
      contentContainerStyle={{ padding: 16, paddingBottom: 32 }}
      refreshControl={<RefreshControl refreshing={fHosp || fMed || fOrd || fLab} onRefresh={refreshActive} />}
    >
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginBottom: 12 }}>
        {[
          { key: 'hospitals', label: 'Hospitals' },
          { key: 'medicines', label: 'Medicines' },
          { key: 'orders', label: 'My Orders' },
          { key: 'labs', label: 'Lab Tests' },
        ].map((item) => (
          <ActionButton
            key={item.key}
            label={item.label}
            variant={activeTab === item.key ? 'primary' : 'outline'}
            onPress={() => setActiveTab(item.key)}
          />
        ))}
      </View>

      {!!activeError && (
        <ErrorBannerCard
          message={(activeError as any)?.message || 'Failed to load service data'}
          code={(activeError as any)?.code}
          onRetry={refreshActive}
        />
      )}

      {activeTab === 'hospitals' && (
        <>
          <TextInput
            value={hospSearch}
            onChangeText={setHospSearch}
            placeholder="Search verified hospitals or city..."
            placeholderTextColor="#94A3B8"
            style={{ borderWidth: 1, borderColor: theme.cardBorder, borderRadius: 12, padding: 12, color: theme.text, backgroundColor: theme.surface, marginBottom: 10, minHeight: 48 }}
          />
          {fHosp && hospitals.length === 0 ? (
            <SkeletonCard lines={3} />
          ) : hospitals.length === 0 ? (
            <EmptyStateCard title="No Hospitals Found" description="Try another city or hospital name." />
          ) : (
            hospitals.slice(0, 12).map((h: any) => (
              <HealthcareCard key={h.id}>
                <Text style={{ fontWeight: '800', color: theme.text, fontSize: 15 }}>{h.name}</Text>
                <Text style={{ color: theme.textMuted, fontSize: 12, marginTop: 2, marginBottom: 8 }}>
                  {h.city}, {h.state} · ER: {h.emergencyPhone || '108'}
                </Text>
                {!!h.emergencyPhone && (
                  <ActionButton label={`Call Hospital: ${h.emergencyPhone}`} variant="outline" onPress={() => Linking.openURL(`tel:${h.emergencyPhone}`)} />
                )}
              </HealthcareCard>
            ))
          )}
        </>
      )}

      {activeTab === 'medicines' && (
        <>
          <TextInput
            value={medSearch}
            onChangeText={setMedSearch}
            placeholder="Search medicines by brand or generic name..."
            placeholderTextColor="#94A3B8"
            style={{ borderWidth: 1, borderColor: theme.cardBorder, borderRadius: 12, padding: 12, color: theme.text, backgroundColor: theme.surface, marginBottom: 8, minHeight: 48 }}
          />
          <TextInput
            value={deliveryAddress}
            onChangeText={setDeliveryAddress}
            placeholder="Delivery address / ward / pickup note (Cash/POS only)"
            placeholderTextColor="#94A3B8"
            style={{ borderWidth: 1, borderColor: theme.cardBorder, borderRadius: 12, padding: 12, color: theme.text, backgroundColor: theme.surface, marginBottom: 10, minHeight: 48 }}
          />
          {fMed && medicines.length === 0 ? (
            <SkeletonCard lines={3} />
          ) : medicines.length === 0 ? (
            <EmptyStateCard title="No Medicines Match" description="Try another generic or brand medicine search." />
          ) : (
            medicines.slice(0, 12).map((m: any) => (
              <HealthcareCard key={m.id}>
                <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
                  <Text style={{ fontWeight: '800', color: theme.text, flex: 1 }}>{m.name}</Text>
                  <BadgePill label={`₹${m.mrpINR || m.price || 45}`} color={COLORS.healthcareBlue} />
                </View>
                <Text style={{ color: theme.textMuted, fontSize: 12, marginBottom: 8 }}>
                  {m.genericName} · {m.dosageForm}
                </Text>
                <ActionButton
                  label="Place Cash/POS Order (No Online Payment)"
                  onPress={async () => {
                    try {
                      await healthcareApi.placeMedicineOrder({
                        medicineId: m.id,
                        quantity: 1,
                        deliveryAddress: deliveryAddress.trim() || 'Pickup / Cash on Delivery',
                        paymentMethod: 'CASH_ON_DELIVERY',
                      });
                      qc.invalidateQueries({ queryKey: ['my-med-orders'] });
                      Alert.alert('Order Placed', 'Medicine order sent to licensed pharmacy (pay Cash/POS on receipt).');
                      setActiveTab('orders');
                    } catch (err: any) {
                      Alert.alert('Order Notice', err?.message || 'Unable to place medicine order.');
                    }
                  }}
                />
              </HealthcareCard>
            ))
          )}
        </>
      )}

      {activeTab === 'orders' && (
        <>
          {fOrd && orders.length === 0 ? (
            <SkeletonCard lines={3} />
          ) : orders.length === 0 ? (
            <EmptyStateCard
              title="No Pharmacy Orders Yet"
              description="Order medicines from verified licensed stores using Cash/POS."
              actionLabel="Browse Medicines"
              onAction={() => setActiveTab('medicines')}
            />
          ) : (
            orders.map((o: any) => (
              <HealthcareCard key={o.id}>
                <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
                  <Text style={{ fontWeight: '800', color: theme.text }}>
                    {o.medicine?.name || o.orderNumber || `Order ${String(o.id).slice(0, 8)}`}
                  </Text>
                  <BadgePill label={o.status || 'ORDERED'} color={COLORS.medicalTeal} />
                </View>
                <Text style={{ color: theme.textMuted, fontSize: 12, marginTop: 4 }}>
                  Qty: {o.quantity || 1} · Total: ₹{o.totalAmountINR || o.totalPrice || 0} · {o.paymentMethod || 'CASH_ON_DELIVERY'}
                </Text>
              </HealthcareCard>
            ))
          )}
        </>
      )}

      {activeTab === 'labs' && (
        <>
          {fLab && labTests.length === 0 ? (
            <SkeletonCard lines={3} />
          ) : labTests.length === 0 ? (
            <EmptyStateCard title="No Diagnostic Tests Listed" description="Pull to refresh lab catalog." />
          ) : (
            labTests.slice(0, 12).map((lt: any) => (
              <HealthcareCard key={lt.id}>
                <Text style={{ fontWeight: '800', color: theme.text }}>{lt.name} — ₹{lt.priceINR}</Text>
                <Text style={{ color: theme.textMuted, fontSize: 12, marginBottom: 8 }}>
                  {lt.category} · {lt.turnaroundHours || 24}h turnaround
                </Text>
                <ActionButton
                  label="Book Diagnostic Test"
                  onPress={async () => {
                    try {
                      await healthcareApi.bookLabTest({ testId: lt.id, collectionType: 'Lab Visit' });
                      Alert.alert('Lab Test Booked', `${lt.name} scheduled cleanly.`);
                    } catch (err: any) {
                      Alert.alert('Booking Notice', err?.message || 'Unable to book diagnostic test.');
                    }
                  }}
                />
              </HealthcareCard>
            ))
          )}
        </>
      )}
    </ScrollView>
  );
}
