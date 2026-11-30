import 'dotenv/config';
import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import express, { type Request, type Response } from 'express';
import type {
	Auth42Status,
	FortyTwoCursusSnapshot,
	FortyTwoUserProjectRecord,
	LeaderboardEntry,
	LeaderboardQuery,
	LeaderboardResponse,
	PrayerName,
	PrayerTimeEntry,
	SalahCalculationMethod,
	SalahScheduleResult,
	Save42CredentialsRequest,
} from './src/shared/ipc/channels';

const PORT = Number(process.env.PORT) || 3000;
const DEFAULT_API_BASE = 'https://api.intra.42.fr';
const MAIN_CURSUS_ID = 21;
const LEADERBOARD_TTL_MS = 20 * 60 * 1000;
const PRAYER_ORDER: PrayerName[] = ['Fajr', 'Dhuhr', 'Asr', 'Maghrib', 'Isha'];
const SESSION_COOKIE_NAME = 'ft_ws_sid';
const MAX_AVATAR_BYTES = 2 * 1024 * 1024;
const OAUTH_STATE_COOKIE = 'ft_ws_oauth_state';
const HOST_CONFIG_DIR = path.join(os.homedir(), '.config', '42-workspace');
const HOST_KEY_PATH = path.join(HOST_CONFIG_DIR, '.host.key');
const HOST_CREDS_PATH = path.join(HOST_CONFIG_DIR, 'host-credentials.json');

