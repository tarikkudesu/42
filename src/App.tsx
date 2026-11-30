import { useCallback, useEffect, useState } from 'react';
import { LeaderboardPage } from './features/leaderboard/ui/LeaderboardPage';
import { OverviewPage } from './features/overview/ui/OverviewPage';
import { SalahPage } from './features/salah/ui/SalahPage';
import { SessionCleanerPage } from './features/session-cleaner/ui/SessionCleanerPage';
import { SettingsPage } from './features/settings/ui/SettingsPage';
import { XpRncpPage } from './features/xp-rncp/ui/XpRncpPage';
import type { AppSettings, Auth42Status, FeatureRoute, FortyTwoCursusSnapshot, SalahSettings } from './shared/ipc/channels';
import { getAppBridge } from './shared/services/bridge';
import { SquareNode } from './shared/ui';

const NAV_ITEMS: { id: FeatureRoute; label: string }[] = [
	{ id: 'overview', label: 'OVERVIEW' },
	{ id: 'xp-rncp', label: 'XP & RNCP' },
	{ id: 'leaderboard', label: 'LEADERBOARD' },
	{ id: 'session-cleaner', label: 'SESSION CLEANER' },
	{ id: 'salah', label: 'SALAH REMINDERS' },
	{ id: 'settings', label: 'SETTINGS' },
];

