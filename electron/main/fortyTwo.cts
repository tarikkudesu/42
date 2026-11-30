import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { app, BrowserWindow, safeStorage } from 'electron';
import type {
  Auth42Status,
  FortyTwoCursusSnapshot,
  FortyTwoUserProjectRecord,
  LeaderboardEntry,
  LeaderboardQuery,
  LeaderboardResponse,
  Save42CredentialsRequest,
} from '../../src/shared/ipc/channels.js';
import { appStore } from './store.cjs';

const DEFAULT_API_BASE = 'https://api.intra.42.fr';
const LEADERBOARD_TTL_MS = 20 * 60 * 1000; // Ported 20-minute TTL from The-Official-New-Leets
const MAIN_CURSUS_ID = 21;
const MAX_AVATAR_BYTES = 2 * 1024 * 1024;

let clientCredsToken: { value: string; expiresAt: number } | null = null;
const leaderboardCache = new Map<string, { entries: LeaderboardEntry[]; fetchedAt: number }>();

function maskClientId(id: string): string {
  const clean = id.trim();
  if (!clean) return '';
  if (clean.length <= 10) return `${clean.slice(0, 3)}•••`;
  return `${clean.slice(0, 8)}•••${clean.slice(-4)}`;
}

function getOrCreateMachineAesKey(): Buffer {
  const userDataDir = app.getPath('userData');
  fs.mkdirSync(userDataDir, { recursive: true, mode: 0o700 });
  const keyPath = path.join(userDataDir, '.host-key');
  if (fs.existsSync(keyPath)) {
    const raw = fs.readFileSync(keyPath);
    if (raw.length === 32) return raw;
  }
  const key = crypto.randomBytes(32);
  fs.writeFileSync(keyPath, key, { mode: 0o600 });
  return key;
}

function encryptSecret(secret: string): { payload: string; mode: 'safeStorage' | 'aes-gcm' } {
  if (safeStorage.isEncryptionAvailable()) {
    return {
      payload: safeStorage.encryptString(secret).toString('base64'),
      mode: 'safeStorage',
    };
  }
  const key = getOrCreateMachineAesKey();
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv('aes-256-gcm', key, iv);
  const encrypted = Buffer.concat([cipher.update(secret, 'utf8'), cipher.final()]);
  const tag = cipher.getAuthTag();
  return {
    payload: `${iv.toString('base64')}:${tag.toString('base64')}:${encrypted.toString('base64')}`,
    mode: 'aes-gcm',
  };
}

function decryptSecret(payload: string, mode: 'safeStorage' | 'aes-gcm' | null): string {
  if (!payload || !mode) return '';
  try {
    if (mode === 'safeStorage') {
      if (!safeStorage.isEncryptionAvailable()) return '';
      return safeStorage.decryptString(Buffer.from(payload, 'base64'));
    }
    const [ivB64, tagB64, dataB64] = payload.split(':');
    if (!ivB64 || !tagB64 || !dataB64) return '';
    const key = getOrCreateMachineAesKey();
    const decipher = crypto.createDecipheriv('aes-256-gcm', key, Buffer.from(ivB64, 'base64'));
    decipher.setAuthTag(Buffer.from(tagB64, 'base64'));
    const decrypted = Buffer.concat([
      decipher.update(Buffer.from(dataB64, 'base64')),
      decipher.final(),
    ]);
    return decrypted.toString('utf8');
  } catch {
    return '';
  }
}

function get42Config() {
  const apiBase = (process.env.FORTYTWO_API_BASE || DEFAULT_API_BASE).replace(/\/+$/, '');
  const hostCreds = appStore.get('hostCredentials');
  const hostClientId = hostCreds?.clientId?.trim() || '';
  const hostClientSecret = hostCreds?.clientSecretEncrypted
    ? decryptSecret(hostCreds.clientSecretEncrypted, hostCreds.encryptionMode)
    : '';

  if (hostClientId && hostClientSecret) {
    return {
      apiBase,
      clientId: hostClientId,
      clientSecret: hostClientSecret,
      redirectUri:
        hostCreds.redirectUri?.trim() ||
        process.env.FORTYTWO_REDIRECT_URI?.trim() ||
        'http://localhost:3000/api/auth42/callback',
      configured: true,
      credentialSource: 'host' as const,
    };
  }

  const clientId = process.env.FORTYTWO_CLIENT_ID?.trim() || '';
  const clientSecret = process.env.FORTYTWO_CLIENT_SECRET?.trim() || '';
  const redirectUri =
    process.env.FORTYTWO_REDIRECT_URI?.trim() || 'http://localhost:3000/api/auth42/callback';
  const configured = Boolean(clientId && clientSecret);
  return {
    apiBase,
    clientId,
    clientSecret,
    redirectUri,
    configured,
    credentialSource: configured ? ('env' as const) : ('none' as const),
  };
}

