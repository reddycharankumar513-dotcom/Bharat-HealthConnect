import { create } from 'zustand';
import * as LocalAuthentication from 'expo-local-authentication';
import { MobileAuthUser, ROLE_TO_ROUTE_GROUP } from '@/types';
import {
  clearSecureSession,
  getBiometricLockPreference,
  getSecureToken,
  getSecureUserJson,
  saveSecureToken,
  saveSecureUserJson,
  setBiometricLockPreference,
  setUnauthorizedHandler,
} from '@/services/api/client';
import { healthcareApi } from '@/services/api/healthcareApi';
import { signInMobileWithGoogle, signOutMobileFirebase } from '@/services/firebase/firebaseClient';
import { syncPushDeviceTokenWithBackend } from '@/services/notifications/notificationService';
import { purgeSensitiveOfflineRecords } from '@/database/sqlite';

interface AuthState {
  user: MobileAuthUser | null;
  permissions: string[];
  isAuthenticated: boolean;
  isHydrated: boolean;
  biometricEnabled: boolean;
  biometricUnlocked: boolean;
  hydrateSession: () => Promise<void>;
  login: (identifier: string, password: string) => Promise<{ ok: boolean; redirectRoute?: string; error?: string }>;
  loginWithGoogle: () => Promise<{ ok: boolean; redirectRoute?: string; error?: string }>;
  setSessionDirect: (token: string, user: MobileAuthUser, permissions?: string[]) => Promise<string>;
  unlockWithBiometrics: () => Promise<boolean>;
  toggleBiometricLock: (enabled: boolean) => Promise<void>;
  logout: () => Promise<void>;
}

export const useAuthStore = create<AuthState>((set, get) => ({
  user: null,
  permissions: [],
  isAuthenticated: false,
  isHydrated: false,
  biometricEnabled: false,
  biometricUnlocked: true,

  hydrateSession: async () => {
    setUnauthorizedHandler(() => {
      get().logout();
    });
    const [token, userJson, bio] = await Promise.all([
      getSecureToken(),
      getSecureUserJson(),
      getBiometricLockPreference(),
    ]);
    if (token && userJson) {
      try {
        const parsedUser = JSON.parse(userJson) as MobileAuthUser;
        set({
          user: parsedUser,
          isAuthenticated: true,
          biometricEnabled: bio,
          biometricUnlocked: !bio,
          isHydrated: true,
        });
        // Refresh /me silently when online
        healthcareApi
          .me()
          .then((res) => {
            if (res?.user) {
              set({ user: res.user, permissions: res.permissions || [] });
              saveSecureUserJson(JSON.stringify(res.user));
            }
          })
          .catch(() => {});
        return;
      } catch {}
    }
    set({ isHydrated: true, biometricEnabled: bio });
  },

  login: async (identifier, password) => {
    try {
      const res: any = await healthcareApi.login(identifier, password, true);
      if (res?.success && res?.token && res?.user) {
        const route = await get().setSessionDirect(res.token, res.user, res.permissions || []);
        syncPushDeviceTokenWithBackend().catch(() => {});
        return { ok: true, redirectRoute: route };
      }
      return { ok: false, error: res?.message || 'Invalid credentials.' };
    } catch (err: any) {
      return { ok: false, error: err?.message || 'Login failed.' };
    }
  },

  loginWithGoogle: async () => {
    try {
      const idToken = await signInMobileWithGoogle();
      const res: any = await healthcareApi.firebaseSession(idToken);
      if (res?.success && res?.token && res?.user) {
        const route = await get().setSessionDirect(res.token, res.user, res.permissions || []);
        syncPushDeviceTokenWithBackend().catch(() => {});
        return { ok: true, redirectRoute: route };
      }
      return { ok: false, error: res?.message || 'Firebase session exchange failed.' };
    } catch (err: any) {
      return { ok: false, error: err?.message || 'Google Sign-In failed.' };
    }
  },

  setSessionDirect: async (token, user, permissions = []) => {
    await Promise.all([saveSecureToken(token), saveSecureUserJson(JSON.stringify(user))]);
    set({
      user,
      permissions,
      isAuthenticated: true,
      biometricUnlocked: true,
    });
    return ROLE_TO_ROUTE_GROUP[user.role] || '/(patient)/home';
  },

  unlockWithBiometrics: async () => {
    try {
      const hasHw = await LocalAuthentication.hasHardwareAsync();
      const enrolled = await LocalAuthentication.isEnrolledAsync();
      if (!hasHw || !enrolled) {
        set({ biometricUnlocked: true });
        return true;
      }
      const res = await LocalAuthentication.authenticateAsync({
        promptMessage: 'Unlock Bharat HealthConnect Records',
        fallbackLabel: 'Use Device Passcode',
      });
      if (res.success) {
        set({ biometricUnlocked: true });
        return true;
      }
      return false;
    } catch {
      return false;
    }
  },

  toggleBiometricLock: async (enabled) => {
    await setBiometricLockPreference(enabled);
    set({ biometricEnabled: enabled });
  },

  logout: async () => {
    try {
      await Promise.allSettled([
        healthcareApi.unregisterPushDeviceToken(),
        healthcareApi.logout(),
      ]);
    } finally {
      await Promise.all([
        clearSecureSession(),
        signOutMobileFirebase(),
        purgeSensitiveOfflineRecords(),
      ]);
      set({
        user: null,
        permissions: [],
        isAuthenticated: false,
        biometricUnlocked: true,
      });
    }
  },
}));
