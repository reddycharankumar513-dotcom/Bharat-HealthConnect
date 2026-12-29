import fs from 'node:fs';
import path from 'node:path';
import { ExpoConfig, ConfigContext } from 'expo/config';

const hasGoogleServicesAndroid = fs.existsSync(path.resolve(__dirname, 'google-services.json'));

export default ({ config }: ConfigContext): ExpoConfig => ({
  ...config,
  name: process.env.EXPO_PUBLIC_APP_NAME || 'Bharat HealthConnect',
  slug: 'bharat-healthconnect',
  version: '1.0.0',
  orientation: 'default',
  icon: './assets/images/icon.png',
  scheme: 'bharathealthconnect',
  userInterfaceStyle: 'automatic',
  newArchEnabled: true,
  splash: {
    image: './assets/images/splash-icon.png',
    resizeMode: 'contain',
    backgroundColor: '#071A2B',
  },
  ios: {
    supportsTablet: true,
    bundleIdentifier: 'com.bharathealthconnect.app',
    infoPlist: {
      NSCameraUsageDescription: 'Bharat HealthConnect uses the camera to scan pharmacy QR batches, capture lab specimen barcodes, and upload clinical images for clinician review.',
      NSMicrophoneUsageDescription: 'Bharat HealthConnect uses the microphone for multilingual voice triage in English, Telugu, Hindi, Tamil, Kannada, and Malayalam.',
      NSLocationWhenInUseUsageDescription: 'Bharat HealthConnect uses your GPS coordinates during Emergency SOS to locate nearby verified ambulances and hospital ER units.',
      NSFaceIDUsageDescription: 'Optional biometric lock protects cached offline Personal Health Records on this device.',
      NSPhotoLibraryUsageDescription: 'Select medical reports or diagnostic images to upload securely for clinician review.',
    },
  },
  android: {
    package: 'com.bharathealthconnect.app',
    versionCode: 1,
    adaptiveIcon: {
      foregroundImage: './assets/images/adaptive-icon.png',
      backgroundColor: '#071A2B',
    },
    permissions: [
      'android.permission.CAMERA',
      'android.permission.RECORD_AUDIO',
      'android.permission.ACCESS_FINE_LOCATION',
      'android.permission.ACCESS_COARSE_LOCATION',
      'android.permission.USE_BIOMETRIC',
      'android.permission.POST_NOTIFICATIONS',
    ],
  },
  web: {
    bundler: 'metro',
    favicon: './assets/images/favicon.png',
  },
  plugins: [
    'expo-router',
    'expo-secure-store',
    'expo-sqlite',
    'expo-audio',
    [
      'expo-camera',
      {
        cameraPermission: 'Allow Bharat HealthConnect to scan batch QR codes and capture medical documents.',
      },
    ],
    [
      'expo-location',
      {
        locationWhenInUsePermission: 'Allow Bharat HealthConnect to capture coordinates during Emergency SOS and nearby facility discovery.',
      },
    ],
    [
      'expo-local-authentication',
      {
        faceIDPermission: 'Allow Bharat HealthConnect to protect offline health records with Face ID or fingerprint lock.',
      },
    ],
    [
      'expo-notifications',
      {
        icon: './assets/images/notification-icon.png',
        color: '#0D9488',
      },
    ],
    [
      'expo-speech-recognition',
      {
        microphonePermission: 'Allow Bharat HealthConnect to listen to symptoms in English, Hindi, or Telugu.',
        speechRecognitionPermission: 'Allow Android Speech Recognition for multilingual voice triage.',
      },
    ],
    ...(hasGoogleServicesAndroid ? ['@react-native-google-signin/google-signin'] : []),
  ],
  extra: {
    apiBaseUrl: process.env.EXPO_PUBLIC_API_BASE_URL || 'https://bharat-healthconnect.vercel.app',
    firebaseProjectId: process.env.EXPO_PUBLIC_FIREBASE_PROJECT_ID || 'healthconnect-8d343',
    firebaseDatabaseId: process.env.EXPO_PUBLIC_FIREBASE_DATABASE_ID || '(default)',
    firebaseAuthDomain: process.env.EXPO_PUBLIC_FIREBASE_AUTH_DOMAIN || 'healthconnect-8d343.firebaseapp.com',
    firebaseStorageBucket: process.env.EXPO_PUBLIC_FIREBASE_STORAGE_BUCKET || 'healthconnect-8d343.firebasestorage.app',
    firebaseApiKey: process.env.EXPO_PUBLIC_FIREBASE_API_KEY || '',
    firebaseAppId: process.env.EXPO_PUBLIC_FIREBASE_APP_ID || '',
    googleWebClientId: process.env.EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID || '',
    googleAndroidClientId: process.env.EXPO_PUBLIC_GOOGLE_ANDROID_CLIENT_ID || '',
    eas: {
      projectId: process.env.EXPO_PUBLIC_EAS_PROJECT_ID || 'bharat-healthconnect-mobile-placeholder',
    },
  },
});