export function getAuthStatus(): Auth42Status {
  const { configured, credentialSource, clientId } = get42Config();
  const tokens = appStore.get('authTokens');
  return {
    configured,
    authenticated: Boolean(tokens.accessToken),
    login: tokens.login,
    campusId: tokens.campusId,
    avatarUrl: tokens.avatarUrl,
    credentialSource,
    clientIdMasked: configured ? maskClientId(clientId) : null,
  };
}

export function save42Credentials(req: Save42CredentialsRequest): Auth42Status {
  const clientId = req.clientId.trim();
  const clientSecret = req.clientSecret.trim();
  const redirectUri = req.redirectUri?.trim() || '';

  if (clientId.length < 6 || clientId.length > 256 || /\s/.test(clientId)) {
    throw new Error('42 Client ID must be 6–256 non-whitespace characters.');
  }
  if (clientSecret.length < 6 || clientSecret.length > 256 || /\s/.test(clientSecret)) {
    throw new Error('42 Client Secret must be 6–256 non-whitespace characters.');
  }
  if (redirectUri) {
    let parsed: URL;
    try {
      parsed = new URL(redirectUri);
    } catch {
      throw new Error('Redirect URI must be a valid URL.');
    }
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
      throw new Error('Redirect URI must use http or https.');
    }
  }

  const encrypted = encryptSecret(clientSecret);
  appStore.set('hostCredentials', {
    clientId,
    clientSecretEncrypted: encrypted.payload,
    encryptionMode: encrypted.mode,
    redirectUri: redirectUri || null,
    updatedAt: Date.now(),
  });
  clientCredsToken = null;
  leaderboardCache.clear();
  return getAuthStatus();
}

export function clear42Credentials(): Auth42Status {
  appStore.set('hostCredentials', {
    clientId: null,
    clientSecretEncrypted: null,
    encryptionMode: null,
    redirectUri: null,
    updatedAt: null,
  });
  clientCredsToken = null;
  leaderboardCache.clear();
  return getAuthStatus();
}

export function logout42(): Auth42Status {
  appStore.set('authTokens', {
    accessToken: null,
    refreshToken: null,
    expiresAt: null,
    login: null,
    campusId: null,
    avatarUrl: null,
  });
  appStore.set('cursusSnapshot', null);
  return getAuthStatus();
}

async function getClientCredentialsToken(): Promise<string> {
  if (clientCredsToken && clientCredsToken.expiresAt > Date.now() + 30_000) {
    return clientCredsToken.value;
  }

  const { apiBase, clientId, clientSecret, configured } = get42Config();
  if (!configured) {
    throw new Error('FORTYTWO_CLIENT_ID and FORTYTWO_CLIENT_SECRET are not configured.');
  }

  const body = new URLSearchParams({
    grant_type: 'client_credentials',
    client_id: clientId,
    client_secret: clientSecret,
  });

  const res = await fetch(`${apiBase}/oauth/token`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: body.toString(),
    signal: AbortSignal.timeout(15_000),
  });

  if (!res.ok) {
    throw new Error(`42 OAuth client credentials failed (${res.status}).`);
  }

  const data = (await res.json()) as { access_token?: string; expires_in?: number };
  if (!data.access_token) {
    throw new Error('42 OAuth response missing access_token.');
  }

  clientCredsToken = {
    value: data.access_token,
    expiresAt: Date.now() + (data.expires_in ?? 7200) * 1000,
  };
  return clientCredsToken.value;
}

export async function getAvatarImage(rawUrl: string): Promise<string | null> {
  let url: URL;
  try {
    url = new URL(rawUrl);
  } catch {
    return null;
  }
  if (url.protocol !== 'https:' || url.hostname !== 'cdn.intra.42.fr' || url.port || url.username || url.password) return null;
  const accessToken = appStore.get('authTokens').accessToken ?? await getClientCredentialsToken();
  const response = await fetch(url, {
    headers: { Authorization: `Bearer ${accessToken}` },
    redirect: 'error',
    signal: AbortSignal.timeout(15_000),
  });
  const contentType = response.headers.get('content-type')?.split(';')[0].trim().toLowerCase();
  if (!response.ok || !['image/jpeg', 'image/png', 'image/webp', 'image/gif'].includes(contentType || '')) return null;
  if (Number(response.headers.get('content-length')) > MAX_AVATAR_BYTES) return null;
  const reader = response.body?.getReader();
  if (!reader) return null;
  const chunks: Uint8Array[] = [];
  let size = 0;
  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    size += value.byteLength;
    if (size > MAX_AVATAR_BYTES) {
      await reader.cancel();
      return null;
    }
    chunks.push(value);
  }
  return `data:${contentType};base64,${Buffer.concat(chunks).toString('base64')}`;
}

