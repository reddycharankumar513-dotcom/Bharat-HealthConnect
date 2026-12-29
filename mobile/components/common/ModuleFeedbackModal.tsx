import React, { useState } from 'react';
import { View, Text, Modal, TextInput, Switch, Pressable, StyleSheet, Alert } from 'react-native';
import { healthcareApi } from '@/services/api/healthcareApi';
import { useSettingsStore } from '@/stores/useSettingsStore';
import { ActionButton, useAppTheme } from '@/components/ui/ThemePrimitives';
import { COLORS } from '@/utils/theme';

interface Props {
  visible: boolean;
  onClose: () => void;
  moduleId: string;
  moduleLabel: string;
  referenceId?: string;
}

export const ModuleFeedbackModal: React.FC<Props> = ({
  visible,
  onClose,
  moduleId,
  moduleLabel,
  referenceId,
}) => {
  const theme = useAppTheme();
  const { language } = useSettingsStore();
  const [rating, setRating] = useState(5);
  const [comment, setComment] = useState('');
  const [anonymous, setAnonymous] = useState(false);
  const [isGrievance, setIsGrievance] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = async () => {
    if (!comment.trim() && rating <= 3) {
      Alert.alert('Details Helpful', 'Please enter a short note describing your experience.');
      return;
    }
    setSubmitting(true);
    try {
      const langCode = language.split('-')[0];
      if (isGrievance) {
        const res: any = await healthcareApi.submitGrievance({
          module: moduleId,
          category: 'SERVICE_QUALITY',
          subject: `${moduleLabel} Feedback Grievance`,
          description: comment.trim() || `Rating ${rating}/5 reported`,
          priority: rating <= 2 ? 'HIGH' : 'MEDIUM',
          referenceId,
          language: langCode,
        });
        Alert.alert('Grievance Logged', `Reference: ${res?.grievance?.grievanceRef || res?.grievance?.id || 'Submitted'}`);
      } else {
        await healthcareApi.submitModuleFeedback({
          module: moduleId,
          rating,
          comment: comment.trim() || `${rating}/5 mobile feedback`,
          language: langCode,
          isAnonymous: anonymous,
          referenceId,
        });
        Alert.alert('Thank You', 'Your feedback has been recorded for service quality review.');
      }
      setComment('');
      onClose();
    } catch (err: any) {
      Alert.alert('Feedback Error', err?.message || 'Unable to submit right now.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <View style={styles.backdrop}>
        <View style={[styles.sheet, { backgroundColor: theme.surface, borderColor: theme.cardBorder }]}>
          <Text style={[styles.title, { color: theme.text }]}>Feedback — {moduleLabel}</Text>
          <Text style={{ color: theme.textMuted, fontSize: 12, marginBottom: 12 }}>
            Select a 1–5 star rating or escalate an issue as a tracked grievance.
          </Text>

          <View style={styles.starsRow}>
            {[1, 2, 3, 4, 5].map((star) => (
              <Pressable
                key={star}
                onPress={() => setRating(star)}
                accessibilityRole="button"
                accessibilityLabel={`Rate ${star} out of 5`}
                style={[
                  styles.starChip,
                  {
                    backgroundColor: star <= rating ? COLORS.medicalTeal : theme.bg,
                    borderColor: star <= rating ? COLORS.medicalTeal : theme.cardBorder,
                  },
                ]}
              >
                <Text style={{ color: star <= rating ? '#FFF' : theme.text, fontWeight: '800' }}>{star} ★</Text>
              </Pressable>
            ))}
          </View>

          <TextInput
            value={comment}
            onChangeText={setComment}
            multiline
            numberOfLines={3}
            placeholder="Share feedback in English, Telugu, or Hindi..."
            placeholderTextColor="#94A3B8"
            style={[styles.input, { color: theme.text, borderColor: theme.cardBorder }]}
          />

          <View style={styles.toggleRow}>
            <Text style={{ color: theme.text, fontSize: 13 }}>Submit Anonymously</Text>
            <Switch value={anonymous} onValueChange={setAnonymous} />
          </View>
          <View style={styles.toggleRow}>
            <Text style={{ color: theme.text, fontSize: 13 }}>Escalate as Formal Grievance</Text>
            <Switch value={isGrievance} onValueChange={setIsGrievance} />
          </View>

          <View style={{ flexDirection: 'row', gap: 10, marginTop: 14 }}>
            <View style={{ flex: 1 }}>
              <ActionButton label="Cancel" variant="outline" onPress={onClose} />
            </View>
            <View style={{ flex: 1 }}>
              <ActionButton label={isGrievance ? 'Log Grievance' : 'Submit'} onPress={handleSubmit} loading={submitting} />
            </View>
          </View>
        </View>
      </View>
    </Modal>
  );
};

const styles = StyleSheet.create({
  backdrop: { flex: 1, backgroundColor: 'rgba(7,26,43,0.65)', justifyContent: 'flex-end' },
  sheet: { borderTopLeftRadius: 22, borderTopRightRadius: 22, borderWidth: 1, padding: 18 },
  title: { fontSize: 17, fontWeight: '800', marginBottom: 4 },
  starsRow: { flexDirection: 'row', gap: 8, marginBottom: 12 },
  starChip: { flex: 1, minHeight: 42, borderRadius: 10, borderWidth: 1, alignItems: 'center', justifyContent: 'center' },
  input: { borderWidth: 1, borderRadius: 12, padding: 10, minHeight: 82, textAlignVertical: 'top', marginBottom: 10 },
  toggleRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingVertical: 6 },
});
