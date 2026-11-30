import { Fragment, useEffect, useMemo, useState } from 'react';
import {
	Check,
	ChevronsUpDown,
	CircleCheck,
	CircleDashed,
	CircleDot,
	CircleX,
	CornerDownRight,
	Plus,
	RefreshCw,
	RotateCcw,
	Search,
	Trash2,
	UserSearch,
} from 'lucide-react';
import type { Auth42Status, FortyTwoCursusSnapshot, FortyTwoUserProjectRecord } from '../../../shared/ipc/channels';
import { getAppBridge } from '../../../shared/services/bridge';
import { useAvatarImage } from '../../../shared/services/avatar';
import { Button, Card, CardHeader, DiamondBullet, PageHeader, StatusTag } from '../../../shared/ui';
import {
	buildCalculatorSimulation,
	calculateExperience,
	getBaseExperience,
	getExperience,
	getProjectProgress,
	getTitleProgress,
} from '../services/calculator';
import { LEVELS, PROJECT_LIST, PROJECTS, RNCP_TITLES } from '../services/catalog';
import { buildEffectiveCursus, loadXpWorkspaceState, saveXpWorkspaceState } from '../services/xpStorage';
import type { CalculatorRow, FortyTwoProject, LocalXpWorkspaceState } from '../types';

interface XpRncpPageProps {
	authStatus: Auth42Status;
	remoteCursus: FortyTwoCursusSnapshot | null;
	lookedUpLogin: string | null;
	onAuthChange: (next: Auth42Status) => Promise<void>;
	onSyncRemoteCursus: () => Promise<void>;
	onApplyLookedUpCursus: (login: string | null, cursus: FortyTwoCursusSnapshot | null) => void;
}

type ActiveTab = 'simulator' | 'rncp' | 'validated';