interface Raw42Profile {
  id: number;
  login: string;
  usual_full_name?: string;
  correction_point?: number;
  wallet?: number;
  pool_year?: string | null;
  pool_month?: string | null;
  image?: {
    link?: string | null;
    versions?: { small?: string | null; medium?: string | null };
  };
  campus_users?: { campus_id: number; is_primary?: boolean }[];
  cursus_users?: {
    cursus_id: number;
    level: number;
    grade?: string | null;
    begin_at?: string | null;
    cursus: { name: string; slug: string };
  }[];
  projects_users?: {
    final_mark: number | null;
    status?: string;
    'validated?': boolean | null;
    marked_at: string | null;
    updated_at?: string | null;
    cursus_ids: number[];
    project: { id: number };
  }[];
}

// Ported from 42calculator/src/lib/forty-two/forty-two-user.ts
async function fetchUserEventsCount(
  apiBase: string,
  userId: number,
  accessToken: string,
): Promise<number> {
  let count = 0;
  for (let page = 1; page <= 20; page++) {
    const query = new URLSearchParams({
      'page[size]': '100',
      'page[number]': String(page),
    });
    const res = await fetch(`${apiBase}/v2/users/${userId}/events?${query.toString()}`, {
      headers: { Authorization: `Bearer ${accessToken}` },
      signal: AbortSignal.timeout(15_000),
    });
    if (!res.ok) break;
    const events = (await res.json()) as { kind?: string }[];
    count += events.filter((e) => e.kind !== 'extern' && e.kind !== 'association').length;
    if (events.length < 100) break;
  }
  return count;
}

function parseUserCursus(profile: Raw42Profile, events: number): FortyTwoCursusSnapshot | null {
  const mainCursus = profile.cursus_users?.find((c) => c.cursus_id === MAIN_CURSUS_ID);
  if (!mainCursus) return null;

  const projects: Record<number, FortyTwoUserProjectRecord> = {};
  for (const item of profile.projects_users ?? []) {
    if (!item.cursus_ids?.includes(MAIN_CURSUS_ID)) continue;
    const id = item.project?.id;
    if (!id) continue;

    const previous = projects[id];
    const parsedMarkedAt = item.marked_at ? Date.parse(item.marked_at) : undefined;
    const markedAt =
      parsedMarkedAt !== undefined && Number.isFinite(parsedMarkedAt)
        ? parsedMarkedAt
        : undefined;
    const isValidated = item['validated?'] === true;

    if (previous?.is_validated && !isValidated) continue;
    if (
      previous?.is_validated === isValidated &&
      (previous?.markedAt ?? 0) > (markedAt ?? 0)
    ) {
      continue;
    }

    projects[id] = {
      id,
      mark: item.final_mark,
      is_validated: isValidated,
      status: item.status,
      markedAt,
    };
  }

  const primaryCampus =
    profile.campus_users?.find((c) => c.is_primary)?.campus_id ??
    profile.campus_users?.[0]?.campus_id ??
    null;

  return {
    id: mainCursus.cursus_id,
    name: mainCursus.cursus.name,
    slug: mainCursus.cursus.slug,
    level: mainCursus.level,
    events,
    projects,
    login: profile.login,
    fullName: profile.usual_full_name || profile.login,
    grade: mainCursus.grade ?? null,
    correctionPoints: profile.correction_point,
    wallet: profile.wallet,
    avatarUrl:
      profile.image?.versions?.medium ??
      profile.image?.versions?.small ??
      profile.image?.link ??
      null,
    poolYear: profile.pool_year ?? null,
    poolMonth: profile.pool_month ?? null,
    campusId: primaryCampus,
    beginAt: mainCursus.begin_at ?? null,
  };
}