interface WebSession {
	accessToken: string;
	refreshToken: string | null;
	expiresAt: number;
	login: string;
	campusId: number | null;
	avatarUrl: string | null;
	cursusSnapshot: FortyTwoCursusSnapshot | null;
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

let clientCredsToken: { value: string; expiresAt: number } | null = null;
const webSessions = new Map<string, WebSession>();
const leaderboardCache = new Map<string, { entries: LeaderboardEntry[]; fetchedAt: number }>();
const salahCache = new Map<string, SalahScheduleResult>();

interface StoredHostCredentials {
	clientId: string;
	clientSecretEncrypted: string;
	redirectUri: string | null;
	updatedAt: number;
}

function maskClientId(id: string): string {
	const clean = id.trim();
	if (!clean) return '';
	if (clean.length <= 10) return `${clean.slice(0, 3)}•••`;
	return `${clean.slice(0, 8)}•••${clean.slice(-4)}`;
}

function getOrCreateHostAesKey(): Buffer {
	fs.mkdirSync(HOST_CONFIG_DIR, { recursive: true, mode: 0o700 });
	if (fs.existsSync(HOST_KEY_PATH)) {
		const raw = fs.readFileSync(HOST_KEY_PATH);
		if (raw.length === 32) return raw;
	}
	const key = crypto.randomBytes(32);
	fs.writeFileSync(HOST_KEY_PATH, key, { mode: 0o600 });
	return key;
}

function encryptHostSecret(secret: string): string {
	const key = getOrCreateHostAesKey();
	const iv = crypto.randomBytes(12);
	const cipher = crypto.createCipheriv('aes-256-gcm', key, iv);
	const encrypted = Buffer.concat([cipher.update(secret, 'utf8'), cipher.final()]);
	const tag = cipher.getAuthTag();
	return `${iv.toString('base64')}:${tag.toString('base64')}:${encrypted.toString('base64')}`;
}

function decryptHostSecret(payload: string): string {
	try {
		const [ivB64, tagB64, dataB64] = payload.split(':');
		if (!ivB64 || !tagB64 || !dataB64) return '';
		const key = getOrCreateHostAesKey();
		const decipher = crypto.createDecipheriv('aes-256-gcm', key, Buffer.from(ivB64, 'base64'));
		decipher.setAuthTag(Buffer.from(tagB64, 'base64'));
		return Buffer.concat([decipher.update(Buffer.from(dataB64, 'base64')), decipher.final()]).toString('utf8');
	} catch {
		return '';
	}
}

function readStoredHostCredentials(): {
	clientId: string;
	clientSecret: string;
	redirectUri: string | null;
} | null {
	try {
		if (!fs.existsSync(HOST_CREDS_PATH)) return null;
		const raw = JSON.parse(fs.readFileSync(HOST_CREDS_PATH, 'utf8')) as Partial<StoredHostCredentials>;
		if (!raw.clientId || !raw.clientSecretEncrypted) return null;
		const secret = decryptHostSecret(raw.clientSecretEncrypted);
		if (!secret) return null;
		return {
			clientId: raw.clientId.trim(),
			clientSecret: secret,
			redirectUri: raw.redirectUri?.trim() || null,
		};
	} catch {
		return null;
	}
}

function verifyMutationHeader(req: Request): boolean {
	if (req.get('x-requested-with') === '42-workspace') {
		return true;
	}
	const origin = req.get('origin');
	const host = req.headers['x-forwarded-host']?.toString().split(',')[0] || req.get('host');
	if (origin && host) {
		try {
			return new URL(origin).host === host;
		} catch {
			return false;
		}
	}
	return false;
}

function getCookieBaseOptions(req: Request) {
	const isHttps = req.secure || req.headers['x-forwarded-proto']?.toString().split(',')[0] === 'https';
	return {
		httpOnly: true,
		secure: isHttps,
		sameSite: isHttps ? ('none' as const) : ('lax' as const),
		partitioned: isHttps ? true : undefined,
	};
}

function getCookieOptions(req: Request, maxAgeMs: number) {
	return {
		...getCookieBaseOptions(req),
		maxAge: maxAgeMs,
	};
}

function get42Config(req?: Request) {
	const apiBase = (process.env.FORTYTWO_API_BASE || DEFAULT_API_BASE).replace(/\/+$/, '');
	const hostCreds = readStoredHostCredentials();
	const envClientId = process.env.FORTYTWO_CLIENT_ID?.trim() || '';
	const envClientSecret = process.env.FORTYTWO_CLIENT_SECRET?.trim() || '';

	const clientId = hostCreds ? hostCreds.clientId : envClientId;
	const clientSecret = hostCreds ? hostCreds.clientSecret : envClientSecret;
	const credentialSource: 'host' | 'env' | 'none' = hostCreds ? 'host' : envClientId && envClientSecret ? 'env' : 'none';

	const configuredRedirect = hostCreds?.redirectUri || process.env.FORTYTWO_REDIRECT_URI?.trim();
	const appUrl = process.env.APP_URL?.trim()?.replace(/\/+$/, '');

	let redirectUri = configuredRedirect || 'http://localhost:3000/api/auth42/callback';
	if (!configuredRedirect) {
		if (appUrl) {
			redirectUri = `${appUrl}/api/auth42/callback`;
		} else if (req) {
			const proto = req.headers['x-forwarded-proto']?.toString().split(',')[0] || req.protocol || 'http';
			const host = req.headers['x-forwarded-host']?.toString().split(',')[0] || req.get('host');
			if (host) {
				redirectUri = `${proto}://${host}/api/auth42/callback`;
			}
		}
	}

	return {
		apiBase,
		clientId,
		clientSecret,
		redirectUri,
		configured: Boolean(clientId && clientSecret),
		credentialSource,
	};
}

function buildAuthStatus(req: Request): Auth42Status {
	const { configured, credentialSource, clientId } = get42Config(req);
	const active = getSession(req);
	if (active) {
		return {
			configured,
			authenticated: true,
			login: active.session.login,
			campusId: active.session.campusId,
			avatarUrl: active.session.avatarUrl,
			credentialSource,
			clientIdMasked: configured ? maskClientId(clientId) : null,
		};
	}
	return {
		configured,
		authenticated: false,
		login: null,
		campusId: null,
		avatarUrl: null,
		credentialSource,
		clientIdMasked: configured ? maskClientId(clientId) : null,
	};
}

function parseCookies(req: Request): Record<string, string> {
	const header = req.headers.cookie;
	if (!header) return {};
	const out: Record<string, string> = {};
	for (const part of header.split(';')) {
		const idx = part.indexOf('=');
		if (idx <= 0) continue;
		const key = part.slice(0, idx).trim();
		const val = part.slice(idx + 1).trim();
		out[key] = decodeURIComponent(val);
	}
	return out;
}

function getSession(req: Request): { sid: string; session: WebSession } | null {
	const cookies = parseCookies(req);
	const sid = cookies[SESSION_COOKIE_NAME];
	if (!sid) return null;
	const session = webSessions.get(sid);
	if (!session) return null;
	if (session.expiresAt <= Date.now()) {
		webSessions.delete(sid);
		return null;
	}
	return { sid, session };
}

async function fetchAvatarDataUrl(rawUrl: string, accessToken: string): Promise<string | null> {
	let url: URL;
	try {
		url = new URL(rawUrl);
	} catch {
		return null;
	}
	if (url.protocol !== 'https:' || url.hostname !== 'cdn.intra.42.fr' || url.port || url.username || url.password) return null;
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

async function fetchUserEventsCount(apiBase: string, userId: number, accessToken: string): Promise<number> {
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
		const markedAt = parsedMarkedAt !== undefined && Number.isFinite(parsedMarkedAt) ? parsedMarkedAt : undefined;
		const isValidated = item['validated?'] === true;

		if (previous?.is_validated && !isValidated) continue;
		if (previous?.is_validated === isValidated && (previous?.markedAt ?? 0) > (markedAt ?? 0)) {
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

	const primaryCampus = profile.campus_users?.find((c) => c.is_primary)?.campus_id ?? profile.campus_users?.[0]?.campus_id ?? null;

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
		avatarUrl: profile.image?.versions?.medium ?? profile.image?.versions?.small ?? profile.image?.link ?? null,
		poolYear: profile.pool_year ?? null,
		poolMonth: profile.pool_month ?? null,
		campusId: primaryCampus,
		beginAt: mainCursus.begin_at ?? null,
	};
}

function buildTodayIsoAndAladhanDate(timeZone?: string): { isoDate: string; aladhanDate: string } {
	try {
		if (timeZone) {
			const parts = new Intl.DateTimeFormat('en-CA', {
				timeZone,
				year: 'numeric',
				month: '2-digit',
				day: '2-digit',
			}).formatToParts(new Date());
			const y = parts.find((p) => p.type === 'year')?.value;
			const m = parts.find((p) => p.type === 'month')?.value;
			const d = parts.find((p) => p.type === 'day')?.value;
			if (y && m && d) {
				return { isoDate: `${y}-${m}-${d}`, aladhanDate: `${d}-${m}-${y}` };
			}
		}
	} catch {
		// Fallback to host clock
	}
	const now = new Date();
	const y = String(now.getFullYear());
	const m = String(now.getMonth() + 1).padStart(2, '0');
	const d = String(now.getDate()).padStart(2, '0');
	return { isoDate: `${y}-${m}-${d}`, aladhanDate: `${d}-${m}-${y}` };
}

function parsePrayerTimestamp(timeStr: string, isoDate: string, timeZone?: string): number {
	const clean = timeStr.replace(/\s*\(.*\)$/, '').trim();
	const [hStr, mStr] = clean.split(':');
	const targetH = Number(hStr) || 0;
	const targetM = Number(mStr) || 0;

	if (timeZone) {
		try {
			const [y, m, d] = isoDate.split('-').map(Number);
			const utcGuess = Date.UTC(y, (m || 1) - 1, d || 1, targetH, targetM, 0, 0);
			const zonedParts = new Intl.DateTimeFormat('en-US', {
				timeZone,
				year: 'numeric',
				month: '2-digit',
				day: '2-digit',
				hour: '2-digit',
				minute: '2-digit',
				hour12: false,
			}).formatToParts(new Date(utcGuess));

			const zy = Number(zonedParts.find((p) => p.type === 'year')?.value ?? y);
			const zm = Number(zonedParts.find((p) => p.type === 'month')?.value ?? m);
			const zd = Number(zonedParts.find((p) => p.type === 'day')?.value ?? d);
			const zh = Number(zonedParts.find((p) => p.type === 'hour')?.value ?? targetH) % 24;
			const zmin = Number(zonedParts.find((p) => p.type === 'minute')?.value ?? targetM);

			const zonedAsUtc = Date.UTC(zy, zm - 1, zd, zh, zmin, 0, 0);
			const offsetMs = zonedAsUtc - utcGuess;
			return utcGuess - offsetMs;
		} catch {
			// Fallback to local clock below
		}
	}

	const dt = new Date();
	dt.setHours(targetH, targetM, 0, 0);
	return dt.getTime();
}

async function startServer() {
	const app = express();
	app.set('trust proxy', true);
	app.use(express.json());

	app.get('/api/auth42/status', (req: Request, res: Response) => {
		res.json(buildAuthStatus(req));
	});

	app.get('/api/auth42/avatar', async (req: Request, res: Response) => {
		res.set('Cache-Control', 'private, no-store');
		const url = req.query.url;
		if (typeof url !== 'string') {
			res.status(400).json({ error: 'Invalid image URL.' });
			return;
		}
		try {
			const accessToken = getSession(req)?.session.accessToken ?? (await getClientCredentialsToken());
			const dataUrl = await fetchAvatarDataUrl(url, accessToken);
			if (!dataUrl) {
				res.status(404).json({ error: 'Image unavailable.' });
				return;
			}
			res.json({ dataUrl });
		} catch {
			res.status(502).json({ error: 'Image unavailable.' });
		}
	});

	app.post('/api/auth42/credentials', (req: Request, res: Response) => {
		if (!verifyMutationHeader(req)) {
			res.status(403).json({ error: 'Invalid request origin.' });
			return;
		}

		const body = req.body as Partial<Save42CredentialsRequest>;
		if (!body || typeof body.clientId !== 'string' || typeof body.clientSecret !== 'string') {
			res.status(400).json({ error: 'Client ID and Client Secret are required.' });
			return;
		}

		const clientId = body.clientId.trim();
		const clientSecret = body.clientSecret.trim();
		const redirectUri = typeof body.redirectUri === 'string' ? body.redirectUri.trim() : '';

		if (clientId.length < 6 || clientId.length > 256 || /\s/.test(clientId)) {
			res.status(400).json({ error: '42 Client ID must be 6–256 non-whitespace characters.' });
			return;
		}
		if (clientSecret.length < 6 || clientSecret.length > 256 || /\s/.test(clientSecret)) {
			res.status(400).json({ error: '42 Client Secret must be 6–256 non-whitespace characters.' });
			return;
		}
		if (redirectUri) {
			try {
				const parsed = new URL(redirectUri);
				if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
					res.status(400).json({ error: 'Redirect URI must use http or https.' });
					return;
				}
			} catch {
				res.status(400).json({ error: 'Redirect URI must be a valid URL.' });
				return;
			}
		}

		const record: StoredHostCredentials = {
			clientId,
			clientSecretEncrypted: encryptHostSecret(clientSecret),
			redirectUri: redirectUri || null,
			updatedAt: Date.now(),
		};
		fs.mkdirSync(HOST_CONFIG_DIR, { recursive: true, mode: 0o700 });
		fs.writeFileSync(HOST_CREDS_PATH, JSON.stringify(record, null, 2), { mode: 0o600 });

		clientCredsToken = null;
		leaderboardCache.clear();
		res.json(buildAuthStatus(req));
	});

	app.delete('/api/auth42/credentials', (req: Request, res: Response) => {
		if (!verifyMutationHeader(req)) {
			res.status(403).json({ error: 'Invalid request origin.' });
			return;
		}
		if (fs.existsSync(HOST_CREDS_PATH)) {
			fs.unlinkSync(HOST_CREDS_PATH);
		}
		clientCredsToken = null;
		leaderboardCache.clear();
		res.json(buildAuthStatus(req));
	});

	app.get('/api/auth42/login', (req: Request, res: Response) => {
		const { apiBase, clientId, redirectUri, configured } = get42Config(req);
		if (!configured) {
			res.status(400).json({ error: 'FORTYTWO_CLIENT_ID and FORTYTWO_CLIENT_SECRET are not configured.' });
			return;
		}

		const state = crypto.randomBytes(16).toString('hex');
		res.cookie(OAUTH_STATE_COOKIE, state, getCookieOptions(req, 10 * 60 * 1000));

		const authUrl = new URL(`${apiBase}/oauth/authorize`);
		authUrl.searchParams.set('client_id', clientId);
		authUrl.searchParams.set('redirect_uri', redirectUri);
		authUrl.searchParams.set('response_type', 'code');
		authUrl.searchParams.set('scope', 'public');
		authUrl.searchParams.set('state', state);
		res.redirect(authUrl.toString());
	});

	app.get('/api/auth42/callback', async (req: Request, res: Response) => {
		const { apiBase, clientId, clientSecret, redirectUri, configured } = get42Config(req);
		if (!configured) {
			res.status(400).send('42 OAuth is not configured on the server.');
			return;
		}

		const cookies = parseCookies(req);
		const stateParam = typeof req.query.state === 'string' ? req.query.state : '';
		const code = typeof req.query.code === 'string' ? req.query.code : '';
		if (!stateParam || stateParam !== cookies[OAUTH_STATE_COOKIE] || !code) {
			res.status(400).send('Invalid OAuth state or missing authorization code.');
			return;
		}
		res.clearCookie(OAUTH_STATE_COOKIE, getCookieBaseOptions(req));

		try {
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
				res.status(502).send(`42 token exchange failed (${tokenRes.status}).`);
				return;
			}
			const tokenData = (await tokenRes.json()) as {
				access_token?: string;
				refresh_token?: string;
				expires_in?: number;
			};
			if (!tokenData.access_token) {
				res.status(502).send('42 token exchange returned no access_token.');
				return;
			}

			const meRes = await fetch(`${apiBase}/v2/me`, {
				headers: { Authorization: `Bearer ${tokenData.access_token}` },
				signal: AbortSignal.timeout(15_000),
			});
			if (!meRes.ok) {
				res.status(502).send(`Failed to fetch 42 profile (${meRes.status}).`);
				return;
			}

			const profile = (await meRes.json()) as Raw42Profile;
			const primaryCampus =
				profile.campus_users?.find((c) => c.is_primary)?.campus_id ?? profile.campus_users?.[0]?.campus_id ?? null;
			const events = await fetchUserEventsCount(apiBase, profile.id, tokenData.access_token);
			const cursusSnapshot = parseUserCursus(profile, events);

			const sid = crypto.randomBytes(24).toString('hex');
			webSessions.set(sid, {
				accessToken: tokenData.access_token,
				refreshToken: tokenData.refresh_token ?? null,
				expiresAt: Date.now() + (tokenData.expires_in ?? 7200) * 1000,
				login: profile.login,
				campusId: primaryCampus,
				avatarUrl: profile.image?.versions?.medium ?? profile.image?.versions?.small ?? profile.image?.link ?? null,
				cursusSnapshot,
			});

			res.cookie(SESSION_COOKIE_NAME, sid, getCookieOptions(req, 7 * 24 * 60 * 60 * 1000));
			res.redirect('/');
		} catch {
			res.status(500).send('Unable to complete 42 OAuth sign-in.');
		}
	});