export function XpRncpPage({
	authStatus,
	remoteCursus,
	lookedUpLogin,
	onAuthChange,
	onSyncRemoteCursus,
	onApplyLookedUpCursus,
}: XpRncpPageProps) {
	const [state, setState] = useState<LocalXpWorkspaceState>(() => loadXpWorkspaceState());
	const [activeTab, setActiveTab] = useState<ActiveTab>('simulator');
	const [projectSearch, setProjectSearch] = useState('');
	const [validatedSearch, setValidatedSearch] = useState('');
	const [loginInput, setLoginInput] = useState('');
	const [syncing, setSyncing] = useState(false);
	const [syncError, setSyncError] = useState<string | null>(null);
	const [startLevelOverride, setStartLevelOverride] = useState<number | null>(null);
	const [expandedCalcIds, setExpandedCalcIds] = useState<Record<number, boolean>>({});
	const [expandedRncpIds, setExpandedRncpIds] = useState<Record<string, boolean>>({});
	const [showBaseXpCol, setShowBaseXpCol] = useState(true);
	const [avatarFailed, setAvatarFailed] = useState(false);
	const avatarImage = useAvatarImage(remoteCursus?.avatarUrl || authStatus.avatarUrl);

	useEffect(() => {
		setAvatarFailed(false);
	}, [remoteCursus?.avatarUrl, authStatus.avatarUrl]);

	useEffect(() => {
		saveXpWorkspaceState(state);
	}, [state]);

	// Reset custom start level override whenever 42 user changes / signs in so stats preconfigure immediately
	useEffect(() => {
		setStartLevelOverride(null);
	}, [remoteCursus?.login, remoteCursus?.level, authStatus.login]);

	const effectiveCursus = useMemo(() => buildEffectiveCursus(remoteCursus, state), [remoteCursus, state]);

	// Reconcile planned projects when the synced/effective user already validated them (42calculator PlannedProjectsSync)
	useEffect(() => {
		const validatedIds = new Set<number>([
			...Object.values(effectiveCursus.projects)
				.filter((p) => p.is_validated)
				.map((p) => p.id),
			...PROJECT_LIST.filter((p) => p.completionProjectId && effectiveCursus.projects[p.completionProjectId]?.is_validated).map(
				(p) => p.id,
			),
		]);

		setState((prev) => {
			let changed = false;
			const nextPlanned = { ...prev.planned };
			for (const idStr of Object.keys(nextPlanned)) {
				const id = Number(idStr);
				if (validatedIds.has(id)) {
					delete nextPlanned[id];
					changed = true;
				}
			}
			if (!changed) return prev;
			return {
				...prev,
				planned: nextPlanned,
				plannedOrder: prev.plannedOrder.filter((id) => Boolean(nextPlanned[id])),
			};
		});
	}, [effectiveCursus]);

	const activeCursus = useMemo<FortyTwoCursusSnapshot>(
		() => ({
			...effectiveCursus,
			level: startLevelOverride ?? effectiveCursus.level,
		}),
		[effectiveCursus, startLevelOverride],
	);

	const selectedTitle = RNCP_TITLES[state.selectedTitleIndex] ?? RNCP_TITLES[0];
	const titleProgress = useMemo(
		() => getTitleProgress(selectedTitle, activeCursus, LEVELS, PROJECTS, state.planned),
		[activeCursus, selectedTitle, state.planned],
	);

	const simulation = useMemo(
		() => buildCalculatorSimulation(activeCursus.level, activeCursus, state.planned, state.plannedOrder, PROJECTS, LEVELS),
		[activeCursus, state.planned, state.plannedOrder],
	);

	const currentBaseXp = useMemo(() => getExperience(activeCursus.level, LEVELS), [activeCursus.level]);

	const cursusProjectEntries = useMemo(() => {
		return Object.values(effectiveCursus.projects)
			.filter((p) => Boolean(PROJECTS[p.id]))
			.map((record) => {
				const project = PROJECTS[record.id];
				const base = getBaseExperience(project);
				const earned = record.is_validated ? calculateExperience(base, record.mark ?? 0, false) : 0;
				return { record, project, base, earned };
			})
			.sort((a, b) => {
				if (a.record.is_validated !== b.record.is_validated) {
					return a.record.is_validated ? -1 : 1;
				}
				return (b.record.markedAt ?? 0) - (a.record.markedAt ?? 0);
			});
	}, [effectiveCursus.projects]);

	const validatedEntries = useMemo(() => cursusProjectEntries.filter((e) => e.record.is_validated), [cursusProjectEntries]);

	const inProgressCount = useMemo(
		() => Object.values(effectiveCursus.projects).filter((p) => !p.is_validated && p.status && p.status !== 'finished').length,
		[effectiveCursus.projects],
	);

	const availableProjects = useMemo(() => {
		const q = projectSearch.trim().toLowerCase();
		if (!q) return [];
		return PROJECT_LIST.filter((p) => {
			if (p.parentId) return false;
			if (state.planned[p.id]) return false;
			if (!q) return true;
			return p.name.toLowerCase().includes(q);
		}).slice(0, 40);
	}, [projectSearch, state.planned]);

	const availableToValidate = useMemo(() => {
		const q = validatedSearch.trim().toLowerCase();
		return PROJECT_LIST.filter((p) => {
			if (effectiveCursus.projects[p.id]?.is_validated) return false;
			if (!q) return true;
			return p.name.toLowerCase().includes(q);
		}).slice(0, 25);
	}, [effectiveCursus.projects, validatedSearch]);

	const handleAddPlanned = (projectId: number) => {
		setState((prev) => {
			if (prev.planned[projectId]) return prev;
			return {
				...prev,
				planned: {
					...prev.planned,
					[projectId]: { mark: 100, bonus: false },
				},
				plannedOrder: [...prev.plannedOrder.filter((id) => id !== projectId), projectId],
			};
		});
	};

	const handleTogglePlannedFromRncp = (projectId: number) => {
		setState((prev) => {
			const next = { ...prev.planned };
			let nextOrder = [...prev.plannedOrder];
			if (next[projectId]) {
				delete next[projectId];
				nextOrder = nextOrder.filter((id) => id !== projectId);
			} else {
				next[projectId] = { mark: 100, bonus: false };
				if (!nextOrder.includes(projectId)) nextOrder.push(projectId);
			}
			return { ...prev, planned: next, plannedOrder: nextOrder };
		});
	};

	const handleUpdatePlanned = (projectId: number, patch: { mark?: number; bonus?: boolean }, parentId?: number) => {
		setState((prev) => {
			if (parentId !== undefined) {
				const parent = prev.planned[parentId] ?? { mark: 100, bonus: false };
				const existingChild = parent.children?.[projectId] ?? {
					mark: parent.mark,
					bonus: parent.bonus,
				};
				return {
					...prev,
					planned: {
						...prev.planned,
						[parentId]: {
							...parent,
							children: {
								...parent.children,
								[projectId]: {
									mark: patch.mark !== undefined ? Math.max(0, Math.min(125, patch.mark)) : existingChild.mark,
									bonus: patch.bonus !== undefined ? patch.bonus : existingChild.bonus,
								},
							},
						},
					},
				};
			}

			const current = prev.planned[projectId];
			if (!current) return prev;
			return {
				...prev,
				planned: {
					...prev.planned,
					[projectId]: {
						mark: patch.mark !== undefined ? Math.max(0, Math.min(125, patch.mark)) : current.mark,
						bonus: patch.bonus !== undefined ? patch.bonus : current.bonus,
						children: undefined,
					},
				},
			};
		});
	};

	const handleRemovePlanned = (projectId: number) => {
		setState((prev) => {
			const next = { ...prev.planned };
			delete next[projectId];
			return {
				...prev,
				planned: next,
				plannedOrder: prev.plannedOrder.filter((id) => id !== projectId),
			};
		});
	};

	const handleToggleValidated = (projectId: number, mark = 100) => {
		if (remoteCursus) return;
		setState((prev) => {
			const nextValidated = { ...prev.validatedProjects };
			if (nextValidated[projectId]?.is_validated) {
				delete nextValidated[projectId];
			} else {
				nextValidated[projectId] = {
					id: projectId,
					mark,
					is_validated: true,
					status: 'finished',
					markedAt: Date.now(),
				};
			}
			return { ...prev, validatedProjects: nextValidated };
		});
	};

	const handleUpdateValidatedMark = (projectId: number, mark: number) => {
		if (remoteCursus) return;
		setState((prev) => {
			const existing = prev.validatedProjects[projectId];
			if (!existing) return prev;
			return {
				...prev,
				validatedProjects: {
					...prev.validatedProjects,
					[projectId]: {
						...existing,
						mark: Math.max(0, Math.min(125, mark)),
					},
				},
			};
		});
	};

	const handleSyncClick = async () => {
		setSyncing(true);
		setSyncError(null);
		try {
			if (!authStatus.authenticated) {
				const nextAuth = await getAppBridge().loginWith42();
				await onAuthChange(nextAuth);
			} else {
				await onSyncRemoteCursus();
			}
		} catch (err) {
			setSyncError(err instanceof Error ? err.message : 'Unable to sync 42 profile.');
		} finally {
			setSyncing(false);
		}
	};

	const handleLookupSubmit = async (e: React.FormEvent) => {
		e.preventDefault();
		const target = loginInput.trim().toLowerCase();
		if (!target) return;
		setSyncing(true);
		setSyncError(null);
		try {
			const snapshot = await getAppBridge().lookupUserCursus(target);
			if (snapshot) {
				onApplyLookedUpCursus(target, snapshot);
			}
		} catch (err) {
			setSyncError(err instanceof Error ? err.message : '42 login lookup failed.');
		} finally {
			setSyncing(false);
		}
	};

	const handleResetSimulation = () => {
		setStartLevelOverride(null);
		setState((prev) => ({ ...prev, planned: {}, plannedOrder: [] }));
	};

	const rncpOptionTracks = useMemo(
		() => [
			...selectedTitle.options,
			{
				title: 'Suite',
				projects: selectedTitle.suite,
				experience: 0,
				numberOfProjects: selectedTitle.numberOfSuite,
			},
		],
		[selectedTitle],
	);

	const experienceProjects = useMemo(() => Object.values(selectedTitle.experience), [selectedTitle.experience]);

	const displayedLogin = lookedUpLogin || remoteCursus?.login || authStatus.login;

	return (
		<div className="space-y-6">
			<PageHeader
				title="XP & RNCP"
				description="Simulate 42cursus progression"
				actions={
					<div className="flex items-center gap-2">
						{lookedUpLogin && (
							<Button size="sm" variant="ghost" onClick={() => onApplyLookedUpCursus(null, null)}>
								Clear Lookup
							</Button>
						)}
						{authStatus.configured && (
							<Button size="sm" variant="secondary" onClick={() => void handleSyncClick()} disabled={syncing}>
								<RefreshCw className={`h-3.5 w-3.5 ${syncing ? 'animate-spin' : ''}`} />
								<span>{authStatus.authenticated ? 'Refresh 42 Data' : 'Sign in & Sync'}</span>
							</Button>
						)}
					</div>
				}
			/>

			{/* Current User Profile Banner (preconfigured on sign-in or login lookup) */}
			{remoteCursus && (
				<Card className="p-4">
					<div className="flex flex-wrap items-center justify-between gap-4">
						<div className="flex items-center gap-3">
							{avatarImage && !avatarFailed ? (
								<img
									src={avatarImage}
									alt={displayedLogin || '42 student'}
									referrerPolicy="no-referrer"
									onError={() => setAvatarFailed(true)}
									className="h-12 w-12 rounded-full border-2 border-[var(--gold)] object-cover"
								/>
							) : (
								<div className="flex h-12 w-12 items-center justify-center rounded-full border-2 border-[var(--gold)] bg-[var(--bg-subtle)] font-display text-xs font-semibold uppercase text-[var(--accent)]">
									{(displayedLogin || '42').slice(0, 2)}
								</div>
							)}
							<div>
								<div className="flex flex-wrap items-center gap-2">
									<span className="font-display text-sm font-semibold text-[var(--text-primary)]">
										{remoteCursus.fullName || displayedLogin}
									</span>
									<span className="font-mono text-xs text-[var(--text-muted)]">@{displayedLogin}</span>
									{remoteCursus.grade && <StatusTag tone="gold">{remoteCursus.grade}</StatusTag>}
								</div>
								<p className="mt-0.5 font-mono text-[11px] text-[var(--text-secondary)] tabular-nums">
									{remoteCursus.name}
									{remoteCursus.poolMonth && remoteCursus.poolYear
										? ` · Pool ${remoteCursus.poolMonth} ${remoteCursus.poolYear}`
										: ''}
									{` · ${validatedEntries.length} validated`}
									{inProgressCount > 0 ? ` · ${inProgressCount} in progress` : ''}
								</p>
							</div>
						</div>

						<div className="flex flex-wrap items-center gap-5 font-mono text-xs tabular-nums">
							{remoteCursus.correctionPoints !== undefined && (
								<div>
									<div className="text-[10px] uppercase tracking-wider text-[var(--text-muted)]">Eval Pts</div>
									<div className="font-semibold text-[var(--text-primary)]">{remoteCursus.correctionPoints}</div>
								</div>
							)}
							{remoteCursus.wallet !== undefined && (
								<div>
									<div className="text-[10px] uppercase tracking-wider text-[var(--text-muted)]">Wallet</div>
									<div className="font-semibold text-[var(--text-primary)]">{remoteCursus.wallet} ₳</div>
								</div>
							)}
							<div>
								<div className="text-[10px] uppercase tracking-wider text-[var(--text-muted)]">Base Level</div>
								<div className="font-semibold text-[var(--accent)]">{remoteCursus.level.toFixed(2)}</div>
							</div>
							<div>
								<div className="text-[10px] uppercase tracking-wider text-[var(--text-muted)]">Events</div>
								<div className="font-semibold text-[var(--text-primary)]">{remoteCursus.events}</div>
							</div>
						</div>
					</div>
				</Card>
			)}

			{/* Quick 42 Login Lookup Bar */}
			<Card className="p-3.5">
				<form onSubmit={(e) => void handleLookupSubmit(e)} className="flex flex-wrap items-center gap-2">
					<div className="relative min-w-[220px] flex-1">
						<UserSearch className="pointer-events-none absolute top-1/2 left-3 h-3.5 w-3.5 -translate-y-1/2 text-[var(--accent)]" />
						<input
							type="text"
							value={loginInput}
							onChange={(e) => setLoginInput(e.target.value)}
							placeholder="Inspect any 42 login stats, level, events & projects (e.g. mmaghri)..."
							className="h-9 w-full rounded-full border border-[var(--border-default)] bg-[var(--bg-elevated)] pr-3.5 pl-8 text-xs text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:border-[var(--gold)] focus:outline-none"
						/>
					</div>
					<Button type="submit" size="sm" variant="secondary" disabled={syncing || !loginInput.trim()}>
						Load 42 Stats
					</Button>
					{Object.keys(state.planned).length > 0 && (
						<Button type="button" size="sm" variant="ghost" onClick={handleResetSimulation}>
							<RotateCcw className="h-3.5 w-3.5" />
							<span>Reset ({Object.keys(state.planned).length})</span>
						</Button>
					)}
				</form>
				{syncError && <p className="mt-2 text-xs text-[var(--status-danger)]">{syncError}</p>}
			</Card>

			{/* Top KPI Row */}
			<div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
				<Card className="p-4">
					<div className="flex items-center justify-between gap-2">
						<span className="font-sans text-[11px] font-semibold uppercase tracking-[0.08em] text-[var(--text-secondary)]">
							Start Level
						</span>
						{startLevelOverride !== null && remoteCursus ? (
							<button
								type="button"
								onClick={() => setStartLevelOverride(null)}
								className="text-[11px] font-medium text-[var(--accent)] hover:underline"
							>
								Reset to {remoteCursus.level.toFixed(2)}
							</button>
						) : (
							<span className="text-[11px] text-[var(--text-muted)]">{remoteCursus ? '42 Intra' : 'Editable'}</span>
						)}
					</div>
					<input
						type="number"
						step="0.01"
						min="0"
						max="30"
						value={Number(activeCursus.level.toFixed(2))}
						onChange={(e) => {
							const val = Math.max(0, Math.min(30, Number(e.target.value) || 0));
							if (remoteCursus) {
								setStartLevelOverride(val);
							} else {
								setState((prev) => ({ ...prev, manualLevel: val }));
							}
						}}
						className="mt-1.5 w-28 rounded-full border border-[var(--border-default)] bg-[var(--bg-elevated)] px-3 py-1 font-display text-xl font-semibold text-[var(--text-primary)] tabular-nums focus:border-[var(--gold)] focus:outline-none"
					/>
					<p className="mt-1.5 text-xs text-[var(--text-muted)] tabular-nums">
						{Math.round(currentBaseXp).toLocaleString()} XP · {validatedEntries.length} validated
					</p>
				</Card>

				<Card className="p-4">
					<span className="font-sans text-[11px] font-semibold uppercase tracking-[0.08em] text-[var(--text-secondary)]">
						End Level
					</span>
					<p className="mt-2 font-display text-2xl font-semibold text-[var(--accent)] tabular-nums">
						{simulation.endLevel.toFixed(2)}
					</p>
					<p className="mt-1 text-xs text-[var(--text-muted)] tabular-nums">
						+{(simulation.endLevel - simulation.startLevel).toFixed(2)} levels
					</p>
				</Card>

				<Card className="p-4">
					<span className="font-sans text-[11px] font-semibold uppercase tracking-[0.08em] text-[var(--text-secondary)]">
						Simulated XP
					</span>
					<p className="mt-2 font-display text-2xl font-semibold text-[var(--rarity-violet)] tabular-nums">
						+{Math.round(simulation.gainedExperience).toLocaleString()}
					</p>
					<p className="mt-1 text-xs text-[var(--text-muted)] tabular-nums">
						{Math.round(simulation.endExperience).toLocaleString()} total XP · {simulation.rows.length} queued
					</p>
				</Card>

				<Card className="p-4">
					<div className="flex items-center justify-between">
						<span className="font-sans text-[11px] font-semibold uppercase tracking-[0.08em] text-[var(--text-secondary)]">
							42 Events
						</span>
						{!remoteCursus && <span className="text-[11px] text-[var(--text-muted)]">Editable</span>}
					</div>
					{remoteCursus ? (
						<p className="mt-2 font-display text-2xl font-semibold text-[var(--text-primary)] tabular-nums">
							{effectiveCursus.events}
						</p>
					) : (
						<input
							type="number"
							min="0"
							max="200"
							value={state.manualEvents}
							onChange={(e) =>
								setState((prev) => ({
									...prev,
									manualEvents: Math.max(0, Math.round(Number(e.target.value) || 0)),
								}))
							}
							className="mt-1.5 w-24 rounded-full border border-[var(--border-default)] bg-[var(--bg-elevated)] px-3 py-1 font-display text-xl font-semibold text-[var(--text-primary)] tabular-nums focus:border-[var(--gold)] focus:outline-none"
						/>
					)}
					<p className="mt-1.5 text-xs text-[var(--text-muted)] tabular-nums">Target: {selectedTitle.numberOfEvents} events</p>
				</Card>
			</div>

			{/* Mode Tabs */}
			<div className="flex flex-wrap items-center gap-2 border-b border-[var(--border-hairline)] pb-3">
				{(
					[
						{ id: 'simulator', label: 'XP Calculator' },
						{ id: 'rncp', label: 'RNCP Dashboard' },
						{ id: 'validated', label: `Projects History (${cursusProjectEntries.length})` },
					] as const
				).map((tab) => {
					const active = activeTab === tab.id;
					return (
						<button
							key={tab.id}
							type="button"
							onClick={() => setActiveTab(tab.id)}
							className={`inline-flex cursor-pointer items-center gap-2 rounded-full px-4 py-1.5 font-sans text-xs font-semibold tracking-wide ${
								active ? 'rarity-gold-badge' : 'cream-pill'
							}`}
						>
							{active && <DiamondBullet accent size={7} />}
							<span>{tab.label}</span>
						</button>
					);
				})}
			</div>

			{activeTab === 'simulator' && (
				<div className="">
					{/* Project Picker (root projects only, matching 42calculator AddProject) */}
					<Card className="">
						<CardHeader title="Add a Project" subtitle="42cursus catalog" />
						<div className="p-3">
							<div className="relative">
								<Search className="pointer-events-none absolute top-1/2 left-3 h-3.5 w-3.5 -translate-y-1/2 text-[var(--accent)]" />
								<input
									type="text"
									value={projectSearch}
									onChange={(e) => setProjectSearch(e.target.value)}
									placeholder="Search projects..."
									className="w-full rounded-full border border-[var(--border-default)] bg-[var(--bg-elevated)] py-2 pr-3.5 pl-8 text-xs text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:border-[var(--gold)] focus:outline-none"
								/>
							</div>
							<div className="mt-2 max-h-96 divide-y divide-[var(--border-default)] overflow-y-auto">
								{availableProjects.map((project) => {
									const isValidated =
										effectiveCursus.projects[project.completionProjectId ?? project.id]?.is_validated === true;
									return (
										<button
											key={project.id}
											type="button"
											onClick={() => handleAddPlanned(project.id)}
											className="flex w-full items-center justify-between gap-2 px-2 py-2 text-left text-xs hover:bg-[var(--bg-hover)]"
										>
											<span className="flex min-w-0 items-center gap-1.5">
												<span className="truncate font-medium text-[var(--text-primary)]">{project.name}</span>
												{project.children.length > 0 && (
													<span className="font-mono text-[10px] text-[var(--text-muted)]">
														({project.children.length})
													</span>
												)}
												{isValidated && (
													<span className="rounded-full bg-[var(--status-success-bg)] px-2 py-0.5 font-mono text-[10px] text-[var(--status-success)]">
														Done
													</span>
												)}
											</span>
											<span className="inline-flex shrink-0 items-center gap-1.5 font-mono text-[11px] text-[var(--text-muted)] tabular-nums">
												{getBaseExperience(project).toLocaleString()} XP
												<Plus className="h-3.5 w-3.5 text-[var(--accent)]" />
											</span>
										</button>
									);
								})}
							</div>
						</div>
					</Card>
					<div className="h-2"></div>
					{/* Planned Projects Table (matches 42calculator/src/app/calculator/table.tsx) */}
					<Card className="">
						<CardHeader
							title="XP Progression Simulator"
							subtitle="Projects accumulate sequentially from your start level. Already-validated projects contribute 0 XP."
							action={
								<Button size="sm" variant="ghost" onClick={() => setShowBaseXpCol((v) => !v)}>
									{showBaseXpCol ? 'Hide Base/Gained XP' : 'Show Base/Gained XP'}
								</Button>
							}
						/>
						{simulation.rows.length === 0 ? (
							<div className="p-8 text-center text-sm text-[var(--text-secondary)]">
								No projects queued. Add a project from the catalog or click any project in the RNCP Dashboard to simulate
								its XP &amp; level progression.
							</div>
						) : (
							<div className="overflow-x-auto">
								<table className="w-full border-collapse text-left text-sm">
									<thead className="border-b border-[var(--border-default)] bg-[var(--bg-surface)] text-xs font-medium text-[var(--text-secondary)]">
										<tr className="border-b border-[var(--border-default)]">
											<th colSpan={showBaseXpCol ? 6 : 4} className="px-4 py-2 font-medium">
												Start level
											</th>
											<th
												colSpan={2}
												className="px-3 py-2 text-right font-mono font-semibold text-[var(--text-primary)] tabular-nums"
											>
												{simulation.startLevel.toFixed(2)}
											</th>
										</tr>
										<tr>
											<th className="w-9 px-2 py-2.5" aria-label="Remove" />
											<th className="w-8 px-1 py-2.5" aria-label="Expand" />
											<th className="px-3 py-2.5">Name</th>
											<th className="px-3 py-2.5">Mark</th>
											<th className="px-3 py-2.5">Coalition</th>
											{showBaseXpCol && (
												<>
													<th className="px-3 py-2.5 text-right">Base XP</th>
													<th className="px-3 py-2.5 text-right">Gained XP</th>
												</>
											)}
											<th className="px-3 py-2.5 text-right">Level</th>
										</tr>
									</thead>
									<tbody className="divide-y divide-[var(--border-default)]">
										{simulation.rows.map((row) => {
											const isExpanded = Boolean(expandedCalcIds[row.project.id]);
											return (
												<Fragment key={row.project.id}>
													<CalculatorTableRow
														row={row}
														depth={0}
														showXpCols={showBaseXpCol}
														expanded={isExpanded}
														onToggleExpand={() =>
															setExpandedCalcIds((prev) => ({
																...prev,
																[row.project.id]: !prev[row.project.id],
															}))
														}
														onUpdate={handleUpdatePlanned}
														onRemove={handleRemovePlanned}
													/>
													{isExpanded &&
														row.children.map((child) => (
															<CalculatorTableRow
																key={child.project.id}
																row={child}
																depth={1}
																showXpCols={showBaseXpCol}
																expanded={false}
																onUpdate={handleUpdatePlanned}
															/>
														))}
												</Fragment>
											);
										})}
									</tbody>
									<tfoot className="border-t border-[var(--border-default)] bg-[var(--bg-surface)] text-xs font-semibold text-[var(--text-primary)]">
										<tr>
											<td colSpan={showBaseXpCol ? 6 : 4} className="px-4 py-2.5">
												End level
											</td>
											<td colSpan={2} className="px-3 py-2.5 text-right font-mono tabular-nums text-[var(--accent)]">
												{simulation.endLevel.toFixed(2)}
											</td>
										</tr>
									</tfoot>
								</table>
							</div>
						)}
					</Card>
				</div>
			)}

			{activeTab === 'rncp' && (
				<div className="space-y-6">
					{/* RNCP Title Selector */}
					<div className="flex flex-wrap items-center justify-between gap-4">
						<div className="flex flex-wrap gap-2">
							{RNCP_TITLES.map((t, idx) => {
								const active = idx === state.selectedTitleIndex;
								return (
									<button
										key={t.title}
										type="button"
										onClick={() => setState((prev) => ({ ...prev, selectedTitleIndex: idx }))}
										className={`cursor-pointer rounded-full px-3.5 py-1.5 font-sans text-xs font-semibold ${
											active ? 'rarity-gold-badge' : 'cream-pill'
										}`}
									>
										{t.type.toUpperCase()} · {t.title}
									</button>
								);
							})}
						</div>
						<StatusTag tone={titleProgress.isComplete ? (titleProgress.completedViaSimulation ? 'violet' : 'gold') : 'neutral'}>
							{titleProgress.isComplete
								? titleProgress.completedViaSimulation
									? 'Simulated'
									: 'Requirements Met'
								: 'In Progress'}
						</StatusTag>
					</div>

					<p className="text-xs text-[var(--text-secondary)]">
						Complete all general requirements, satisfy every option track below, and validate one Suite project. Click any
						unvalidated top-level project to toggle simulation in the XP Calculator.
					</p>

					{/* General Requirements Card (matches 42calculator TitleRequirements) */}
					<Card className="p-4">
						<div className="mb-4 flex items-center justify-between gap-2">
							<h3 className="text-sm font-semibold text-[var(--text-primary)]">Requirements</h3>
							<StatusTag tone={titleProgress.coreComplete ? 'success' : titleProgress.coreSimulated ? 'accent' : 'neutral'}>
								Common core:{' '}
								{titleProgress.coreComplete ? 'Validated' : titleProgress.coreSimulated ? 'Simulated' : 'Not validated'}
							</StatusTag>
						</div>

						<div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
							<RequirementMetric
								label="Level required"
								current={Number(activeCursus.level.toFixed(2))}
								simulated={Number(titleProgress.projectedLevel.toFixed(2))}
								required={selectedTitle.level}
								met={titleProgress.projectedLevel >= selectedTitle.level}
							/>
							<RequirementMetric
								label="Number of events"
								current={effectiveCursus.events}
								required={selectedTitle.numberOfEvents}
								met={effectiveCursus.events >= selectedTitle.numberOfEvents}
							/>
							<RequirementMetric
								label="Professional experiences"
								current={titleProgress.experiencesCount}
								required={titleProgress.requiredExperiences}
								met={titleProgress.experiencesCount >= titleProgress.requiredExperiences}
							/>
							<RequirementMetric
								label="Post-core group projects"
								current={titleProgress.groupProjects}
								simulated={titleProgress.groupProjects + titleProgress.simulatedGroupProjects}
								required={titleProgress.requiredGroupProjects}
								met={
									(titleProgress.coreComplete || titleProgress.coreSimulated) &&
									titleProgress.groupProjects + titleProgress.simulatedGroupProjects >=
										titleProgress.requiredGroupProjects
								}
								subtitle={
									titleProgress.coreComplete
										? 'Common core complete'
										: titleProgress.coreSimulated
											? 'Core simulated'
											: 'Requires ft_transcendence'
								}
							/>
						</div>

						{experienceProjects.length > 0 && (
							<div className="mt-4 border-t border-[var(--border-default)] pt-3">
								<span className="text-[11px] font-medium text-[var(--text-secondary)]">
									Qualifying professional experiences:
								</span>
								<div className="mt-2 flex flex-wrap gap-2">
									{experienceProjects.map((exp) => {
										const userRec = effectiveCursus.projects[exp.id];
										return (
											<span
												key={exp.id}
												className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs ${
													userRec?.is_validated
														? 'border-[var(--status-success)]/40 bg-[var(--status-success-bg)] text-[var(--status-success)]'
														: userRec && userRec.status !== 'finished'
															? 'border-[var(--border-default)] bg-[var(--bg-surface)] text-[var(--text-primary)]'
															: 'border-[var(--border-default)] text-[var(--text-muted)]'
												}`}
											>
												<ProjectStatusIcon
													project={exp}
													userRecord={userRec}
													isValidated={Boolean(userRec?.is_validated)}
													isSimulated={false}
												/>
												<span>{exp.name}</span>
												{userRec?.is_validated && userRec.mark !== null && (
													<span className="font-mono text-[10px]">({userRec.mark}%)</span>
												)}
											</span>
										);
									})}
								</div>
							</div>
						)}
					</Card>

					{/* Option Tracks with Collapsible Project Trees */}
					<div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
						{rncpOptionTracks.map((track, idx) => {
							const opt = titleProgress.optionsProgress[idx];
							const totalProjects = opt.projects + opt.simulatedProjects;
							const totalXp = Math.round(opt.experience + opt.simulatedExperience);
							const projRealPct =
								opt.requiredProjects > 0 ? Math.min(100, Math.round((opt.projects / opt.requiredProjects) * 100)) : 100;
							const projSimPct =
								opt.requiredProjects > 0 ? Math.min(100, Math.round((totalProjects / opt.requiredProjects) * 100)) : 100;
							const xpRealPct =
								opt.requiredExperience > 0
									? Math.min(100, Math.round((opt.experience / opt.requiredExperience) * 100))
									: 100;
							const xpSimPct =
								opt.requiredExperience > 0 ? Math.min(100, Math.round((totalXp / opt.requiredExperience) * 100)) : 100;

							return (
								<Card key={track.title} className="flex flex-col">
									<div className="border-b border-[var(--border-default)] p-4">
										<div className="flex items-center justify-between gap-2">
											<span className="text-sm font-semibold text-[var(--text-primary)]">{opt.title}</span>
											<StatusTag tone={opt.isComplete ? (opt.completedViaSimulation ? 'violet' : 'gold') : 'neutral'}>
												{opt.isComplete ? (opt.completedViaSimulation ? 'Simulated' : 'Complete') : 'Pending'}
											</StatusTag>
										</div>

										<div className="mt-3 space-y-2.5">
											<div>
												<div className="flex items-center justify-between text-xs text-[var(--text-secondary)] tabular-nums">
													<span>Projects</span>
													<span>
														{totalProjects} / {opt.requiredProjects}
													</span>
												</div>
												<div className="relative mt-1 h-2 w-full overflow-hidden rounded-full border border-[var(--border-hairline)] bg-[var(--bg-subtle)]">
													<div
														className="absolute inset-y-0 left-0 rounded-full bg-[var(--rarity-violet)] opacity-50"
														style={{ width: `${projSimPct}%` }}
													/>
													<div
														className="absolute inset-y-0 left-0 rounded-full"
														style={{
															width: `${projRealPct}%`,
															backgroundColor: 'var(--gold)',
														}}
													/>
												</div>
											</div>

											{opt.requiredExperience > 0 && (
												<div>
													<div className="flex items-center justify-between text-xs text-[var(--text-secondary)] tabular-nums">
														<span>Experience</span>
														<span>
															{totalXp.toLocaleString()} / {opt.requiredExperience.toLocaleString()} XP
														</span>
													</div>
													<div className="relative mt-1 h-2 w-full overflow-hidden rounded-full border border-[var(--border-hairline)] bg-[var(--bg-subtle)]">
														<div
															className="absolute inset-y-0 left-0 rounded-full bg-[var(--rarity-violet)] opacity-50"
															style={{ width: `${xpSimPct}%` }}
														/>
														<div
															className="absolute inset-y-0 left-0 rounded-full"
															style={{
																width: `${xpRealPct}%`,
																backgroundColor: 'var(--gold)',
															}}
														/>
													</div>
												</div>
											)}
										</div>
									</div>

									<div className="max-h-80 divide-y divide-[var(--border-default)] overflow-y-auto">
										{Object.values(track.projects).map((project) => (
											<RncpProjectTreeNode
												key={project.id}
												trackKey={track.title}
												project={project}
												depth={0}
												cursus={activeCursus}
												planned={state.planned}
												expandedMap={expandedRncpIds}
												onToggleExpand={(key) => setExpandedRncpIds((prev) => ({ ...prev, [key]: !prev[key] }))}
												onTogglePlan={handleTogglePlannedFromRncp}
											/>
										))}
									</div>
								</Card>
							);
						})}
					</div>
				</div>
			)}

			{activeTab === 'validated' && (
				<div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
					<Card className="lg:col-span-2">
						<CardHeader
							title="42cursus Project History"
							subtitle={
								remoteCursus
									? `Live project statuses synced for @${displayedLogin}.`
									: 'Manual validated project record (used for RNCP calculations when offline).'
							}
						/>
						{cursusProjectEntries.length === 0 ? (
							<div className="p-8 text-center text-sm text-[var(--text-secondary)]">
								No 42cursus projects recorded yet. Sign in with 42 Intra or inspect a login above.
							</div>
						) : (
							<div className="overflow-x-auto">
								<table className="w-full border-collapse text-left text-sm">
									<thead className="border-b border-[var(--border-default)] bg-[var(--bg-surface)] text-xs font-medium text-[var(--text-secondary)]">
										<tr>
											<th className="px-4 py-2.5">Project</th>
											<th className="px-3 py-2.5">Status</th>
											<th className="px-3 py-2.5">Grade %</th>
											<th className="px-3 py-2.5 text-right">Earned XP</th>
											<th className="px-3 py-2.5 text-right">Marked</th>
											{!remoteCursus && <th className="px-3 py-2.5 text-right">Remove</th>}
										</tr>
									</thead>
									<tbody className="divide-y divide-[var(--border-default)]">
										{cursusProjectEntries.map(({ record, project, earned }) => (
											<tr key={record.id} className="hover:bg-[var(--bg-surface)]">
												<td className="px-4 py-2.5 font-medium text-[var(--text-primary)]">{project.name}</td>
												<td className="px-3 py-2.5">
													<StatusTag
														tone={
															record.is_validated
																? 'success'
																: record.status === 'finished'
																	? 'danger'
																	: 'neutral'
														}
													>
														{record.is_validated
															? 'Validated'
															: record.status === 'finished'
																? 'Failed'
																: record.status?.replace(/_/g, ' ') || 'In progress'}
													</StatusTag>
												</td>
												<td className="px-3 py-2.5">
													{remoteCursus ? (
														<span className="font-mono text-xs tabular-nums">
															{record.mark !== null && record.mark !== undefined ? `${record.mark}%` : '—'}
														</span>
													) : (
														<input
															type="number"
															min="0"
															max="125"
															value={record.mark ?? 100}
															onChange={(e) =>
																handleUpdateValidatedMark(record.id, Number(e.target.value) || 0)
															}
															className="w-16 rounded-full border border-[var(--border-default)] bg-[var(--bg-elevated)] px-2.5 py-1 text-xs tabular-nums focus:border-[var(--gold)] focus:outline-none"
														/>
													)}
												</td>
												<td className="px-3 py-2.5 text-right font-mono text-xs text-[var(--text-primary)] tabular-nums">
													{record.is_validated ? Math.round(earned).toLocaleString() : '0'}
												</td>
												<td className="px-3 py-2.5 text-right font-mono text-xs text-[var(--text-muted)] tabular-nums">
													{record.markedAt
														? new Date(record.markedAt).toLocaleDateString()
														: remoteCursus
															? '—'
															: 'Manual'}
												</td>
												{!remoteCursus && (
													<td className="px-3 py-2.5 text-right">
														<button
															type="button"
															onClick={() => handleToggleValidated(record.id)}
															aria-label={`Remove ${project.name}`}
															className="rounded-[2px] p-1 text-[var(--text-muted)] hover:text-[var(--status-danger)]"
														>
															<Trash2 className="h-3.5 w-3.5" />
														</button>
													</td>
												)}
											</tr>
										))}
									</tbody>
								</table>
							</div>
						)}
					</Card>

					<Card>
						<CardHeader
							title="Record Completed Project"
							subtitle={remoteCursus ? 'Disabled while synced with 42 API' : 'Add validated project manually'}
						/>
						<div className="p-3">
							<div className="relative">
								<Search className="pointer-events-none absolute top-1/2 left-3 h-3.5 w-3.5 -translate-y-1/2 text-[var(--accent)]" />
								<input
									type="text"
									disabled={Boolean(remoteCursus)}
									value={validatedSearch}
									onChange={(e) => setValidatedSearch(e.target.value)}
									placeholder="Search completed project..."
									className="w-full rounded-full border border-[var(--border-default)] bg-[var(--bg-elevated)] py-2 pr-3.5 pl-8 text-xs text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:border-[var(--gold)] focus:outline-none disabled:opacity-50"
								/>
							</div>
							<div className="mt-2 max-h-80 divide-y divide-[var(--border-default)] overflow-y-auto">
								{availableToValidate.map((project) => (
									<button
										key={project.id}
										type="button"
										disabled={Boolean(remoteCursus)}
										onClick={() => handleToggleValidated(project.id, 100)}
										className="flex w-full items-center justify-between gap-2 px-2 py-2 text-left text-xs hover:bg-[var(--bg-hover)] disabled:opacity-50"
									>
										<span className="truncate font-medium text-[var(--text-primary)]">{project.name}</span>
										<span className="inline-flex shrink-0 items-center gap-1.5 font-mono text-[11px] text-[var(--text-muted)] tabular-nums">
											{getBaseExperience(project).toLocaleString()} XP
											<Plus className="h-3.5 w-3.5 text-[var(--status-success)]" />
										</span>
									</button>
								))}
							</div>
						</div>
					</Card>
				</div>
			)}
		</div>
	);
}

function CalculatorTableRow({
	row,
	depth,
	showXpCols,
	expanded,
	onToggleExpand,
	onUpdate,
	onRemove,
}: {
	row: CalculatorRow;
	depth: number;
	showXpCols: boolean;
	expanded: boolean;
	onToggleExpand?: () => void;
	onUpdate: (id: number, patch: { mark?: number; bonus?: boolean }, parentId?: number) => void;
	onRemove?: (id: number) => void;
}) {
	const hasChildren = row.children.length > 0;
	return (
		<tr className={`hover:bg-[var(--bg-surface)] ${depth > 0 ? 'bg-[var(--bg-surface)]/50' : ''}`}>
			<td className="px-2 py-2 text-center">
				{depth === 0 && onRemove && (
					<button
						type="button"
						onClick={() => onRemove(row.project.id)}
						aria-label={`Remove ${row.project.name}`}
						className="rounded-[2px] p-1 text-[var(--text-muted)] hover:text-[var(--status-danger)]"
					>
						<Trash2 className="h-3.5 w-3.5" />
					</button>
				)}
			</td>
			<td className="px-1 py-2 text-center">
				{hasChildren && onToggleExpand ? (
					<button
						type="button"
						onClick={onToggleExpand}
						aria-expanded={expanded}
						aria-label={`Expand ${row.project.name}`}
						className="rounded-[2px] p-1 text-[var(--text-secondary)] hover:bg-[var(--bg-subtle)]"
					>
						<ChevronsUpDown className="h-3.5 w-3.5" />
					</button>
				) : null}
			</td>
			<td className="px-3 py-2">
				<div className="flex items-center gap-2">
					{depth > 0 && <CornerDownRight className="h-3.5 w-3.5 shrink-0 text-[var(--text-muted)]" />}
					<span className="font-medium text-[var(--text-primary)]">{row.project.name}</span>
					{row.alreadyEarned && <StatusTag tone="success">Validated</StatusTag>}
				</div>
			</td>
			<td className="px-3 py-2">
				<input
					type="number"
					min="0"
					max="125"
					disabled={row.alreadyEarned}
					title={row.alreadyEarned ? 'Already included in your starting level' : undefined}
					value={row.mark}
					onChange={(e) =>
						onUpdate(row.project.id, { mark: Math.max(0, Math.min(125, Number(e.target.value) || 0)) }, row.parentId)
					}
					className="w-16 rounded-full border border-[var(--border-default)] bg-[var(--bg-elevated)] px-2.5 py-1 text-xs tabular-nums focus:border-[var(--gold)] focus:outline-none disabled:opacity-50"
				/>
			</td>
			<td className="px-3 py-2">
				<button
					type="button"
					disabled={row.alreadyEarned}
					title={row.alreadyEarned ? 'Already included in your starting level' : undefined}
					onClick={() => onUpdate(row.project.id, { bonus: !row.bonus }, row.parentId)}
					className={`rounded-full border px-2.5 py-1 text-xs font-medium tabular-nums disabled:opacity-50 ${
						row.bonus
							? 'border-[var(--rarity-violet-border)] bg-[var(--rarity-violet-bg)] text-[var(--rarity-violet)]'
							: 'border-[var(--border-default)] text-[var(--text-secondary)] hover:bg-[var(--bg-subtle)]'
					}`}
				>
					+4.2%
				</button>
			</td>
			{showXpCols && (
				<>
					<td className="px-3 py-2 text-right font-mono text-xs text-[var(--text-secondary)] tabular-nums">
						{row.project.experience.toLocaleString()}
					</td>
					<td className="px-3 py-2 text-right font-mono text-xs text-[var(--text-primary)] tabular-nums">
						+{Math.round(row.experience).toLocaleString()}
					</td>
				</>
			)}
			<td className="px-3 py-2 text-right font-mono text-xs font-semibold text-[var(--text-primary)] tabular-nums">
				{row.level.toFixed(2)}
			</td>
		</tr>
	);
}

function ProjectStatusIcon({
	project,
	userRecord,
	isValidated,
	isSimulated,
}: {
	project: FortyTwoProject;
	userRecord?: FortyTwoUserProjectRecord;
	isValidated: boolean;
	isSimulated: boolean;
}) {
	void project;
	if (isValidated) {
		return <CircleCheck className="h-4 w-4 shrink-0 text-[var(--status-success)]" />;
	}
	if (isSimulated) {
		return <CircleCheck className="h-4 w-4 shrink-0 text-[var(--accent)]" />;
	}
	if (!userRecord) {
		return <CircleDashed className="h-4 w-4 shrink-0 text-[var(--text-muted)]" />;
	}
	if (userRecord.status !== 'finished') {
		return <CircleDot className="h-4 w-4 shrink-0 text-[var(--text-secondary)]" />;
	}
	return <CircleX className="h-4 w-4 shrink-0 text-[var(--status-danger)]" />;
}

function RncpProjectTreeNode({
	trackKey,
	project,
	depth,
	cursus,
	planned,
	expandedMap,
	onToggleExpand,
	onTogglePlan,
}: {
	trackKey: string;
	project: FortyTwoProject;
	depth: number;
	cursus: FortyTwoCursusSnapshot;
	planned: LocalXpWorkspaceState['planned'];
	expandedMap: Record<string, boolean>;
	onToggleExpand: (key: string) => void;
	onTogglePlan: (projectId: number) => void;
}) {
	const key = `${trackKey}:${project.id}`;
	const isExpanded = Boolean(expandedMap[key]);
	const hasChildren = project.children.length > 0;
	const userRecord = cursus.projects[project.id];
	const progress = getProjectProgress(project, cursus, planned);
	const isValidated = progress.projects > 0;
	const isSimulated = Boolean(planned[project.id]);
	const canSimulate = depth === 0 && !isValidated;
	const baseXp = getBaseExperience(project);
	const actualMark = cursus.projects[project.completionProjectId ?? project.id]?.mark;

	const rowBody = (
		<div className="flex min-w-0 flex-1 items-center justify-between gap-2">
			<span className="truncate font-medium text-[var(--text-primary)]">{project.name}</span>
			<span className="flex shrink-0 items-center gap-2">
				{baseXp > 0 && (
					<span className="font-mono text-[11px] text-[var(--text-muted)] tabular-nums">{baseXp.toLocaleString()} XP</span>
				)}
				{isValidated ? (
					<StatusTag tone="success">{actualMark !== null && actualMark !== undefined ? `${actualMark}%` : 'Validated'}</StatusTag>
				) : isSimulated ? (
					<StatusTag tone="accent">Simulated</StatusTag>
				) : userRecord && userRecord.status && userRecord.status !== 'finished' ? (
					<StatusTag tone="neutral">In progress</StatusTag>
				) : userRecord && userRecord.status === 'finished' ? (
					<StatusTag tone="danger">
						{userRecord.mark !== null && userRecord.mark !== undefined ? `Failed (${userRecord.mark}%)` : 'Failed'}
					</StatusTag>
				) : canSimulate ? (
					<span className="text-[11px] text-[var(--text-muted)]">Simulate</span>
				) : null}
			</span>
		</div>
	);

	return (
		<div>
			<div
				className={`flex items-center gap-2 py-2 pr-4 text-xs ${depth > 0 ? 'pl-8' : 'pl-4'} ${
					isValidated ? 'bg-[var(--status-success-bg)]' : isSimulated ? 'bg-[var(--accent-subtle)]' : ''
				}`}
			>
				<ProjectStatusIcon project={project} userRecord={userRecord} isValidated={isValidated} isSimulated={isSimulated} />

				{hasChildren ? (
					<button
						type="button"
						onClick={() => onToggleExpand(key)}
						aria-expanded={isExpanded}
						aria-label={`Toggle children of ${project.name}`}
						className="rounded-[2px] p-0.5 text-[var(--text-secondary)] hover:bg-[var(--bg-subtle)]"
					>
						<ChevronsUpDown className="h-3.5 w-3.5" />
					</button>
				) : depth > 0 ? (
					<CornerDownRight className="h-3.5 w-3.5 shrink-0 text-[var(--text-muted)]" />
				) : (
					<span className="w-4 shrink-0" />
				)}

				{canSimulate ? (
					<button
						type="button"
						onClick={() => onTogglePlan(project.id)}
						aria-pressed={isSimulated}
						title="Click to simulate completing this project"
						className="flex min-w-0 flex-1 rounded-[2px] py-0.5 text-left hover:underline"
					>
						{rowBody}
					</button>
				) : (
					<div className="flex min-w-0 flex-1 py-0.5">{rowBody}</div>
				)}
			</div>

			{hasChildren && isExpanded && (
				<div className="divide-y divide-[var(--border-default)] border-t border-[var(--border-default)] bg-[var(--bg-surface)]/40">
					{project.children.map((child) => (
						<RncpProjectTreeNode
							key={child.id}
							trackKey={trackKey}
							project={child}
							depth={depth + 1}
							cursus={cursus}
							planned={planned}
							expandedMap={expandedMap}
							onToggleExpand={onToggleExpand}
							onTogglePlan={onTogglePlan}
						/>
					))}
				</div>
			)}
		</div>
	);
}

function RequirementMetric({
	label,
	current,
	simulated,
	required,
	met,
	subtitle,
}: {
	label: string;
	current: number;
	simulated?: number;
	required: number;
	met: boolean;
	subtitle?: string;
}) {
	const realPct = required > 0 ? Math.min(100, Math.round((current / required) * 100)) : 100;
	const totalValue = simulated ?? current;
	const simPct = required > 0 ? Math.min(100, Math.round((totalValue / required) * 100)) : 100;

	return (
		<div className="rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-elevated)]/75 p-3">
			<div className="flex items-center justify-between gap-2">
				<span className="font-sans text-xs font-semibold text-[var(--text-secondary)]">{label}</span>
				<StatusTag tone={met ? 'gold' : 'neutral'}>{met ? 'Met' : 'Pending'}</StatusTag>
			</div>
			<p className="mt-1.5 font-display text-base font-semibold text-[var(--text-primary)] tabular-nums">
				{totalValue} / {required}
			</p>
			<div className="relative mt-2 h-2 w-full overflow-hidden rounded-full border border-[var(--border-hairline)] bg-[var(--bg-subtle)]">
				<div
					className="absolute inset-y-0 left-0 rounded-full bg-[var(--rarity-violet)] opacity-50"
					style={{ width: `${simPct}%` }}
				/>
				<div
					className="absolute inset-y-0 left-0 rounded-full"
					style={{
						width: `${realPct}%`,
						backgroundColor: 'var(--gold)',
					}}
				/>
			</div>
			{subtitle && <p className="mt-1.5 text-[11px] text-[var(--text-muted)]">{subtitle}</p>}
		</div>
	);
}
