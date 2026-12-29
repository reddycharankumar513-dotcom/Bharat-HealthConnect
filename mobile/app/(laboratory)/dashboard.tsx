import React, { useState } from 'react';
import { View, Text, TextInput, ScrollView, RefreshControl, Alert } from 'react-native';
import * as DocumentPicker from 'expo-document-picker';
import * as Sharing from 'expo-sharing';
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

const FLAGS = ['NORMAL', 'LOW', 'HIGH', 'CRITICAL'] as const;

export default function LabDashboardScreen() {
  const theme = useAppTheme();
  const qc = useQueryClient();
  const { data: bookRes, isFetching, error: bookErr, refetch } = useQuery({
    queryKey: ['lab-bookings'],
    queryFn: () => healthcareApi.listLabBookings(),
  });

  const bookings = bookRes?.bookings || [];
  const [selectedId, setSelectedId] = useState('');
  const [paramName, setParamName] = useState('Hemoglobin');
  const [observed, setObserved] = useState('13.6');
  const [unit, setUnit] = useState('g/dL');
  const [refRange, setRefRange] = useState('13.0 - 17.0');
  const [flag, setFlag] = useState<string>('NORMAL');
  const [pickedFile, setPickedFile] = useState<string | null>(null);
  const [publishing, setPublishing] = useState(false);
  const [publishedReport, setPublishedReport] = useState<{ id: string; reportNumber?: string } | null>(null);

  const activeId = selectedId || bookings[0]?.id || '';

  const handlePickPdf = async () => {
    const res = await DocumentPicker.getDocumentAsync({ type: ['application/pdf', 'image/*'] });
    if (!res.canceled && res.assets?.[0]) {
      setPickedFile(res.assets[0].name);
      Alert.alert('Document Selected', `${res.assets[0].name} staged for report summary.`);
    }
  };

  const handlePublishResult = async () => {
    if (!activeId || !paramName.trim() || !observed.trim()) {
      Alert.alert('Validation', 'Select a lab booking and enter analyte parameter & measured value.');
      return;
    }
    setPublishing(true);
    try {
      const res: any = await healthcareApi.publishLabResults(activeId, {
        entries: [{ parameterName: paramName.trim(), observedValue: observed.trim(), unit: unit.trim(), referenceRange: refRange.trim(), flag }],
        pathologistName: 'Dr. Vijaya Lab Chief',
        summaryNotes: pickedFile ? `Verified with attached report: ${pickedFile}` : 'Verified structured mobile bench entry.',
      });
      if (res?.report?.id) {
        setPublishedReport({ id: res.report.id, reportNumber: res.report.reportNumber });
      }
      Alert.alert(
        'Published to Patient PHR',
        res?.report?.reportNumber ? `Published Report ${res.report.reportNumber}` : res?.message || 'Report visible in patient Health Records.'
      );
      qc.invalidateQueries({ queryKey: ['lab-bookings'] });
    } catch (err: any) {
      Alert.alert('Publish Error', err?.message || 'Failed to publish structured lab report.');
    } finally {
      setPublishing(false);
    }
  };

  return (
    <ScrollView
      style={{ flex: 1, backgroundColor: theme.bg }}
      contentContainerStyle={{ padding: 16, paddingBottom: 32 }}
      refreshControl={<RefreshControl refreshing={isFetching} onRefresh={() => refetch()} />}
    >
      {!!bookErr && <ErrorBannerCard message={(bookErr as any)?.message} code={(bookErr as any)?.code} onRetry={() => refetch()} />}

      <HealthcareCard>
        <Text style={{ fontWeight: '800', fontSize: 16, color: theme.text, marginBottom: 8 }}>
          Incoming Lab Referrals &amp; Bookings ({bookings.length})
        </Text>
        {isFetching && bookings.length === 0 ? (
          <SkeletonCard lines={3} />
        ) : bookings.length === 0 ? (
          <EmptyStateCard title="No Pending Lab Referrals" description="Doctor-ordered diagnostic tests appear here." />
        ) : (
          bookings.slice(0, 6).map((b: any) => (
            <View key={b.id} style={{ borderWidth: 1, borderColor: theme.cardBorder, borderRadius: 12, padding: 10, marginBottom: 8 }}>
              <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
                <Text style={{ fontWeight: '700', color: theme.text, flex: 1 }}>{b.test?.name || b.bookingRef}</Text>
                <BadgePill label={b.status} />
              </View>
              <Text style={{ color: theme.textMuted, fontSize: 12, marginBottom: 6 }}>Ref: {b.bookingRef}</Text>
              <ActionButton
                label={activeId === b.id ? 'Selected for Entry ✓' : 'Select Booking'}
                variant={activeId === b.id ? 'primary' : 'outline'}
                onPress={() => setSelectedId(b.id)}
              />
            </View>
          ))
        )}
      </HealthcareCard>

      <HealthcareCard>
        <Text style={{ fontWeight: '800', fontSize: 16, color: theme.text, marginBottom: 8 }}>
          Structured Analyte Entry &amp; PDF Publication
        </Text>
        <TextInput value={paramName} onChangeText={setParamName} placeholder="Parameter Name" placeholderTextColor="#94A3B8" style={{ borderWidth: 1, borderColor: theme.cardBorder, borderRadius: 12, padding: 12, color: theme.text, marginBottom: 8, minHeight: 48 }} />
        <View style={{ flexDirection: 'row', gap: 8, marginBottom: 8 }}>
          <TextInput value={observed} onChangeText={setObserved} placeholder="Value" placeholderTextColor="#94A3B8" style={{ flex: 1, borderWidth: 1, borderColor: theme.cardBorder, borderRadius: 12, padding: 12, color: theme.text, minHeight: 48 }} />
          <TextInput value={unit} onChangeText={setUnit} placeholder="Unit (g/dL)" placeholderTextColor="#94A3B8" style={{ flex: 1, borderWidth: 1, borderColor: theme.cardBorder, borderRadius: 12, padding: 12, color: theme.text, minHeight: 48 }} />
        </View>
        <TextInput value={refRange} onChangeText={setRefRange} placeholder="Reference Range (13.0 - 17.0)" placeholderTextColor="#94A3B8" style={{ borderWidth: 1, borderColor: theme.cardBorder, borderRadius: 12, padding: 12, color: theme.text, marginBottom: 8, minHeight: 48 }} />

        <View style={{ flexDirection: 'row', gap: 6, marginBottom: 10 }}>
          {FLAGS.map((fl) => (
            <View key={fl} style={{ flex: 1 }}>
              <ActionButton label={fl} variant={flag === fl ? (fl === 'CRITICAL' ? 'danger' : 'secondary') : 'outline'} onPress={() => setFlag(fl)} />
            </View>
          ))}
        </View>

        <View style={{ gap: 8 }}>
          <ActionButton label={pickedFile ? `PDF Attached: ${pickedFile}` : 'Attach Original Lab Report PDF'} variant="outline" onPress={handlePickPdf} />
          <ActionButton label="Publish Results & Notify Patient" loading={publishing} onPress={handlePublishResult} />
        </View>

        {publishedReport && (
          <View style={{ marginTop: 12, padding: 12, borderRadius: 12, borderWidth: 1, borderColor: COLORS.emerald }}>
            <BadgePill label={`Published: ${publishedReport.reportNumber || publishedReport.id}`} color={COLORS.emerald} />
            <View style={{ marginTop: 8 }}>
              <ActionButton
                label="Download / View Generated Report PDF"
                variant="secondary"
                onPress={async () => {
                  const uri = await healthcareApi.downloadLabReportPdf(publishedReport.id, publishedReport.reportNumber);
                  if (await Sharing.isAvailableAsync()) await Sharing.shareAsync(uri, { mimeType: 'application/pdf' });
                }}
              />
            </View>
          </View>
        )}
      </HealthcareCard>
    </ScrollView>
  );
}