export async function loginWith42(parent: BrowserWindow | null): Promise<Auth42Status> {
  const { apiBase, clientId, clientSecret, redirectUri, configured } = get42Config();
  if (!configured) {
    throw new Error('Set FORTYTWO_CLIENT_ID and FORTYTWO_CLIENT_SECRET in .env to sign in.');
  }

  const authUrl = new URL(`${apiBase}/oauth/authorize`);
  authUrl.searchParams.set('client_id', clientId);
  authUrl.searchParams.set('redirect_uri', redirectUri);
  authUrl.searchParams.set('response_type', 'code');
  authUrl.searchParams.set('scope', 'public');

  const code = await new Promise<string>((resolve, reject) => {
    const authWin = new BrowserWindow({
      width: 560,
      height: 700,
      parent: parent ?? undefined,
      modal: Boolean(parent),
      title: 'Sign in with 42 Intra',
      webPreferences: {
        devTools: !app.isPackaged,
        contextIsolation: true,
        nodeIntegration: false,
        sandbox: true,
      },
    });

    let settled = false;
    const handleNav = (url: string) => {
      if (!url.startsWith(redirectUri)) return;
      settled = true;
      const parsed = new URL(url);
      const err = parsed.searchParams.get('error');
      const authCode = parsed.searchParams.get('code');
      authWin.close();
      if (err || !authCode) {
        reject(new Error(err || 'Authorization cancelled.'));
      } else {
        resolve(authCode);
      }
    };

    authWin.webContents.on('will-redirect', (event, url) => {
      if (url.startsWith(redirectUri)) {
        event.preventDefault();
        handleNav(url);
      }
    });

    authWin.webContents.on('will-navigate', (event, url) => {
      if (url.startsWith(redirectUri)) {
        event.preventDefault();
        handleNav(url);
      }
    });

    authWin.on('closed', () => {
      if (!settled) {
        reject(new Error('42 login window closed before completing authorization.'));
      }
    });

    void authWin.loadURL(authUrl.toString());
  });

  const tokenRes = await fetch(`${apiBase}/oauth/token`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      grant_type: 'authorization_code',
      client_id: clientId,
      client_secret: clientSecret,
      code,
      redirect_uri: redirectUri,
    }).toString(),
    signal: AbortSignal.timeout(15_000),
  });

  if (!tokenRes.ok) {
    throw new Error(`42 token exchange failed (${tokenRes.status}).`);
  }

  const tokenData = (await tokenRes.json()) as {
    access_token?: string;
    refresh_token?: string;
    expires_in?: number;
  };
  if (!tokenData.access_token) {
    throw new Error('42 token exchange returned no access_token.');
  }

  const meRes = await fetch(`${apiBase}/v2/me`, {
    headers: { Authorization: `Bearer ${tokenData.access_token}` },
    signal: AbortSignal.timeout(15_000),
  });
  if (!meRes.ok) {
    throw new Error(`Failed to fetch 42 profile (${meRes.status}).`);
  }

  const profile = (await meRes.json()) as Raw42Profile;
  const primaryCampus =
    profile.campus_users?.find((c) => c.is_primary)?.campus_id ??
    profile.campus_users?.[0]?.campus_id ??
    null;

  appStore.set('authTokens', {
    accessToken: tokenData.access_token,
    refreshToken: tokenData.refresh_token ?? null,
    expiresAt: Date.now() + (tokenData.expires_in ?? 7200) * 1000,
    login: profile.login,
    campusId: primaryCampus,
    avatarUrl:
      profile.image?.versions?.medium ??
      profile.image?.versions?.small ??
      profile.image?.link ??
      null,
  });

  const events = await fetchUserEventsCount(apiBase, profile.id, tokenData.access_token);
  const cursusSnapshot = parseUserCursus(profile, events);
  appStore.set('cursusSnapshot', cursusSnapshot);

  return getAuthStatus();
}

export async function getUserCursus(forceRefresh = false): Promise<FortyTwoCursusSnapshot | null> {
  const cached = appStore.get('cursusSnapshot');
  if (!forceRefresh && cached) {
    return cached;
  }

  const tokens = appStore.get('authTokens');
  if (!tokens.accessToken) {
    return cached;
  }

  const { apiBase } = get42Config();
  const meRes = await fetch(`${apiBase}/v2/me`, {
    headers: { Authorization: `Bearer ${tokens.accessToken}` },
    signal: AbortSignal.timeout(15_000),
  });
  if (!meRes.ok) {
    return cached;
  }

  const profile = (await meRes.json()) as Raw42Profile;
  const events = await fetchUserEventsCount(apiBase, profile.id, tokens.accessToken);
  const snapshot = parseUserCursus(profile, events);
  appStore.set('cursusSnapshot', snapshot);
  return snapshot;
}