	app.post('/api/auth42/logout', (req: Request, res: Response) => {
		if (!verifyMutationHeader(req)) {
			res.status(403).json({ error: 'Invalid request origin.' });
			return;
		}
		const active = getSession(req);
		if (active) {
			webSessions.delete(active.sid);
		}
		res.clearCookie(SESSION_COOKIE_NAME, getCookieBaseOptions(req));
		res.json(buildAuthStatus(req));
	});

	app.get('/api/xp/cursus', async (req: Request, res: Response) => {
		const active = getSession(req);
		if (!active) {
			res.json(null);
			return;
		}

		const forceRefresh = req.query.refresh === '1' || req.query.refresh === 'true';
		if (!forceRefresh && active.session.cursusSnapshot) {
			res.json(active.session.cursusSnapshot);
			return;
		}

		try {
			const { apiBase } = get42Config(req);
			const meRes = await fetch(`${apiBase}/v2/me`, {
				headers: { Authorization: `Bearer ${active.session.accessToken}` },
				signal: AbortSignal.timeout(15_000),
			});
			if (!meRes.ok) {
				res.json(active.session.cursusSnapshot);
				return;
			}
			const profile = (await meRes.json()) as Raw42Profile;
			const events = await fetchUserEventsCount(apiBase, profile.id, active.session.accessToken);
			const snapshot = parseUserCursus(profile, events);
			active.session.cursusSnapshot = snapshot;
			res.json(snapshot);
		} catch {
			res.json(active.session.cursusSnapshot);
		}
	});

