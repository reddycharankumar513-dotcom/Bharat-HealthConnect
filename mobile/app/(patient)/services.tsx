import React, { useState } from 'react';
import { View, Text, ScrollView, Alert, StyleSheet } from 'react-native';
import { useLocalSearchParams } from 'expo-router';
import { useQuery } from '@tanstack/react-query';
import { healthcareApi } from '@/services/api/healthcareApi';
import { ActionButton, BadgePill, HealthcareCard, useAppTheme } from '@/components/ui/ThemePrimitives';

export default function PatientConnectedServicesScreen() {
  const { tab } = useLocalSearchParams<{ tab?: string }>();
  const [activeTab, setActiveTab] = useState(tab || 'hospitals');
  const theme = useAppTheme();

  const { data: hospData } = useQuery({ queryKey: ['hospitals'], queryFn: () => healthcareApi.listHospitals(), enabled: activeTab === 'hospitals' });
  const { data: medData } = useQuery({ queryKey: ['meds'], queryFn: () => healthcareApi.listMarketplaceMedicines(), enabled: activeTab === 'medicines' });
  const { data: labData } = useQuery({ queryKey: ['lab-tests'], queryFn: () => healthcareApi.listLabTests(), enabled: activeTab === 'labs' });
  const { data: vacData } = useQuery({ queryKey: ['vaccines'], queryFn: () => healthcareApi.vaccinations(), enabled: activeTab === 'vaccines' });
  const { data: hcData } = useQuery({ queryKey: ['homecare'], queryFn: () => healthcareApi.homeCareBookings(), enabled: activeTab === 'homecare' });
  const { data: renData } = useQuery({ queryKey: ['rentals'], queryFn: () => healthcareApi.equipmentRentals(), enabled: activeTab === 'rentals' });

  return (
    <ScrollView style={{ flex: 1, backgroundColor: theme.bg }} contentContainerStyle={{ padding: 16 }}>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginBottom: 12 }}>
        {['hospitals', 'medicines', 'labs', 'vaccines', 'homecare', 'rentals'].map((k) => (
          <ActionButton key={k} label={k.toUpperCase()} variant={activeTab === k ? 'primary' : 'outline'} onPress={() => setActiveTab(k)} />
        ))}
      </View>

      {activeTab === 'hospitals' &&
        (hospData?.hospitals || []).slice(0, 8).map((h: any) => (
          <HealthcareCard key={h.id}>
            <Text style={{ fontWeight: '800', color: theme.text }}>{h.name}</Text>
            <Text style={{ color: theme.textMuted, fontSize: 12 }}>{h.city}, {h.state} · ER: {h.emergencyPhone}</Text>
          </HealthcareCard>
        ))}

      {activeTab === 'medicines' &&
        (medData?.medicines || []).slice(0, 8).map((m: any) => (
          <HealthcareCard key={m.id}>
            <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
              <Text style={{ fontWeight: '800', color: theme.text }}>{m.name}</Text>
              <BadgePill label={`₹${m.mrpINR || m.price || 45}`} />
            </View>
            <Text style={{ color: theme.textMuted, fontSize: 12, marginBottom: 8 }}>{m.genericName} · {m.dosageForm}</Text>
            <ActionButton
              label="Place Pharmacy Order (Offline Cash/POS)"
              onPress={async () => {
                await healthcareApi.placeMedicineOrder({ medicineId: m.id, quantity: 1, paymentMethod: 'CASH_ON_DELIVERY' });
                Alert.alert('Order Placed', 'Pharmacy order queued with authorized licensed store.');
              }}
            />
          </HealthcareCard>
        ))}

      {activeTab === 'labs' &&
        (labData?.tests || []).slice(0, 8).map((lt: any) => (
          <HealthcareCard key={lt.id}>
            <Text style={{ fontWeight: '800', color: theme.text }}>{lt.name} — ₹{lt.priceINR}</Text>
            <Text style={{ color: theme.textMuted, fontSize: 12, marginBottom: 8 }}>{lt.category} · {lt.turnaroundHours || 24}h turnaround</Text>
            <ActionButton
              label="Book Lab Test (Home Collection / Visit)"
              onPress={async () => {
                await healthcareApi.bookLabTest({ testId: lt.id, collectionType: 'Lab Visit' });
                Alert.alert('Lab Booked', `${lt.name} scheduled cleanly.`);
              }}
            />
          </HealthcareCard>
        ))}

      {activeTab === 'vaccines' && (
        <HealthcareCard>
          <Text style={{ fontWeight: '800', color: theme.text }}>Immunization Records ({(vacData?.vaccinations || vacData?.records || []).length})</Text>
          <Text style={{ color: theme.textMuted, fontSize: 12 }}>MoHFW UIP & cold-chain batch certificates synchronized with PHR.</Text>
        </HealthcareCard>
      )}
      {activeTab === 'homecare' && (
        <HealthcareCard>
          <Text style={{ fontWeight: '800', color: theme.text }}>Home Healthcare Visits ({(hcData?.bookings || []).length})</Text>
          <Text style={{ color: theme.textMuted, fontSize: 12 }}>Home nursing, physiotherapy & diagnostic phlebotomy visits.</Text>
        </HealthcareCard>
      )}
      {activeTab === 'rentals' && (
        <HealthcareCard>
          <Text style={{ fontWeight: '800', color: theme.text }}>Medical Equipment Rentals ({(renData?.rentals || renData?.equipment || []).length})</Text>
          <Text style={{ color: theme.textMuted, fontSize: 12 }}>Oxygen concentrators, wheelchairs & home ICU beds (offline invoice only).</Text>
        </HealthcareCard>
      )}
    </ScrollView>
  );
}
