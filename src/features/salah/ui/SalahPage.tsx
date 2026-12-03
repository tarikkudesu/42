import { useEffect, useMemo, useState } from 'react';
import { Bell, MapPin, RefreshCw } from 'lucide-react';
import type { AppSettings, SalahCalculationMethod, SalahScheduleResult, SalahSettings } from '../../../shared/ipc/channels';
import { getAppBridge, isElectronHost } from '../../../shared/services/bridge';
import { Button, Card, CardHeader, DiamondBullet, PageHeader, StatusTag } from '../../../shared/ui';
import { formatCountdown } from '../../../shared/utils/format';
import { computeNextPrayer, getBrowserNotificationLabel, loadSalahSchedule, playSalahChime } from '../services/salahService';
import { SALAH_METHODS } from '../types';

interface SalahPageProps {
	settings: AppSettings;
	onUpdateSalahSettings: (salah: SalahSettings) => Promise<void>;
}

export function SalahPage({ settings, onUpdateSalahSettings }: SalahPageProps) {
	const [form, setForm] = useState<SalahSettings>(settings.salah);
	const [schedule, setSchedule] = useState<SalahScheduleResult | null>(null);
	const [loading, setLoading] = useState(false);
	const [nowMs, setNowMs] = useState(Date.now());
	const [testFeedback, setTestFeedback] = useState<{ ok: boolean; text: string } | null>(null);
	const [, setPermTick] = useState(0);

	useEffect(() => {
		setForm(settings.salah);
	}, [settings.salah]);

	useEffect(() => {
		const id = window.setInterval(() => setNowMs(Date.now()), 1000);
		return () => window.clearInterval(id);
	}, []);

	const fetchSchedule = async (cfg: SalahSettings) => {
		setLoading(true);
		try {
			const res = await loadSalahSchedule(cfg);
			setSchedule(res);
		} finally {
			setLoading(false);
		}
	};

	useEffect(() => {
		void fetchSchedule(settings.salah);
	}, [settings.salah]);

	const nextSummary = useMemo(() => computeNextPrayer(schedule?.prayers ?? [], nowMs), [nowMs, schedule?.prayers]);

	const permStatus = getBrowserNotificationLabel(isElectronHost());

	const handleSaveSettings = async (e: React.FormEvent) => {
		e.preventDefault();
		await onUpdateSalahSettings(form);
		await fetchSchedule(form);
	};

	const handleTestNotification = async () => {
		const res = await getAppBridge().testSalahNotification();
		setPermTick((t) => t + 1);
		if (!res.ok) {
			playSalahChime();
		}
		setTestFeedback({ ok: res.ok, text: res.message });
		window.setTimeout(() => setTestFeedback(null), 6000);
	};

	return (
		<div className="space-y-6">
			<PageHeader
				title="Salah Reminders"
				description="Daily prayer notification"
				actions={
					<div className="flex flex-wrap items-center gap-2">
						<StatusTag tone={permStatus.tone}>{permStatus.label}</StatusTag>
						<StatusTag tone={form.enabled ? 'success' : 'neutral'}>
							{form.enabled ? 'Tray Alerts Enabled' : 'Alerts Paused'}
						</StatusTag>
						<Button size="sm" variant="secondary" onClick={() => void handleTestNotification()}>
							<Bell className="h-3.5 w-3.5" />
							<span>Test Notification</span>
						</Button>
					</div>
				}
			/>

			{testFeedback && (
				<Card
					className={`p-3 text-xs ${
						testFeedback.ok
							? 'border-[var(--status-success)]/40 text-[var(--status-success)]'
							: 'border-[var(--border-strong)] text-[var(--text-primary)]'
					}`}
				>
					{testFeedback.text}
				</Card>
			)}

			{/* Next Prayer Countdown Banner */}
			<Card className="p-5">
				<div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
					<div>
						<span className="font-sans text-[11px] font-semibold uppercase tracking-[0.1em] text-[var(--accent)]">
							Next Prayer · {schedule?.city ?? form.city}, {schedule?.country ?? form.country}
						</span>
						<div className="mt-1 flex items-baseline gap-3">
							<span className="font-display text-2xl font-semibold text-[var(--text-primary)]">
								{nextSummary.next ? nextSummary.next.name : 'Loading...'}
							</span>
							{nextSummary.next && (
								<span className="font-mono text-sm text-[var(--text-secondary)] tabular-nums">
									{nextSummary.next.time24}
								</span>
							)}
						</div>
					</div>

					<div className="text-left sm:text-right">
						<span className="font-sans text-[11px] font-medium uppercase tracking-[0.08em] text-[var(--text-muted)]">
							Time Remaining
						</span>
						<p className="mt-1 font-mono text-2xl font-semibold text-[var(--accent)] tabular-nums">
							{nextSummary.next ? formatCountdown(nextSummary.next.timestamp, nowMs) : '--:--:--'}
						</p>
					</div>
				</div>
			</Card>

			<div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
				{/* Daily Timetable */}
				<Card className="lg:col-span-2">
					<CardHeader
						title="Daily Schedule"
						subtitle={schedule ? `${schedule.dateLabel} · Source: ${schedule.source}` : 'Fetching Aladhan timetable...'}
						action={
							<Button size="sm" variant="ghost" onClick={() => void fetchSchedule(form)} disabled={loading}>
								<RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
								<span>Sync</span>
							</Button>
						}
					/>
					{schedule?.error && schedule.prayers.length === 0 ? (
						<div className="p-6 text-sm text-[var(--status-danger)]">{schedule.error}</div>
					) : (
						<div className="divide-y divide-[var(--border-hairline)]">
							{(schedule?.prayers ?? []).map((prayer) => {
								const isNext = nextSummary.next?.name === prayer.name && prayer.timestamp > nowMs;
								const passed = prayer.timestamp <= nowMs;
								return (
									<div
										key={prayer.name}
										className={`flex items-center justify-between px-5 py-3.5 ${
											isNext ? 'bg-hatch-muted' : ''
										}`}
									>
										<div className="flex items-center gap-3">
											<DiamondBullet accent={isNext} size={7} />
											<span
												className={`font-display text-sm font-semibold ${
													isNext
														? 'text-[var(--accent)]'
														: passed
															? 'text-[var(--text-muted)]'
															: 'text-[var(--text-primary)]'
												}`}
											>
												{prayer.name}
											</span>
											{isNext && <StatusTag tone="gold">Upcoming</StatusTag>}
										</div>
										<span className="font-mono text-sm font-semibold text-[var(--text-primary)] tabular-nums">
											{prayer.time24}
										</span>
									</div>
								);
							})}
						</div>
					)}
				</Card>

				{/* Configuration Form */}
				<Card>
					<CardHeader title="Location & Alerts" subtitle="Persisted via electron-store" />
					<form onSubmit={(e) => void handleSaveSettings(e)} className="space-y-4 p-4">
						<div>
							<label className="block text-xs font-medium text-[var(--text-secondary)]">City</label>
							<div className="relative mt-1">
								<MapPin className="pointer-events-none absolute top-1/2 left-3 h-3.5 w-3.5 -translate-y-1/2 text-[var(--accent)]" />
								<input
									type="text"
									required
									value={form.city}
									onChange={(e) => setForm((p) => ({ ...p, city: e.target.value }))}
									className="h-9 w-full rounded-full border border-[var(--border-default)] bg-[var(--bg-elevated)] pr-3.5 pl-8 text-xs text-[var(--text-primary)] focus:border-[var(--gold)] focus:outline-none"
								/>
							</div>
						</div>

						<div>
							<label className="block text-xs font-medium text-[var(--text-secondary)]">Country</label>
							<input
								type="text"
								required
								value={form.country}
								onChange={(e) => setForm((p) => ({ ...p, country: e.target.value }))}
								className="mt-1 h-9 w-full rounded-full border border-[var(--border-default)] bg-[var(--bg-elevated)] px-3.5 text-xs text-[var(--text-primary)] focus:border-[var(--gold)] focus:outline-none"
							/>
						</div>

						<div>
							<label className="block text-xs font-medium text-[var(--text-secondary)]">Calculation Method</label>
							<select
								value={form.method}
								onChange={(e) =>
									setForm((p) => ({
										...p,
										method: Number(e.target.value) as SalahCalculationMethod,
									}))
								}
								className="mt-1 h-9 w-full rounded-full border border-[var(--border-default)] bg-[var(--bg-elevated)] px-3 text-xs text-[var(--text-primary)] focus:border-[var(--gold)] focus:outline-none"
							>
								{SALAH_METHODS.map((m) => (
									<option key={m.id} value={m.id}>
										{m.label}
									</option>
								))}
							</select>
						</div>

						<div>
							<label className="block text-xs font-medium text-[var(--text-secondary)]">Notify Minutes Before Prayer</label>
							<input
								type="number"
								min="0"
								max="60"
								value={form.notifyBeforeMinutes}
								onChange={(e) =>
									setForm((p) => ({
										...p,
										notifyBeforeMinutes: Math.max(0, Math.min(60, Number(e.target.value) || 0)),
									}))
								}
								className="mt-1 h-9 w-full rounded-full border border-[var(--border-default)] bg-[var(--bg-elevated)] px-3.5 text-xs text-[var(--text-primary)] tabular-nums focus:border-[var(--gold)] focus:outline-none"
							/>
						</div>

						<label className="flex cursor-pointer items-center gap-2 text-xs text-[var(--text-secondary)]">
							<input
								type="checkbox"
								checked={form.enabled}
								onChange={(e) => setForm((p) => ({ ...p, enabled: e.target.checked }))}
							/>
							<span>Keep reminders active in system tray</span>
						</label>

						<Button type="submit" variant="primary" size="sm" className="w-full">
							Save Reminder Settings
						</Button>
					</form>
				</Card>
			</div>
		</div>
	);
}