export default function App() {
	const [route, setRoute] = useState<FeatureRoute>('overview');
	const [settings, setSettings] = useState<AppSettings>({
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
	});
	const [authStatus, setAuthStatus] = useState<Auth42Status>({
		configured: false,
		authenticated: false,
		login: null,
		campusId: null,
		avatarUrl: null,
		credentialSource: 'none',
		clientIdMasked: null,
	});
	const [remoteCursus, setRemoteCursus] = useState<FortyTwoCursusSnapshot | null>(null);
	const [lookedUpLogin, setLookedUpLogin] = useState<string | null>(null);
	const [userRank, setUserRank] = useState<number | null>(null);
	const [rankLoading, setRankLoading] = useState(false);
	const [sidebarAvatarFailed, setSidebarAvatarFailed] = useState(false);

	const syncRemoteCursus = useCallback(async (forceRefresh = true) => {
		const cursus = await getAppBridge().getUserCursus(forceRefresh);
		setRemoteCursus(cursus);
		setLookedUpLogin(null);
	}, []);

	useEffect(() => {
		const bridge = getAppBridge();
		void Promise.all([bridge.getSettings(), bridge.getAuthStatus(), bridge.getUserCursus(false)]).then(
			async ([loadedSettings, loadedAuth, loadedCursus]) => {
				setSettings(loadedSettings);
				setAuthStatus(loadedAuth);
				if (loadedCursus) {
					setRemoteCursus(loadedCursus);
				} else if (loadedAuth.authenticated) {
					const refreshed = await bridge.getUserCursus(true);
					setRemoteCursus(refreshed);
				}
			},
		);
	}, []);

	useEffect(() => {
		document.documentElement.classList.toggle('dark', settings.theme === 'dark');
	}, [settings.theme]);

	const handleUpdateSettings = async (patch: Partial<AppSettings>) => {
		const next = await getAppBridge().updateSettings(patch);
		setSettings(next);
	};

	const handleUpdateSalahSettings = async (salah: SalahSettings) => {
		await handleUpdateSettings({ salah });
	};

	const activeLogin = lookedUpLogin || remoteCursus?.login || authStatus.login || null;
	const activeAvatarUrl = remoteCursus?.avatarUrl ?? authStatus.avatarUrl ?? null;

	useEffect(() => {
		setSidebarAvatarFailed(false);
	}, [activeAvatarUrl]);

	// Resolve cohort rank automatically using the student's actual campus & cursus begin year
	useEffect(() => {
		if (!activeLogin || !authStatus.configured) {
			setUserRank(null);
			setRankLoading(false);
			return;
		}

		let cancelled = false;
		setRankLoading(true);

		const resolveRank = async () => {
			const bridge = getAppBridge();
			const targetLogin = activeLogin.toLowerCase();
			const campusId = remoteCursus?.campusId ?? authStatus.campusId ?? settings.defaultCampusId;
			const beginYear = remoteCursus?.beginAt
				? new Date(remoteCursus.beginAt).getFullYear()
				: remoteCursus?.poolYear
					? Number(remoteCursus.poolYear)
					: new Date().getFullYear();

			const candidateYears = [beginYear];
			if (remoteCursus?.poolYear) {
				const poolYr = Number(remoteCursus.poolYear);
				if (Number.isFinite(poolYr) && !candidateYears.includes(poolYr)) {
					candidateYears.push(poolYr);
				}
			}

			try {
				for (const yr of candidateYears) {
					for (let page = 1; page <= 5; page++) {
						const res = await bridge.fetchLeaderboard({
							campusId,
							cursusId: remoteCursus?.id ?? settings.defaultCursusId,
							year: yr,
							month: 1,
							page,
						});
						if (cancelled) return;
						if (res.source !== 'live') break;
						const match = res.entries.find((e) => e.login.toLowerCase() === targetLogin);
						if (match) {
							setUserRank(match.rank);
							setRankLoading(false);
							return;
						}
						if (res.entries.length < 100) break;
					}
				}
				if (!cancelled) {
					setUserRank(null);
				}
			} finally {
				if (!cancelled) {
					setRankLoading(false);
				}
			}
		};

		void resolveRank();
		return () => {
			cancelled = true;
		};
	}, [
		activeLogin,
		authStatus.campusId,
		authStatus.configured,
		remoteCursus?.beginAt,
		remoteCursus?.campusId,
		remoteCursus?.id,
		remoteCursus?.poolYear,
		settings.defaultCampusId,
		settings.defaultCursusId,
	]);

	const handleAuthChange = async (next: Auth42Status) => {
		setAuthStatus(next);
		if (next.authenticated) {
			await syncRemoteCursus(true);
		} else {
			setRemoteCursus(null);
			setLookedUpLogin(null);
			setUserRank(null);
		}
	};

	return (
		<div className="flex h-screen w-full overflow-hidden bg-[var(--bg-canvas)] text-[var(--text-primary)]">
			{/* Left Text-Only Sidebar Navigation */}
			<aside className="flex w-56 shrink-0 flex-col border-r border-[var(--border-hairline)] bg-[var(--bg-canvas)]">
				<div className="flex h-14 items-center border-b border-[var(--border-hairline)] px-6">
					<span className="font-serif text-base font-semibold tracking-tight text-[var(--text-primary)]">42 Workspace</span>
				</div>

				<nav aria-label="Primary navigation" className="flex-1 space-y-1 px-4 py-6">
					{NAV_ITEMS.map((item) => {
						const active = route === item.id;
						return (
							<button
								key={item.id}
								type="button"
								onClick={() => setRoute(item.id)}
								className={`group flex w-full items-center gap-3 px-2 py-2 text-left font-mono text-[11px] uppercase tracking-[0.1em] transition-colors whitespace-nowrap focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--accent)] ${
									active
										? 'font-semibold text-[var(--accent)]'
										: 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
								}`}
							>
								<span className="flex w-2 items-center justify-center">
									{active ? (
										<SquareNode size={6} />
									) : (
										<span
											aria-hidden="true"
											className="inline-block h-[4px] w-[4px] bg-transparent transition-colors group-hover:bg-[var(--border-dashed)]"
										/>
									)}
								</span>
								<span className="truncate">{item.label}</span>
							</button>
						);
					})}
				</nav>

				<div className="flex items-center justify-between gap-2 border-t border-[var(--border-hairline)] px-6 py-3.5">
					<div className="flex min-w-0 items-center gap-2">
						{activeAvatarUrl && !sidebarAvatarFailed && (
							<img
								src={activeAvatarUrl}
								alt={activeLogin || '42 user'}
								referrerPolicy="no-referrer"
								onError={() => setSidebarAvatarFailed(true)}
								className="h-5 w-5 shrink-0 border border-[var(--border-hairline)] object-cover"
							/>
						)}
						<span className="truncate font-mono text-[10px] uppercase tracking-[0.08em] text-[var(--text-muted)]">
							{activeLogin || 'LOCAL'}
						</span>
					</div>
					<button
						type="button"
						onClick={() =>
							void handleUpdateSettings({
								theme: settings.theme === 'light' ? 'dark' : 'light',
							})
						}
						aria-label={settings.theme === 'light' ? 'Enable dark theme' : 'Enable light theme'}
						className="border border-[var(--border-hairline)] bg-[var(--bg-chip)] px-2 py-0.5 font-mono text-[10px] font-medium uppercase tracking-[0.08em] text-[var(--text-primary)] transition-colors hover:bg-[var(--text-primary)] hover:text-[var(--bg-canvas)] whitespace-nowrap"
					>
						{settings.theme === 'light' ? 'DARK' : 'LIGHT'}
					</button>
				</div>
			</aside>

			{/* Main Content Canvas */}
			<main className="min-w-0 flex-1 overflow-y-auto bg-[var(--bg-canvas)] px-6 py-8 lg:px-12 lg:py-10">
				<div className="mx-auto max-w-5xl">
					{route === 'overview' && (
						<OverviewPage
							settings={settings}
							authStatus={authStatus}
							remoteCursus={remoteCursus}
							lookedUpLogin={lookedUpLogin}
							userRank={userRank}
							rankLoading={rankLoading}
							onNavigate={setRoute}
						/>
					)}
					{route === 'xp-rncp' && (
						<XpRncpPage
							authStatus={authStatus}
							remoteCursus={remoteCursus}
							lookedUpLogin={lookedUpLogin}
							onAuthChange={handleAuthChange}
							onSyncRemoteCursus={() => syncRemoteCursus(true)}
							onApplyLookedUpCursus={(login, cursus) => {
								setLookedUpLogin(login);
								setRemoteCursus(cursus);
							}}
						/>
					)}
					{route === 'leaderboard' && (
						<LeaderboardPage settings={settings} authStatus={authStatus} onUserRankDetected={setUserRank} />
					)}
					{route === 'session-cleaner' && <SessionCleanerPage />}
					{route === 'salah' && <SalahPage settings={settings} onUpdateSalahSettings={handleUpdateSalahSettings} />}
					{route === 'settings' && (
						<SettingsPage
							settings={settings}
							authStatus={authStatus}
							onUpdateSettings={handleUpdateSettings}
							onAuthChange={handleAuthChange}
						/>
					)}
				</div>
			</main>
		</div>
	);
}
