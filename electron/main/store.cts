import Store from 'electron-store';
import type {
  AppSettings,
  FortyTwoCursusSnapshot,
  SalahScheduleResult,
} from '../../src/shared/ipc/channels.js';

export interface HostCredentialsRecord {
  clientId: string | null;
  clientSecretEncrypted: string | null;
  encryptionMode: 'safeStorage' | 'aes-gcm' | null;
  redirectUri: string | null;
  updatedAt: number | null;
}

export interface SecureStoreSchema {
  settings: AppSettings;
  hostCredentials: HostCredentialsRecord;
  authTokens: {
    accessToken: string | null;
    refreshToken: string | null;
    expiresAt: number | null;
    login: string | null;
    campusId: number | null;
    avatarUrl: string | null;
  };
  cursusSnapshot: FortyTwoCursusSnapshot | null;
  salahCache: SalahScheduleResult | null;
}

const DEFAULT_STORE: SecureStoreSchema = {
  settings: {
    theme: 'light',
    defaultCampusId: 16,
    defaultCursusId: 21,
    salah: {
      city: 'Khouribga',
      country: 'Morocco',
      method: 3,
      notifyBeforeMinutes: 10,
      enabled: true,
    },
  },
  hostCredentials: {
    clientId: null,
    clientSecretEncrypted: null,
    encryptionMode: null,
    redirectUri: null,
    updatedAt: null,
  },
  authTokens: {
    accessToken: null,
    refreshToken: null,
    expiresAt: null,
    login: null,
    campusId: null,
    avatarUrl: null,
  },
  cursusSnapshot: null,
  salahCache: null,
};

export const appStore = new Store<SecureStoreSchema>({
  name: '42-workspace-config',
  defaults: DEFAULT_STORE,
});

export function getSettings(): AppSettings {
  return appStore.get('settings');
}

export function updateSettings(patch: Partial<AppSettings>): AppSettings {
  const current = appStore.get('settings');
  const next: AppSettings = {
    ...current,
    ...patch,
    salah: {
      ...current.salah,
      ...(patch.salah ?? {}),
    },
  };
  appStore.set('settings', next);
  return next;
}
