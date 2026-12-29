import React, { useState } from 'react';
import { View, Text, TextInput, ScrollView, Alert, StyleSheet } from 'react-native';
import { CameraView, useCameraPermissions } from 'expo-camera';
import { healthcareApi } from '@/services/api/healthcareApi';
import { ActionButton, BadgePill, HealthcareCard, useAppTheme } from '@/components/ui/ThemePrimitives';
import { COLORS } from '@/utils/theme';

export default function PharmacyScannerScreen() {
  const theme = useAppTheme();
  const [permission, requestPermission] = useCameraPermissions();
  const [qrInput, setQrInput] = useState('BHC-QR-DOL-D9001');
  const [batchInfo, setBatchInfo] = useState<any | null>(null);
  const [rxVerifyInfo, setRxVerifyInfo] = useState<any | null>(null);
  const [scanning, setScanning] = useState(false);

  const handleLookup = async (rawCode: string) => {
    const code = rawCode.trim();
    if (!code) return;
    setBatchInfo(null);
    setRxVerifyInfo(null);
    try {
      if (code.startsWith('BHC-VRF-')) {
        const res: any = await healthcareApi.verifyRecordQr(code);
        setRxVerifyInfo(res);
      } else {
        const res: any = await healthcareApi.lookupQrCode(code);
        setBatchInfo(res?.batch || res);
      }
    } catch (err: any) {
      Alert.alert('QR Lookup Notice', err?.message || 'Batch or Prescription verification QR not found.');
    }
  };

  return (
    <ScrollView style={{ flex: 1, backgroundColor: theme.bg }} contentContainerStyle={{ padding: 16 }}>
      <HealthcareCard>
        <Text style={{ fontWeight: '800', fontSize: 16, color: theme.text, marginBottom: 8 }}>
          Camera QR &amp; Barcode Scanner (Batches &amp; e-Rx)
        </Text>
        {!permission?.granted ? (
          <ActionButton label="Grant Camera Permission for Barcode Scan" onPress={() => requestPermission()} />
        ) : (
          <View style={{ gap: 8 }}>
            <ActionButton
              label={scanning ? 'Pause Camera Viewfinder' : 'Open Live Camera QR Scanner'}
              variant="secondary"
              onPress={() => setScanning((s) => !s)}
            />
            {scanning && (
              <CameraView
                style={styles.camera}
                onBarcodeScanned={(ev) => {
                  if (ev.data) {
                    setScanning(false);
                    setQrInput(ev.data);
                    handleLookup(ev.data);
                  }
                }}
              />
            )}
          </View>
        )}

        <TextInput
          value={qrInput}
          onChangeText={setQrInput}
          placeholder="Batch QR (BHC-QR-...) or Rx Verify QR (BHC-VRF-...)"
          placeholderTextColor="#94A3B8"
          style={{ borderWidth: 1, borderColor: theme.cardBorder, borderRadius: 12, padding: 12, color: theme.text, marginTop: 12, marginBottom: 10, minHeight: 48 }}
        />
        <ActionButton label="Verify QR / Resolve Batch" onPress={() => handleLookup(qrInput)} />

        {batchInfo && (
          <View style={{ marginTop: 12, padding: 12, borderRadius: 12, borderWidth: 1, borderColor: theme.cardBorder }}>
            <Text style={{ fontWeight: '800', color: theme.text }}>{batchInfo.medicine?.name || 'Verified Batch'}</Text>
            <Text style={{ color: theme.textMuted, fontSize: 12 }}>
              Batch: {batchInfo.batchNumber} · Qty: {batchInfo.quantity} · Expiry: {batchInfo.expiryDate}
            </Text>
          </View>
        )}

        {rxVerifyInfo && (
          <View style={{ marginTop: 12, padding: 12, borderRadius: 12, borderWidth: 1, borderColor: COLORS.emerald }}>
            <BadgePill label={rxVerifyInfo.verified ? 'AUTHENTICATED e-Rx' : 'UNVERIFIED'} color={COLORS.emerald} />
            <Text style={{ fontWeight: '800', color: theme.text, marginTop: 6 }}>
              Ref: {rxVerifyInfo.metadata?.referenceNumber || 'Prescription'}
            </Text>
            <Text style={{ color: theme.textMuted, fontSize: 12 }}>
              Status: {rxVerifyInfo.metadata?.status || 'Issued'}
            </Text>
          </View>
        )}
      </HealthcareCard>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  camera: { width: '100%', height: 220, borderRadius: 12, overflow: 'hidden', marginTop: 8 },
});
