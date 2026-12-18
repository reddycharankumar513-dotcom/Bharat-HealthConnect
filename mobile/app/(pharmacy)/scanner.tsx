import React, { useState } from 'react';
import { View, Text, TextInput, ScrollView, Alert, StyleSheet } from 'react-native';
import { CameraView, useCameraPermissions } from 'expo-camera';
import { healthcareApi } from '@/services/api/healthcareApi';
import { ActionButton, HealthcareCard, useAppTheme } from '@/components/ui/ThemePrimitives';

export default function PharmacyScannerScreen() {
  const theme = useAppTheme();
  const [permission, requestPermission] = useCameraPermissions();
  const [qrInput, setQrInput] = useState('BHC-QR-DOL-D9001');
  const [batchInfo, setBatchInfo] = useState<any | null>(null);
  const [scanning, setScanning] = useState(false);

  const handleLookup = async (code: string) => {
    try {
      const res: any = await healthcareApi.lookupQrCode(code.trim());
      setBatchInfo(res?.batch || res);
    } catch (err: any) {
      Alert.alert('QR Lookup Notice', err?.message || 'Batch QR code not found.');
    }
  };

  return (
    <ScrollView style={{ flex: 1, backgroundColor: theme.bg }} contentContainerStyle={{ padding: 16 }}>
      <HealthcareCard>
        <Text style={{ fontWeight: '800', fontSize: 16, color: theme.text, marginBottom: 8 }}>Camera QR & Barcode Batch Scanner</Text>
        {!permission?.granted ? (
          <ActionButton label="Grant Camera Permission for Barcode Scan" onPress={() => requestPermission()} />
        ) : (
          <View style={{ gap: 8 }}>
            <ActionButton label={scanning ? 'Pause Camera Viewfinder' : 'Open Live Camera Barcode Scanner'} variant="secondary" onPress={() => setScanning((s) => !s)} />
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
          placeholder="Manual Batch QR (e.g. BHC-QR-DOL-D9001)"
          placeholderTextColor="#94A3B8"
          style={{ borderWidth: 1, borderColor: theme.cardBorder, borderRadius: 12, padding: 10, color: theme.text, marginTop: 12, marginBottom: 10 }}
        />
        <ActionButton label="Resolve Batch & Expiry" onPress={() => handleLookup(qrInput)} />

        {batchInfo && (
          <View style={{ marginTop: 12, padding: 12, borderRadius: 12, borderWidth: 1, borderColor: theme.cardBorder }}>
            <Text style={{ fontWeight: '800', color: theme.text }}>{batchInfo.medicine?.name || 'Verified Batch'}</Text>
            <Text style={{ color: theme.textMuted, fontSize: 12 }}>
              Batch: {batchInfo.batchNumber} · Qty: {batchInfo.quantity} · Expiry: {batchInfo.expiryDate}
            </Text>
          </View>
        )}
      </HealthcareCard>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  camera: { width: '100%', height: 220, borderRadius: 14, overflow: 'hidden' },
});
