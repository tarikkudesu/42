import { useEffect, useMemo, useState } from 'react';
import type {
	AppSettings,
	Auth42Status,
	CleanerScanResult,
	FeatureRoute,
	FortyTwoCursusSnapshot,
	SalahScheduleResult,
} from '../../../shared/ipc/channels';
import { getAppBridge, isElectronHost } from '../../../shared/services/bridge';
import {
	Callout,
	DashedPanel,
	DiamondBullet,
	FourPointStar,
	GoldDivider,
	HatchFill,
	HatchedRing,
	LeaderLine,
} from '../../../shared/ui';
import { formatBytes, formatCountdown } from '../../../shared/utils/format';
import { computeNextPrayer, loadSalahSchedule } from '../../salah/services/salahService';
import { getTitleProgress } from '../../xp-rncp/services/calculator';
import { LEVELS, PROJECTS, RNCP_TITLES } from '../../xp-rncp/services/catalog';
import { buildEffectiveCursus, loadXpWorkspaceState } from '../../xp-rncp/services/xpStorage';

interface OverviewPageProps {
	settings: AppSettings;
	authStatus: Auth42Status;
	remoteCursus: FortyTwoCursusSnapshot | null;
	lookedUpLogin: string | null;
	userRank: number | null;
	rankLoading?: boolean;
	onNavigate: (route: FeatureRoute) => void;
}

