import * as Notifications from 'expo-notifications';
import Constants from 'expo-constants';
import { Platform } from 'react-native';
import { healthcareApi } from '@/services/api/healthcareApi';

Notifications.setNotificationHandler({
  handleNotification: async () => ({
    shouldShowAlert: true,
    shouldPlaySound: true,
    shouldSetBadge: true,
    shouldShowBanner: true,
    shouldShowList: true,
  }),
});

export async function registerForHealthcareNotifications(): Promise<{ granted: boolean; reason?: string }> {
  try {
    const { status: existing } = await Notifications.getPermissionsAsync();
    let finalStatus = existing;
    if (existing !== 'granted') {
      const { status } = await Notifications.requestPermissionsAsync();
      finalStatus = status;
    }
    if (finalStatus !== 'granted') {
      return { granted: false, reason: 'Notification permissions declined.' };
    }
    if (Platform.OS === 'android') {
      await Notifications.setNotificationChannelAsync('clinical-alerts', {
        name: 'Clinical & Appointment Alerts',
        importance: Notifications.AndroidImportance.HIGH,
      });
    }
    return { granted: true };
  } catch {
    return { granted: false, reason: 'Notification API unavailable in headless environment.' };
  }
}

export async function syncPushDeviceTokenWithBackend(): Promise<{ registered: boolean; reason?: string }> {
  try {
    const perm = await registerForHealthcareNotifications();
    if (!perm.granted) return { registered: false, reason: perm.reason };

    const projectId = (Constants.expoConfig?.extra as any)?.eas?.projectId;
    let token: string | null = null;
    if (projectId && projectId !== 'bharat-healthconnect-mobile-placeholder') {
      const expoTok = await Notifications.getExpoPushTokenAsync({ projectId }).catch(() => null);
      token = expoTok?.data || null;
    }
    if (!token) {
      const devTok = await Notifications.getDevicePushTokenAsync().catch(() => null);
      token = devTok?.data ? String(devTok.data) : null;
    }
    if (!token) {
      return { registered: false, reason: 'Push token requires EAS projectId or physical device FCM registration.' };
    }

    const platform = Platform.OS === 'ios' ? 'ios' : Platform.OS === 'android' ? 'android' : 'web';
    await healthcareApi.registerPushDeviceToken(token, platform);
    return { registered: true };
  } catch (err: any) {
    return { registered: false, reason: err?.message || 'Unable to register push token.' };
  }
}

/**
 * Privacy Rule: Lock-screen alerts must NEVER disclose raw diagnoses, sensitive lab results, or Rx drugs.
 */
export async function schedulePrivacySafeReminder(
  category: 'APPOINTMENT' | 'LAB_READY' | 'MEDICINE' | 'SOS',
  delaySeconds = 2
) {
  const safeCopy: Record<typeof category, { title: string; body: string }> = {
    APPOINTMENT: { title: 'Bharat HealthConnect Appointment', body: 'You have an upcoming scheduled OPD appointment. Open the app to view details.' },
    LAB_READY: { title: 'Diagnostic Update Available', body: 'A new verified diagnostic report is ready in your encrypted Health Records locker.' },
    MEDICINE: { title: 'Medication Schedule Reminder', body: 'Time for your scheduled dose. Open Bharat HealthConnect for details.' },
    SOS: { title: 'Emergency Dispatch Status Update', body: 'Your emergency coordination request status has been updated.' },
  };
  const copy = safeCopy[category];
  try {
    await Notifications.scheduleNotificationAsync({
      content: { title: copy.title, body: copy.body },
      trigger: { type: Notifications.SchedulableTriggerInputTypes.TIME_INTERVAL, seconds: delaySeconds },
    });
    return true;
  } catch {
    return false;
  }
}
