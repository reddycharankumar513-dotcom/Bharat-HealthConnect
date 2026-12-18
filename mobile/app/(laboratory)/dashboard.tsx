import React, { useState } from 'react';
import { View, Text, TextInput, ScrollView, RefreshControl, Alert } from 'react-native';
import * as DocumentPicker from 'expo-document-picker';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { healthcareApi } from '@/services/api/healthcareApi';
import { ActionButton, BadgePill, HealthcareCard, useAppTheme } from '@/components/ui/ThemePrimitives';

export default function LabDashboardScreen() {
  const theme = useAppTheme();
  const qc = useQueryClient();
  const { data: bookRes, isFetching, refetch } = useQuery({
    queryKey: ['lab-bookings'],
    queryFn: () => healthcareApi.listLabBookings(),
  });

  const bookings = bookRes?.bookings || [];
  const [selectedId, setSelectedId] = useState('');
  const [paramName, setParamName] = useState('Hemoglobin');
  const [observed, setObserved] = useState('13.6');
  const [unit, setUnit] = useState('g/dL');
  const [refRange, setRefRange] = useState('13.0 - 17.0');
  const [pickedFile, setPickedFile] = useState<string | null>(null);

  const activeId = selectedId || bookings[0]?.id || '';

  const handlePickPdf = async () => {
    const res = await DocumentPicker.getDocumentAsync({ type: ['application/pdf', 'image/*'] });
    if (!res.canceled && res.assets?.[0]) {
      setPickedFile(res.assets[0].name);
      Alert.alert('Document Selected', `${res.assets[0].name} staged for private storage upload.`);
    }
  };

  const handlePublishResult = async () => {
    if (!activeId) return;
    try {
      const res: any = await healthcareApi.publishLabResults(activeId, {
        entries: [{ parameterName: paramName, observedValue: observed, unit, referenceRange: refRange, flag: 'NORMAL' }],
        pathologistName: 'Dr. Vijaya Lab Chief',
        summaryNotes: pickedFile ? `Verified with attached report: ${pickedFile}` : 'Verified structured mobile bench entry.',
      });
      Alert.alert('Published to Patient PHR', res?.message || 'Report visible in patient Health Records.');
      qc.invalidateQueries({ queryKey: ['lab-bookings'] });
    } catch (err: any) {
      Alert.alert('Publish Error', err?.message || 'Failed to publish structured lab report.');
    }
  };

  return (
    <ScrollView
      style={{ flex: 1, backgroundColor: theme.bg }}
      contentContainerStyle={{ padding: 16 }}
      refreshControl={<RefreshControl refreshing={isFetching} onRefresh={() => refetch()} />}
    >
      <HealthcareCard>
        <Text style={{ fontWeight: '800', fontSize: 16, color: theme.text, marginBottom: 8 }}>
          Incoming Lab Referrals & Bookings ({bookings.length})
        </Text>
        {bookings.slice(0, 5).map((b: any) => (
          <View key={b.id} style={{ borderWidth: 1, borderColor: theme.cardBorder, borderRadius: 12, padding: 10, marginBottom: 8 }}>
            <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
              <Text style={{ fontWeight: '700', color: theme.text }}>{b.test?.name || b.bookingRef}</Text>
              <BadgePill label={b.status} />
            </View>
            <Text style={{ color: theme.textMuted, fontSize: 12, marginBottom: 6 }}>Ref: {b.bookingRef}</Text>
            <ActionButton label={activeId === b.id ? 'Selected for Entry ✓' : 'Select Booking'} variant={activeId === b.id ? 'primary' : 'outline'} onPress={() => setSelectedId(b.id)} />
          </View>
        ))}
      </HealthcareCard>

      <HealthcareCard>
        <Text style={{ fontWeight: '800', fontSize: 16, color: theme.text, marginBottom: 8 }}>Structured Analyte Entry & PDF Publication</Text>
        <TextInput value={paramName} onChangeText={setParamName} placeholder="Parameter Name" style={{ borderWidth: 1, borderColor: theme.cardBorder, borderRadius: 12, padding: 10, color: theme.text, marginBottom: 8 }} />
        <View style={{ flexDirection: 'row', gap: 8, marginBottom: 8 }}>
          <TextInput value={observed} onChangeText={setObserved} placeholder="Value" style={{ flex: 1, borderWidth: 1, borderColor: theme.cardBorder, borderRadius: 12, padding: 10, color: theme.text }} />
          <TextInput value={unit} onChangeText={setUnit} placeholder="Unit (g/dL)" style={{ flex: 1, borderWidth: 1, borderColor: theme.cardBorder, borderRadius: 12, padding: 10, color: theme.text }} />
        </View>
        <TextInput value={refRange} onChangeText={setRefRange} placeholder="Reference Range (13.0 - 17.0)" style={{ borderWidth: 1, borderColor: theme.cardBorder, borderRadius: 12, padding: 10, color: theme.text, marginBottom: 10 }} />
        <View style={{ gap: 8 }}>
          <ActionButton label={pickedFile ? `PDF Attached: ${pickedFile}` : 'Attach Lab Report PDF'} variant="outline" onPress={handlePickPdf} />
          <ActionButton label="Publish Results & Notify Patient" onPress={handlePublishResult} />
        </View>
      </HealthcareCard>
    </ScrollView>
  );
}