export function OverviewPage({
	settings,
	authStatus,
	remoteCursus,
	lookedUpLogin,
	userRank,
	rankLoading = false,
	onNavigate,
}: OverviewPageProps) {
	const [salahSchedule, setSalahSchedule] = useState<SalahScheduleResult | null>(null);
	const [cleanerScan, setCleanerScan] = useState<CleanerScanResult | null>(null);
	const [nowMs, setNowMs] = useState(Date.now());
	const xpState = useMemo(() => loadXpWorkspaceState(), []);

	useEffect(() => {
		const id = window.setInterval(() => setNowMs(Date.now()), 1000);
		return () => window.clearInterval(id);
	}, []);

	useEffect(() => {
		let active = true;
		void loadSalahSchedule(settings.salah).then((res) => {
			if (active) setSalahSchedule(res);
		});
		return () => {
			active = false;
		};
	}, [settings.salah]);

	useEffect(() => {
		if (!isElectronHost()) return;
		let active = true;
		void getAppBridge()
			.scanCleaner(false)
			.then((res) => {
				if (active) setCleanerScan(res);
			})
			.catch(() => {
				// Ignore scan error on overview summary
			});
		return () => {
			active = false;
		};
	}, []);

	const effectiveCursus = useMemo(() => buildEffectiveCursus(remoteCursus, xpState), [remoteCursus, xpState]);
	const activeTitle = RNCP_TITLES[xpState.selectedTitleIndex] ?? RNCP_TITLES[0];
	const rncpProgress = useMemo(
		() => getTitleProgress(activeTitle, effectiveCursus, LEVELS, PROJECTS, xpState.planned),
		[activeTitle, effectiveCursus, xpState.planned],
	);

	const nextPrayer = useMemo(() => computeNextPrayer(salahSchedule?.prayers ?? [], nowMs), [nowMs, salahSchedule?.prayers]);

	const metOptionsCount = rncpProgress.optionsProgress.filter((o) => o.isComplete).length;
	const totalOptionsCount = rncpProgress.optionsProgress.length;
	const validatedCount = useMemo(
		() => Object.values(effectiveCursus.projects).filter((p) => p.is_validated).length,
		[effectiveCursus.projects],
	);

	const levelFraction = effectiveCursus.level % 1;
	const nextLevelInt = Math.floor(effectiveCursus.level) + 1;
	const levelPercent = Math.round(levelFraction * 100);
	const projectedFraction =
		Math.floor(rncpProgress.projectedLevel) > Math.floor(effectiveCursus.level) ? 1 : rncpProgress.projectedLevel % 1;

	const xpHeadline = (
		<>
			Level {effectiveCursus.level.toFixed(2)}{' '}
			<span className="text-sm font-normal text-[var(--rarity-violet)]">→ {rncpProgress.projectedLevel.toFixed(2)}</span>
		</>
	);

	const prayerHeadline = nextPrayer.next ? (
		<span className="flex flex-wrap items-baseline gap-2.5">
			<span>{nextPrayer.next.name}</span>
			<span className="font-mono text-base font-semibold text-[var(--accent)] tabular-nums">
				{formatCountdown(nextPrayer.next.timestamp, nowMs)}
			</span>
		</span>
	) : (
		'Loading schedule'
	);

	const activeLogin = lookedUpLogin || remoteCursus?.login || authStatus.login || null;
	const activeCampusId = remoteCursus?.campusId ?? authStatus.campusId ?? settings.defaultCampusId;
	const cohortYear = remoteCursus?.beginAt
		? new Date(remoteCursus.beginAt).getFullYear()
		: remoteCursus?.poolYear
			? Number(remoteCursus.poolYear)
			: null;

	const isTopTenRank = userRank !== null && userRank <= 10;

	const rankHeadline =
		userRank !== null ? (
			isTopTenRank ? (
				<span className="inline-flex items-center gap-2">
					<span className="rarity-gold-badge inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 font-display text-sm font-bold">
						<FourPointStar size={10} tone="ink" />
						Rank #{userRank}
					</span>
				</span>
			) : (
				`Rank #${userRank}`
			)
		) : rankLoading ? (
			'Checking rank...'
		) : activeLogin ? (
			'Not in top 500'
		) : (
			'Sign in to track'
		);

	const cleanerHeadline = cleanerScan
		? `${formatBytes(cleanerScan.totalReclaimableBytes)} reclaimable`
		: isElectronHost()
			? 'Ready to inspect'
			: 'Desktop sweep';

	return (
		<div className="space-y-8 pb-8">
			{/* Asymmetric Secondary Ornate Panel: Today's Daily Prayer Timetable */}
			<div className="grid grid-cols-1 gap-8 lg:grid-cols-12">
				<div className="lg:col-span-4"></div>
				<DashedPanel
					label={`DAILY TIMETABLE · ${settings.salah.city.toUpperCase()}, ${settings.salah.country.toUpperCase()}`}
					className="lg:col-span-8"
				>
					{salahSchedule && salahSchedule.prayers.length > 0 ? (
						<div className="grid grid-cols-2 gap-2 sm:grid-cols-5">
							{salahSchedule.prayers.map((prayer) => {
								const isNext = nextPrayer.next?.name === prayer.name;
								return (
									<div
										key={prayer.name}
										className={`rounded-lg border px-3 py-2.5 ${
											isNext
												? 'bg-hatch-muted border-[var(--gold)]'
												: 'border-[var(--border-hairline)] bg-[var(--bg-elevated)]'
										}`}
									>
										<div className="flex items-center gap-1.5">
											{isNext && <DiamondBullet accent size={7} />}
											<span
												className={`font-sans text-[10px] font-semibold uppercase tracking-[0.1em] ${
													isNext ? 'text-[var(--accent)]' : 'text-[var(--text-muted)]'
												}`}
											>
												{prayer.name}
											</span>
										</div>
										<div className="mt-1 font-mono text-sm font-semibold text-[var(--text-primary)] tabular-nums">
											{prayer.time24}
										</div>
									</div>
								);
							})}
						</div>
					) : (
						<p className="text-sm text-[var(--text-secondary)]">
							{salahSchedule?.error || 'Fetching today’s prayer timings from Aladhan...'}
						</p>
					)}
				</DashedPanel>
			</div>

			{/* Desktop Radial Emblem Diagram Stage */}
			<section aria-label="Workspace celestial overview" className="py-1">
				<div className="relative mx-auto hidden h-[525px] w-[840px] min-[1140px]:block">
					{/* Static Centered Header Tagline Above the Dial */}
					<header className="mx-auto flex max-w-[440px] flex-col items-center pt-1 text-center">
						<p className="font-display text-[11px] font-semibold uppercase tracking-[0.22em] text-[var(--accent)]">
							ad astra abyssosque — welcome to your 42 companion
						</p>
						<div className="mt-1.5 w-48">
							<GoldDivider />
						</div>
					</header>

					{/* SVG Gold Leader Lines & Diamond Endpoint Nodes */}
					<svg width="840" height="525" viewBox="0 0 840 525" aria-hidden="true" className="pointer-events-none absolute inset-0">
						{/* Top-Left: XP & RNCP */}
						<LeaderLine x1={330.2} y1={174.2} elbowX={278} elbowY={128} x2={244} y2={128} delayMs={0} />
						{/* Top-Right: Next Prayer */}
						<LeaderLine x1={509.8} y1={174.2} elbowX={562} elbowY={128} x2={596} y2={128} accent delayMs={80} />
						{/* Bottom-Left: Leaderboard */}
						<LeaderLine x1={330.2} y1={353.8} elbowX={278} elbowY={392} x2={244} y2={392} delayMs={160} />
						{/* Bottom-Right: Session Cleaner */}
						<LeaderLine x1={509.8} y1={353.8} elbowX={562} elbowY={392} x2={596} y2={392} delayMs={240} />
					</svg>

					{/* Center Genshin-Style Radial Emblem */}
					<div className="absolute top-[124px] left-[280px]">
						<HatchedRing
							size={280}
							progress={levelFraction}
							projectedProgress={projectedFraction}
							centerLabel="CURSUS LEVEL"
							centerPrimary={effectiveCursus.level.toFixed(2)}
							centerSub=""
						/>
					</div>

					{/* Callout 1: Top-Left (XP & RNCP) */}
					<div className="absolute top-[74px] left-0 w-[240px]">
						<Callout
							align="right"
							element="xp"
							rarity={rncpProgress.isComplete ? 'gold' : Object.keys(xpState.planned).length > 0 ? 'violet' : 'default'}
							label="XP / RNCP"
							headline={xpHeadline}
							description={`${activeTitle.type.toUpperCase()} · ${activeTitle.title}`}
							meta={`${validatedCount} VALIDATED · ${effectiveCursus.events} EVENTS`}
							onNavigate={() => onNavigate('xp-rncp')}
						>
							<HatchFill
								value={metOptionsCount}
								max={Math.max(1, totalOptionsCount)}
								height={8}
								label="RNCP TRACKS"
								valueLabel={`${metOptionsCount}/${totalOptionsCount}`}
							/>
						</Callout>
					</div>

					{/* Callout 2: Top-Right (Next Prayer) */}
					<div className="absolute top-[74px] right-0 w-[240px]">
						<Callout
							align="left"
							active
							element="salah"
							label="NEXT SALAH"
							headline={prayerHeadline}
							description={
								nextPrayer.next
									? `${nextPrayer.next.time24} in ${settings.salah.city}, ${settings.salah.country}`
									: salahSchedule?.error || 'Synchronizing Aladhan timetable...'
							}
							meta={settings.salah.enabled ? `ALERT -${settings.salah.notifyBeforeMinutes}M` : 'ALERTS PAUSED'}
							onNavigate={() => onNavigate('salah')}
						/>
					</div>

					{/* Callout 3: Bottom-Left (Leaderboard) */}
					<div className="absolute top-[336px] left-0 w-[240px]">
						<Callout
							align="right"
							element="leaderboard"
							rarity={isTopTenRank ? 'gold' : 'default'}
							label="LEADERBOARD"
							headline={rankHeadline}
							description={
								activeLogin
									? `Campus cohort standing for ${activeLogin}.`
									: 'Open cohort rankings or sign in with 42 OAuth to highlight your row.'
							}
							meta={`CAMPUS #${activeCampusId}${cohortYear ? ` · COHORT ${cohortYear}` : ` · CURSUS ${settings.defaultCursusId}`}`}
							onNavigate={() => onNavigate('leaderboard')}
						/>
					</div>

					{/* Callout 4: Bottom-Right (Session Cleaner) */}
					<div className="absolute top-[336px] right-0 w-[240px]">
						<Callout
							align="left"
							element="cleaner"
							rarity="violet"
							label="SESSION CLEANER"
							headline={cleanerHeadline}
							description={
								isElectronHost()
									? 'Safe, Medium, and Wipe tiers require explicit inspection before removal.'
									: 'Cache sweeping operates strictly inside the Electron desktop host.'
							}
							meta={cleanerScan ? `${cleanerScan.categories.length} TARGET GROUPS` : 'EXPLICIT CONFIRMATION ONLY'}
							onNavigate={() => onNavigate('session-cleaner')}
						/>
					</div>
				</div>

				{/* Responsive Fallback Layout (< 1140px width) */}
				<div className="space-y-8 min-[1140px]:hidden">
					<header className="mx-auto flex max-w-md flex-col items-center text-center">
						<p className="font-display text-[11px] font-semibold uppercase tracking-[0.2em] text-[var(--accent)]">
							ad astra abyssosque — welcome to your 42 companion
						</p>
						<div className="mt-1.5 w-44">
							<GoldDivider />
						</div>
					</header>

					<div className="flex justify-center">
						<HatchedRing
							size={260}
							progress={levelFraction}
							projectedProgress={projectedFraction}
							centerLabel="CURSUS LEVEL"
							centerPrimary={effectiveCursus.level.toFixed(2)}
							centerSub={`${levelPercent}% TO LV ${nextLevelInt}`}
							anchors={[{ angleDeg: 45, accent: true }, { angleDeg: 135 }, { angleDeg: 225 }, { angleDeg: 315 }]}
						/>
					</div>

					<div className="grid grid-cols-1 gap-5 sm:grid-cols-2">
						<Callout
							element="xp"
							rarity={rncpProgress.isComplete ? 'gold' : Object.keys(xpState.planned).length > 0 ? 'violet' : 'default'}
							label="XP / RNCP"
							headline={xpHeadline}
							description={`${activeTitle.type.toUpperCase()} · ${activeTitle.title}`}
							meta={`${validatedCount} VALIDATED · ${effectiveCursus.events} EVENTS`}
							onNavigate={() => onNavigate('xp-rncp')}
						>
							<HatchFill
								value={metOptionsCount}
								max={Math.max(1, totalOptionsCount)}
								height={8}
								label="RNCP TRACKS"
								valueLabel={`${metOptionsCount}/${totalOptionsCount}`}
							/>
						</Callout>

						<Callout
							active
							element="salah"
							label="NEXT SALAH"
							headline={prayerHeadline}
							description={
								nextPrayer.next
									? `${nextPrayer.next.time24} · ${settings.salah.city}, ${settings.salah.country}`
									: salahSchedule?.error || 'Synchronizing timetable...'
							}
							meta={settings.salah.enabled ? `ALERT -${settings.salah.notifyBeforeMinutes}M` : 'ALERTS PAUSED'}
							onNavigate={() => onNavigate('salah')}
						/>

						<Callout
							element="leaderboard"
							rarity={isTopTenRank ? 'gold' : 'default'}
							label="LEADERBOARD"
							headline={rankHeadline}
							description={
								activeLogin
									? `Campus cohort standing for ${activeLogin}.`
									: 'Browse campus cohorts and filter active workstations.'
							}
							meta={`CAMPUS #${activeCampusId}${cohortYear ? ` · COHORT ${cohortYear}` : ` · CURSUS ${settings.defaultCursusId}`}`}
							onNavigate={() => onNavigate('leaderboard')}
						/>

						<Callout
							element="cleaner"
							rarity="violet"
							label="SESSION CLEANER"
							headline={cleanerHeadline}
							description={
								isElectronHost()
									? 'Inspectable reclaimable caches with mandatory review.'
									: 'Cache sweeping operates strictly inside the Electron desktop host.'
							}
							meta="EXPLICIT CONFIRMATION ONLY"
							onNavigate={() => onNavigate('session-cleaner')}
						/>
					</div>
				</div>
			</section>
		</div>
	);
}
