import React, { useState } from 'react';
import { View, Text, ScrollView, Image, Alert } from 'react-native';
import * as ImagePicker from 'expo-image-picker';
import { healthcareApi } from '@/services/api/healthcareApi';
import { ActionButton, BadgePill, HealthcareCard, useAppTheme } from '@/components/ui/ThemePrimitives';
import { COLORS } from '@/utils/theme';

const MODALITIES = ['CHEST_XRAY', 'SKIN', 'RETINAL', 'BRAIN_MRI'] as const;

export default function MedVisionScreen() {
  const theme = useAppTheme();
  const [modality, setModality] = useState<string>('CHEST_XRAY');
  const [imageAsset, setImageAsset] = useState<ImagePicker.ImagePickerAsset | null>(null);
  const [result, setResult] = useState<any | null>(null);
  const [uploading, setUploading] = useState(false);

  const pickImage = async (useCamera: boolean) => {
    const res = useCamera
      ? await ImagePicker.launchCameraAsync({ quality: 0.85 })
      : await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], quality: 0.85 });
    if (!res.canceled && res.assets?.[0]) {
      setImageAsset(res.assets[0]);
      setResult(null);
    }
  };

  const handleQueueUpload = async () => {
    if (!imageAsset) return;
    setUploading(true);
    try {
      const fd = new FormData();
      fd.append('image', {
        uri: imageAsset.uri,
        name: imageAsset.fileName || `scan_${Date.now()}.jpg`,
        type: imageAsset.mimeType || 'image/jpeg',
      } as any);
      fd.append('modality', modality);
      const res: any = await healthcareApi.uploadVisionImage(fd);
      setResult(res);
      Alert.alert('Queued for Clinician Review', res?.message || 'Image passed quality gate and was routed for specialist review.');
    } catch (err: any) {
      Alert.alert('Upload Notice', err?.message || 'Unable to upload medical image.');
    } finally {
      setUploading(false);
    }
  };

  return (
    <ScrollView style={{ flex: 1, backgroundColor: theme.bg }} contentContainerStyle={{ padding: 16 }}>
      <HealthcareCard>
        <BadgePill label="RESEARCH / QUALITY GATE MODE ONLY" color={COLORS.warningAmber} />
        <Text style={{ fontWeight: '900', fontSize: 18, color: theme.text, marginTop: 8 }}>
          MedVision AI Upload & Clinician Review
        </Text>
        <Text style={{ color: theme.textMuted, fontSize: 12, marginTop: 4, lineHeight: 18 }}>
          Transparency Notice: Zero validated CXR/MRI/Skin CNN weights are loaded on disk or in mobile bundles. Bharat HealthConnect performs deterministic resolution/exposure quality validation and routes uploads strictly to licensed clinician review—never fabricating disease diagnoses or Grad-CAM heatmaps.
        </Text>
      </HealthcareCard>

      <HealthcareCard>
        <Text style={{ fontWeight: '800', color: theme.text, marginBottom: 8 }}>Select Modality & Capture Image</Text>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginBottom: 12 }}>
          {MODALITIES.map((m) => (
            <ActionButton key={m} label={m} variant={modality === m ? 'primary' : 'outline'} onPress={() => setModality(m)} />
          ))}
        </View>
        <View style={{ flexDirection: 'row', gap: 8 }}>
          <View style={{ flex: 1 }}><ActionButton label="Camera" variant="secondary" onPress={() => pickImage(true)} /></View>
          <View style={{ flex: 1 }}><ActionButton label="Gallery" variant="outline" onPress={() => pickImage(false)} /></View>
        </View>

        {imageAsset && (
          <View style={{ marginTop: 14, gap: 10 }}>
            <Image source={{ uri: imageAsset.uri }} style={{ width: '100%', height: 220, borderRadius: 14 }} resizeMode="cover" />
            <Text style={{ color: theme.textMuted, fontSize: 12 }}>
              Dimensions: {imageAsset.width}x{imageAsset.height}px ({imageAsset.width >= 224 && imageAsset.height >= 224 ? 'Resolution OK >=224px' : 'Low Resolution Warning'})
            </Text>
            <ActionButton label="Run Quality Check & Queue for Doctor Review" loading={uploading} onPress={handleQueueUpload} />
          </View>
        )}

        {result && (
          <Text style={{ color: COLORS.emerald, fontWeight: '700', marginTop: 10, fontSize: 12 }}>
            Queued ID: {result?.imageRecord?.id || 'Stored Privately'} · Destination: CLINICIAN_REVIEW_QUEUE
          </Text>
        )}
      </HealthcareCard>
    </ScrollView>
  );
}