	app.get('/api/xp/lookup/:login', async (req: Request, res: Response) => {
		const rawLogin = typeof req.params.login === 'string' ? req.params.login : '';
		const cleanLogin = rawLogin.trim().toLowerCase();
		if (!/^[a-z0-9_-]{1,32}$/.test(cleanLogin)) {
			res.status(400).json({ error: 'Invalid 42 login format.' });
			return;
		}

		const { apiBase, configured } = get42Config(req);
		if (!configured) {
			res.status(400).json({
				error: 'FORTYTWO_CLIENT_ID and FORTYTWO_CLIENT_SECRET are not configured on the server (.env / Secrets).',
			});
			return;
		}

		try {
			const token = await getClientCredentialsToken();
			const userRes = await fetch(`${apiBase}/v2/users/${encodeURIComponent(cleanLogin)}`, {
				headers: { Authorization: `Bearer ${token}` },
				signal: AbortSignal.timeout(15_000),
			});

			if (userRes.status === 404) {
				res.status(404).json({ error: `42 user "${cleanLogin}" was not found.` });
				return;
			}
			if (!userRes.ok) {
				res.status(userRes.status).json({ error: `42 API returned HTTP ${userRes.status}.` });
				return;
			}

			const profile = (await userRes.json()) as Raw42Profile;
			const events = await fetchUserEventsCount(apiBase, profile.id, token);
			const snapshot = parseUserCursus(profile, events);
			if (!snapshot) {
				res.status(404).json({ error: `User "${cleanLogin}" has no 42cursus record.` });
				return;
			}
			res.json(snapshot);
		} catch (err) {
			res.status(500).json({
				error: err instanceof Error ? err.message : 'Unable to query 42 API.',
			});
		}
	});