export async function lookupUserCursus(login: string): Promise<FortyTwoCursusSnapshot | null> {
  const cleanLogin = login.trim().toLowerCase();
  if (!/^[a-z0-9_-]{1,32}$/.test(cleanLogin)) {
    throw new Error('Invalid 42 login format.');
  }

  const { apiBase } = get42Config();
  const token = await getClientCredentialsToken();
  const res = await fetch(`${apiBase}/v2/users/${encodeURIComponent(cleanLogin)}`, {
    headers: { Authorization: `Bearer ${token}` },
    signal: AbortSignal.timeout(15_000),
  });

  if (res.status === 404) {
    throw new Error(`42 user "${cleanLogin}" was not found.`);
  }
  if (!res.ok) {
    throw new Error(`42 API returned HTTP ${res.status}.`);
  }

  const profile = (await res.json()) as Raw42Profile;
  const events = await fetchUserEventsCount(apiBase, profile.id, token);
  const snapshot = parseUserCursus(profile, events);
  if (!snapshot) {
    throw new Error(`User "${cleanLogin}" has no 42cursus record.`);
  }
  return snapshot;
}

interface RawCursusUser {
  level: number;
  user: {
    login: string;
    usual_full_name: string;
    kind: string;
    staff?: boolean;
    correction_point: number;
    wallet: number;
    location: string | null;
    pool_month: string | null;
    pool_year: string | null;
    image?: {
      link?: string | null;
      versions?: { medium?: string | null; small?: string | null };
    };
  };
}

// Ported from The-Official-New-Leets/src/app/api/progress/route.ts
export async function fetchLeaderboard(query: LeaderboardQuery): Promise<LeaderboardResponse> {
  const { apiBase, configured } = get42Config();
  if (!configured) {
    return {
      entries: [],
      cached: false,
      fetchedAt: Date.now(),
      source: 'unconfigured',
      error: 'FORTYTWO_CLIENT_ID and FORTYTWO_CLIENT_SECRET are not configured in .env.',
    };
  }

  const cacheKey = `${query.cursusId}_${query.campusId}_${query.year}_${query.month}_${query.page}`;
  const cached = leaderboardCache.get(cacheKey);
  if (cached && Date.now() - cached.fetchedAt < LEADERBOARD_TTL_MS) {
    return {
      entries: cached.entries,
      cached: true,
      fetchedAt: cached.fetchedAt,
      source: 'live',
    };
  }

  try {
    const token = await getClientCredentialsToken();
    const padMonth = (m: number) => String(m).padStart(2, '0');
    const nextMonth = query.month === 12 ? 1 : query.month + 1;
    const nextMonthYear = query.month === 12 ? query.year + 1 : query.year;

    const monthRange = `${query.year}-${padMonth(query.month)}-01,${nextMonthYear}-${padMonth(nextMonth)}-01`;
    const yearRange = `${query.year}-${padMonth(query.month)}-01,${query.year + 1}-01-01`;

    const params = new URLSearchParams({
      cursus_id: String(query.cursusId),
      'page[size]': '100',
      'page[number]': String(Math.max(1, query.page)),
      sort: '-level',
    });

    if (query.campusId !== 0) {
      params.set('range[begin_at]', query.cursusId === 9 ? monthRange : yearRange);
      params.set('filter[campus_id]', String(query.campusId));
    }

    const res = await fetch(`${apiBase}/v2/cursus_users?${params.toString()}`, {
      headers: { Authorization: `Bearer ${token}` },
      signal: AbortSignal.timeout(20_000),
    });

    if (!res.ok) {
      return {
        entries: [],
        cached: false,
        fetchedAt: Date.now(),
        source: 'error',
        error:
          res.status === 429
            ? '42 API rate limit reached. Wait a moment and retry.'
            : `42 API returned HTTP ${res.status}.`,
      };
    }

    const raw = (await res.json()) as RawCursusUser[];
    const pageOffset = (Math.max(1, query.page) - 1) * 100;

    const entries: LeaderboardEntry[] = raw
      .filter((item) => !item.user.staff && item.user.kind === 'student')
      .map((item, idx) => ({
        rank: pageOffset + idx + 1,
        login: item.user.login,
        fullName: item.user.usual_full_name || item.user.login,
        level: item.level,
        correctionPoints: item.user.correction_point ?? 0,
        wallet: item.user.wallet ?? 0,
        location: item.user.location ?? null,
        poolYear: item.user.pool_year ?? null,
        poolMonth: item.user.pool_month ?? null,
        avatarUrl:
          item.user.image?.versions?.medium ??
          item.user.image?.versions?.small ??
          item.user.image?.link ??
          null,
      }));

    const fetchedAt = Date.now();
    leaderboardCache.set(cacheKey, { entries, fetchedAt });

    return {
      entries,
      cached: false,
      fetchedAt,
      source: 'live',
    };
  } catch (err) {
    return {
      entries: [],
      cached: false,
      fetchedAt: Date.now(),
      source: 'error',
      error: err instanceof Error ? err.message : 'Unable to reach 42 API.',
    };
  }
}
