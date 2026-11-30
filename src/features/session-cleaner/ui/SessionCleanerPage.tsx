import { useCallback, useEffect, useMemo, useState } from 'react';
import { AlertTriangle, ChevronDown, ChevronRight, RefreshCw, Trash2 } from 'lucide-react';
import type { CleanerExecuteResult, CleanerScanResult } from '../../../shared/ipc/channels';
import { isElectronHost } from '../../../shared/services/bridge';
import { Button, Card, CardHeader, PageHeader, StatusTag } from '../../../shared/ui';
import { formatBytes } from '../../../shared/utils/format';
import { executeCleanTargets, scanCleanTargets } from '../services/cleanerService';

export function SessionCleanerPage() {
	const isDesktop = isElectronHost();
	const [includeWipe, setIncludeWipe] = useState(false);
	const [scanning, setScanning] = useState(false);
	const [executing, setExecuting] = useState(false);
	const [scanResult, setScanResult] = useState<CleanerScanResult | null>(null);
	const [selectedCategories, setSelectedCategories] = useState<string[]>([]);
	const [selectedWipes, setSelectedWipes] = useState<string[]>([]);
	const [expandedCategory, setExpandedCategory] = useState<string | null>(null);
	const [confirmOpen, setConfirmOpen] = useState(false);
	const [wipeConfirmText, setWipeConfirmText] = useState('');
	const [lastResult, setLastResult] = useState<CleanerExecuteResult | null>(null);
	const [error, setError] = useState<string | null>(null);

	const runScan = useCallback(async (wipeMode: boolean) => {
		setScanning(true);
		setError(null);
		try {
			const res = await scanCleanTargets(wipeMode);
			setScanResult(res);
			setSelectedCategories(res.categories.filter((c) => c.risk !== 'wipe' && c.totalBytes > 0).map((c) => c.id));
			setSelectedWipes([]);
		} catch (err) {
			setError(err instanceof Error ? err.message : 'Scan failed.');
		} finally {
			setScanning(false);
		}
	}, []);

	useEffect(() => {
		if (isDesktop) {
			void runScan(includeWipe);
		}
	}, [includeWipe, isDesktop, runScan]);

	const toggleCategory = (id: string, isWipe: boolean) => {
		if (isWipe) {
			setSelectedWipes((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
		} else {
			setSelectedCategories((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
		}
	};

	const selectedSummary = useMemo(() => {
		if (!scanResult) return { count: 0, bytes: 0, hasWipe: false };
		let count = 0;
		let bytes = 0;
		for (const cat of scanResult.categories) {
			const isSelected = cat.risk === 'wipe' ? selectedWipes.includes(cat.id) : selectedCategories.includes(cat.id);
			if (isSelected) {
				count += cat.itemCount;
				bytes += cat.totalBytes;
			}
		}
		return { count, bytes, hasWipe: selectedWipes.length > 0 };
	}, [scanResult, selectedCategories, selectedWipes]);

	const handleConfirmExecute = async () => {
		if (selectedSummary.hasWipe && wipeConfirmText.trim() !== 'WIPE') return;
		setExecuting(true);
		setError(null);
		try {
			const result = await executeCleanTargets({
				categoryIds: selectedCategories,
				wipeAppIds: selectedWipes,
				confirmed: true,
			});
			setLastResult(result);
			setConfirmOpen(false);
			setWipeConfirmText('');
			await runScan(includeWipe);
		} catch (err) {
			setError(err instanceof Error ? err.message : 'Cleanup failed.');
		} finally {
			setExecuting(false);
		}
	};

	return (
		<div className="space-y-6">
			<PageHeader
				title="Session Cleaner"
				description="Inspect disposable caches and session artifacts before confirming cleanup."
				actions={
					<div className="flex flex-wrap items-center gap-2">
						<label className="cream-pill inline-flex h-8 cursor-pointer items-center gap-2 px-3.5 text-xs font-medium">
							<input type="checkbox" checked={includeWipe} onChange={(e) => setIncludeWipe(e.target.checked)} />
							<span>Show Wipe Targets</span>
						</label>
						<Button size="sm" variant="secondary" onClick={() => void runScan(includeWipe)} disabled={!isDesktop || scanning}>
							<RefreshCw className={`h-3.5 w-3.5 ${scanning ? 'animate-spin' : ''}`} />
							<span>Rescan</span>
						</Button>
						<Button
							size="sm"
							variant="danger"
							disabled={!isDesktop || selectedSummary.count === 0}
							onClick={() => setConfirmOpen(true)}
						>
							<Trash2 className="h-3.5 w-3.5" />
							<span>Clean Selected ({formatBytes(selectedSummary.bytes)})</span>
						</Button>
					</div>
				}
			/>

			{!isDesktop && (
				<Card className="p-5">
					<div className="flex items-start gap-3">
						<AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-[var(--status-warning)]" />
						<div className="space-y-1">
							<p className="text-sm font-medium text-[var(--text-primary)]">
								Desktop Runtime Required for Filesystem Cleaning
							</p>
							<p className="text-xs text-[var(--text-secondary)]">
								Browser previews are sandboxed from local disk paths. Launch with{' '}
								<code className="font-mono">npm run electron:dev</code> to scan Trash, dev package caches, and browser/VS
								Code caches in the Electron main process.
							</p>
						</div>
					</div>
				</Card>
			)}

			{error && (
				<Card className="border-[var(--status-danger)]/40 bg-[var(--status-danger-bg)] p-4 text-xs text-[var(--status-danger)]">
					{error}
				</Card>
			)}

			{lastResult && (
				<Card className="border-[var(--status-success)]/40 bg-[var(--status-success-bg)] p-4 text-xs text-[var(--status-success)]">
					Cleaned {lastResult.deletedCount} targets · Reclaimed {formatBytes(lastResult.freedBytes)}.
					{lastResult.errors.length > 0 && ` (${lastResult.errors.length} skipped due to permissions)`}
				</Card>
			)}

			{scanResult && (
				<>
					{/* Disk Metrics */}
					<div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
						<Card className="p-4">
							<span className="font-sans text-[11px] font-semibold uppercase tracking-[0.08em] text-[var(--text-secondary)]">
								Reclaimable Cache
							</span>
							<p className="mt-2 font-display text-2xl font-semibold text-[var(--text-primary)] tabular-nums">
								{formatBytes(scanResult.totalReclaimableBytes)}
							</p>
							<p className="mt-1 text-xs text-[var(--text-muted)]">Safe + Medium targets</p>
						</Card>
						<Card className="p-4">
							<span className="font-sans text-[11px] font-semibold uppercase tracking-[0.08em] text-[var(--text-secondary)]">
								Disk Available
							</span>
							<p className="mt-2 font-display text-2xl font-semibold text-[var(--text-primary)] tabular-nums">
								{formatBytes(scanResult.availableBytes)}
							</p>
							<p className="mt-1 text-xs text-[var(--text-muted)] tabular-nums">
								of {formatBytes(scanResult.totalDiskBytes)} total
							</p>
						</Card>
						<Card className="p-4">
							<span className="font-sans text-[11px] font-semibold uppercase tracking-[0.08em] text-[var(--text-secondary)]">
								Selected for Deletion
							</span>
							<p className="mt-2 font-display text-2xl font-semibold text-[var(--rarity-violet)] tabular-nums">
								{formatBytes(selectedSummary.bytes)}
							</p>
							<p className="mt-1 text-xs text-[var(--text-muted)] tabular-nums">
								{selectedSummary.count} items pending confirmation
							</p>
						</Card>
					</div>

					{/* Categories Inspection Table */}
					<Card className="overflow-hidden">
						<CardHeader
							title="Detected Targets"
							subtitle="Expand any row to inspect exact filesystem paths before confirming deletion."
						/>
						<div className="divide-y divide-[var(--border-default)]">
							{scanResult.categories.map((cat) => {
								const isSelected =
									cat.risk === 'wipe' ? selectedWipes.includes(cat.id) : selectedCategories.includes(cat.id);
								const isExpanded = expandedCategory === cat.id;

								return (
									<div key={cat.id}>
										<div className="flex items-center justify-between gap-4 px-4 py-3 hover:bg-[var(--bg-surface)]">
											<div className="flex min-w-0 items-center gap-3">
												<input
													type="checkbox"
													checked={isSelected}
													disabled={cat.itemCount === 0}
													onChange={() => toggleCategory(cat.id, cat.risk === 'wipe')}
													aria-label={`Select ${cat.label}`}
												/>
												<button
													type="button"
													onClick={() => setExpandedCategory(isExpanded ? null : cat.id)}
													className="flex min-w-0 items-center gap-2 text-left"
												>
													{isExpanded ? (
														<ChevronDown className="h-3.5 w-3.5 shrink-0 text-[var(--text-muted)]" />
													) : (
														<ChevronRight className="h-3.5 w-3.5 shrink-0 text-[var(--text-muted)]" />
													)}
													<div className="min-w-0">
														<div className="flex items-center gap-2">
															<span className="text-sm font-medium text-[var(--text-primary)]">
																{cat.label}
															</span>
															<StatusTag
																tone={
																	cat.risk === 'wipe'
																		? 'danger'
																		: cat.risk === 'medium'
																			? 'warning'
																			: 'success'
																}
															>
																{cat.risk.toUpperCase()}
															</StatusTag>
														</div>
														<p className="truncate text-xs text-[var(--text-muted)]">{cat.description}</p>
													</div>
												</button>
											</div>

											<div className="flex items-center gap-4 text-right shrink-0">
												<span className="text-xs text-[var(--text-secondary)] tabular-nums">
													{cat.itemCount} items
												</span>
												<span className="w-20 font-mono text-xs font-semibold text-[var(--text-primary)] tabular-nums">
													{formatBytes(cat.totalBytes)}
												</span>
											</div>
										</div>

										{isExpanded && (
											<div className="border-t border-[var(--border-default)] bg-[var(--bg-surface)] px-10 py-3">
												{cat.paths.length === 0 ? (
													<p className="text-xs text-[var(--text-muted)]">
														{cat.availableOnSystem
															? 'Directory is clean (0 bytes).'
															: 'Application directory not present on this system.'}
													</p>
												) : (
													<ul className="max-h-52 space-y-1.5 overflow-y-auto text-xs">
														{cat.paths.map((item) => (
															<li
																key={item.id}
																className="flex items-center justify-between gap-4 font-mono text-[11px]"
															>
																<span className="truncate text-[var(--text-secondary)]">{item.path}</span>
																<span className="shrink-0 text-[var(--text-primary)] tabular-nums">
																	{formatBytes(item.bytes)}
																</span>
															</li>
														))}
													</ul>
												)}
											</div>
										)}
									</div>
								);
							})}
						</div>
					</Card>
				</>
			)}

			{/* Explicit Confirmation Modal */}
			{confirmOpen && (
				<div
					role="dialog"
					aria-modal="true"
					aria-label="Confirm cleanup"
					className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4"
				>
					<Card className="w-full max-w-md p-5">
						<h2 className="text-base font-semibold text-[var(--text-primary)]">Confirm Permanent Deletion</h2>
						<p className="mt-2 text-sm text-[var(--text-secondary)]">
							You are about to permanently remove{' '}
							<strong className="text-[var(--text-primary)] tabular-nums">
								{selectedSummary.count} targets ({formatBytes(selectedSummary.bytes)})
							</strong>
							. This action cannot be undone.
						</p>

						{selectedSummary.hasWipe && (
							<div className="mt-4 space-y-2 rounded-xl border border-[var(--status-danger)]/40 bg-[var(--status-danger-bg)] p-3">
								<p className="text-xs font-medium text-[var(--status-danger)]">
									Wipe mode selected: full app profile directories (logins, history, settings) will be deleted. Type WIPE
									below to confirm.
								</p>
								<input
									type="text"
									value={wipeConfirmText}
									onChange={(e) => setWipeConfirmText(e.target.value)}
									placeholder="Type WIPE"
									className="h-9 w-full rounded-full border border-[var(--border-strong)] bg-[var(--bg-elevated)] px-3.5 font-mono text-xs text-[var(--text-primary)] focus:outline-none"
								/>
							</div>
						)}

						<div className="mt-5 flex items-center justify-end gap-2">
							<Button
								size="sm"
								variant="secondary"
								onClick={() => {
									setConfirmOpen(false);
									setWipeConfirmText('');
								}}
							>
								Cancel
							</Button>
							<Button
								size="sm"
								variant="danger"
								disabled={executing || (selectedSummary.hasWipe && wipeConfirmText.trim() !== 'WIPE')}
								onClick={() => void handleConfirmExecute()}
							>
								{executing ? 'Deleting...' : 'Confirm & Delete'}
							</Button>
						</div>
					</Card>
				</div>
			)}
		</div>
	);
}