	app.post('/api/leaderboard', async (req: Request, res: Response) => {
		const body = req.body as Partial<LeaderboardQuery>;
		if (
			!body ||
			!Number.isFinite(body.campusId) ||
			!Number.isFinite(body.cursusId) ||
			!Number.isFinite(body.year) ||
			!Number.isFinite(body.month) ||
			!Number.isFinite(body.page)
		) {
			res.status(400).json({
				entries: [],
				cached: false,
				fetchedAt: Date.now(),
				source: 'error',
				error: 'Invalid leaderboard query parameters.',
			} satisfies LeaderboardResponse);
			return;
		}

		const query: LeaderboardQuery = {
			campusId: Math.trunc(body.campusId!),
			cursusId: Math.trunc(body.cursusId!),
			year: Math.trunc(body.year!),
			month: Math.trunc(body.month!),
			page: Math.max(1, Math.trunc(body.page!)),
		};

		const { apiBase, configured } = get42Config(req);
		if (!configured) {
			res.json({
				entries: [],
				cached: false,
				fetchedAt: Date.now(),
				source: 'unconfigured',
				error: 'FORTYTWO_CLIENT_ID and FORTYTWO_CLIENT_SECRET are not configured on the server.',
			} satisfies LeaderboardResponse);
			return;
		}

		const cacheKey = `${query.cursusId}_${query.campusId}_${query.year}_${query.month}_${query.page}`;
		const cached = leaderboardCache.get(cacheKey);
		if (cached && Date.now() - cached.fetchedAt < LEADERBOARD_TTL_MS) {
			res.json({
				entries: cached.entries,
				cached: true,
				fetchedAt: cached.fetchedAt,
				source: 'live',
			} satisfies LeaderboardResponse);
			return;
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
				'page[number]': String(query.page),
				sort: '-level',
			});

			if (query.campusId !== 0) {
				params.set('range[begin_at]', query.cursusId === 9 ? monthRange : yearRange);
				params.set('filter[campus_id]', String(query.campusId));
			}

			const apiRes = await fetch(`${apiBase}/v2/cursus_users?${params.toString()}`, {
				headers: { Authorization: `Bearer ${token}` },
				signal: AbortSignal.timeout(20_000),
			});

			if (!apiRes.ok) {
				res.json({
					entries: [],
					cached: false,
					fetchedAt: Date.now(),
					source: 'error',
					error:
						apiRes.status === 429
							? '42 API rate limit reached. Wait a moment and retry.'
							: `42 API returned HTTP ${apiRes.status}.`,
				} satisfies LeaderboardResponse);
				return;
			}

			const raw = (await apiRes.json()) as RawCursusUser[];
			const pageOffset = (query.page - 1) * 100;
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
					avatarUrl: item.user.image?.versions?.medium ?? item.user.image?.versions?.small ?? item.user.image?.link ?? null,
				}));

			const fetchedAt = Date.now();
			leaderboardCache.set(cacheKey, { entries, fetchedAt });

			res.json({
				entries,
				cached: false,
				fetchedAt,
				source: 'live',
			} satisfies LeaderboardResponse);
		} catch (err) {
			res.json({
				entries: [],
				cached: false,
				fetchedAt: Date.now(),
				source: 'error',
				error: err instanceof Error ? err.message : 'Unable to reach 42 API.',
			} satisfies LeaderboardResponse);
		}
	});

	app.get('/api/salah/times', async (req: Request, res: Response) => {
		const city = typeof req.query.city === 'string' ? req.query.city.trim() : '';
		const country = typeof req.query.country === 'string' ? req.query.country.trim() : '';
		const methodNum = Number(req.query.method);

		if (!city || !country || !Number.isFinite(methodNum)) {
			res.status(400).json({ error: 'Valid city, country, and method are required.' });
			return;
		}

		const method = methodNum as SalahCalculationMethod;
		const { isoDate, aladhanDate } = buildTodayIsoAndAladhanDate();
		const cacheKey = `${isoDate}|${city.toLowerCase()}|${country.toLowerCase()}|${method}`;
		const cached = salahCache.get(cacheKey);
		if (cached && cached.prayers.length === 5) {
			res.json({ ...cached, source: 'offline-cache' } satisfies SalahScheduleResult);
			return;
		}

		try {
			const params = new URLSearchParams({
				city,
				country,
				method: String(method),
			});
			const aladhanRes = await fetch(`https://api.aladhan.com/v1/timingsByCity/${aladhanDate}?${params.toString()}`, {
				signal: AbortSignal.timeout(12_000),
			});

			if (!aladhanRes.ok) {
				throw new Error(`Aladhan API returned HTTP ${aladhanRes.status}`);
			}

			const json = (await aladhanRes.json()) as {
				data?: {
					timings?: Record<string, string>;
					meta?: { timezone?: string };
				};
			};
			const timings = json.data?.timings;
			if (!timings) {
				throw new Error('Aladhan response missing timings.');
			}

			const cityTz = json.data?.meta?.timezone;
			const { isoDate: cityIsoDate } = buildTodayIsoAndAladhanDate(cityTz);

			const prayers: PrayerTimeEntry[] = PRAYER_ORDER.map((name) => {
				const clean = (timings[name] || '00:00').replace(/\s*\(.*\)$/, '').trim();
				return {
					name,
					time24: clean,
					timestamp: parsePrayerTimestamp(clean, cityIsoDate, cityTz),
				};
			});

			const result: SalahScheduleResult = {
				dateLabel: isoDate,
				city,
				country,
				method,
				prayers,
				source: 'aladhan',
			};
			salahCache.set(cacheKey, result);
			res.json(result);
		} catch (err) {
			if (cached && cached.prayers.length === 5) {
				res.json({
					...cached,
					source: 'offline-cache',
					error: err instanceof Error ? err.message : 'Using cached timetable.',
				} satisfies SalahScheduleResult);
				return;
			}
			res.json({
				dateLabel: isoDate,
				city,
				country,
				method,
				prayers: [],
				source: 'fallback',
				error: err instanceof Error ? err.message : 'Unable to fetch prayer times.',
			} satisfies SalahScheduleResult);
		}
	});

	if (process.env.NODE_ENV !== 'production') {
		const { createServer: createViteServer } = await import('vite');
		const vite = await createViteServer({
			server: { middlewareMode: true },
			appType: 'spa',
		});
		app.use(vite.middlewares);
	} else {
		const distDir = path.resolve(process.cwd(), 'dist');
		app.use(express.static(distDir));
		app.get('*', (_req, res) => {
			const indexFile = path.join(distDir, 'index.html');
			if (fs.existsSync(indexFile)) {
				res.sendFile(indexFile);
			} else {
				res.status(404).send('Production build not found. Run npm run build first.');
			}
		});
	}

	app.listen(PORT, '0.0.0.0', () => {
		console.log(`42 Workspace server listening on http://localhost:${PORT}`);
	});
}

void startServer();
