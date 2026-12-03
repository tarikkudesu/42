import { useCallback, useEffect, useMemo, useState } from 'react';
import { ChevronLeft, ChevronRight, RefreshCw, Search } from 'lucide-react';
import type {
  AppSettings,
  Auth42Status,
  LeaderboardEntry,
  LeaderboardQuery,
  LeaderboardResponse,
} from '../../../shared/ipc/channels';
import { Button, Card, FourPointStar, PageHeader, StatusTag } from '../../../shared/ui';
import { fetchLeaderboardData } from '../services/leaderboardService';
import { CAMPUS_OPTIONS, CURSUS_OPTIONS, MONTH_OPTIONS, YEAR_OPTIONS } from '../types';

interface LeaderboardPageProps {
  settings: AppSettings;
  authStatus: Auth42Status;
  onUserRankDetected?: (rank: number | null) => void;
}

export function LeaderboardPage({
  settings,
  authStatus,
  onUserRankDetected,
}: LeaderboardPageProps) {
  const [query, setQuery] = useState<LeaderboardQuery>({
    campusId: settings.defaultCampusId,
    cursusId: settings.defaultCursusId,
    year: 2025,
    month: 1,
    page: 1,
  });
  const [search, setSearch] = useState('');
  const [activeOnly, setActiveOnly] = useState(false);
  const [loading, setLoading] = useState(false);
  const [response, setResponse] = useState<LeaderboardResponse>({
    entries: [],
    cached: false,
    fetchedAt: 0,
    source: 'unconfigured',
  });

  const load = useCallback(
    async (q: LeaderboardQuery) => {
      setLoading(true);
      try {
        const res = await fetchLeaderboardData(q);
        setResponse(res);
        if (authStatus.login && onUserRankDetected) {
          const me = res.entries.find(
            (e) => e.login.toLowerCase() === authStatus.login?.toLowerCase(),
          );
          if (me) {
            onUserRankDetected(me.rank);
          }
        }
      } finally {
        setLoading(false);
      }
    },
    [authStatus.login, onUserRankDetected],
  );

  useEffect(() => {
    void load(query);
  }, [load, query]);

  const filteredEntries = useMemo(() => {
    const q = search.trim().toLowerCase();
    return response.entries.filter((entry: LeaderboardEntry) => {
      if (activeOnly && !entry.location) return false;
      if (!q) return true;
      return (
        entry.login.toLowerCase().includes(q) ||
        entry.fullName.toLowerCase().includes(q) ||
        (entry.location?.toLowerCase().includes(q) ?? false)
      );
    });
  }, [activeOnly, response.entries, search]);

  return (
    <div className="space-y-6">
      <PageHeader
        title="42 Leaderboard"
        description="Campus and cohort level rankings fetched via 42 Intra API v2."
        actions={
          <div className="flex items-center gap-2">
            {response.source === 'live' && (
              <StatusTag tone={response.cached ? 'neutral' : 'success'}>
                {response.cached ? 'Cached (20m TTL)' : 'Live 42 API'}
              </StatusTag>
            )}
            <Button size="sm" variant="secondary" onClick={() => void load(query)} disabled={loading}>
              <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
              <span>Refresh</span>
            </Button>
          </div>
        }
      />

      {/* Filter Toolbar */}
      <Card className="p-4">
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-6">
          <div className="relative lg:col-span-2">
            <Search className="pointer-events-none absolute top-1/2 left-3 h-3.5 w-3.5 -translate-y-1/2 text-[var(--accent)]" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search login, name, or workstation..."
              className="h-9 w-full rounded-full border border-[var(--border-default)] bg-[var(--bg-elevated)] pr-3.5 pl-8 text-xs text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:border-[var(--gold)] focus:outline-none"
            />
          </div>

          <select
            aria-label="Campus"
            value={query.campusId}
            onChange={(e) => setQuery((p) => ({ ...p, campusId: Number(e.target.value), page: 1 }))}
            className="h-9 rounded-full border border-[var(--border-default)] bg-[var(--bg-elevated)] px-3 text-xs text-[var(--text-primary)] focus:border-[var(--gold)] focus:outline-none"
          >
            {CAMPUS_OPTIONS.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </select>

          <select
            aria-label="Cursus"
            value={query.cursusId}
            onChange={(e) => setQuery((p) => ({ ...p, cursusId: Number(e.target.value), page: 1 }))}
            className="h-9 rounded-full border border-[var(--border-default)] bg-[var(--bg-elevated)] px-3 text-xs text-[var(--text-primary)] focus:border-[var(--gold)] focus:outline-none"
          >
            {CURSUS_OPTIONS.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </select>

          <select
            aria-label="Cohort year"
            value={query.year}
            onChange={(e) => setQuery((p) => ({ ...p, year: Number(e.target.value), page: 1 }))}
            disabled={query.campusId === 0}
            className="h-9 rounded-full border border-[var(--border-default)] bg-[var(--bg-elevated)] px-3 text-xs text-[var(--text-primary)] focus:border-[var(--gold)] focus:outline-none disabled:opacity-50"
          >
            {YEAR_OPTIONS.map((y) => (
              <option key={y} value={y}>
                {y}
              </option>
            ))}
          </select>

          <select
            aria-label="Cohort month"
            value={query.month}
            onChange={(e) => setQuery((p) => ({ ...p, month: Number(e.target.value), page: 1 }))}
            disabled={query.campusId === 0}
            className="h-9 rounded-full border border-[var(--border-default)] bg-[var(--bg-elevated)] px-3 text-xs text-[var(--text-primary)] focus:border-[var(--gold)] focus:outline-none disabled:opacity-50"
          >
            {MONTH_OPTIONS.map((m) => (
              <option key={m.id} value={m.id}>
                {m.name}
              </option>
            ))}
          </select>
        </div>

        <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-[var(--border-default)] pt-3">
          <label className="inline-flex cursor-pointer items-center gap-2 text-xs text-[var(--text-secondary)]">
            <input
              type="checkbox"
              checked={activeOnly}
              onChange={(e) => setActiveOnly(e.target.checked)}
              className="rounded-[2px] border-[var(--border-strong)]"
            />
            <span>Active workstation seat only</span>
          </label>
          <span className="text-xs text-[var(--text-muted)] tabular-nums">
            Showing {filteredEntries.length} of {response.entries.length} students · Page {query.page}
          </span>
        </div>
      </Card>

      {/* States */}
      {loading ? (
        <Card className="divide-y divide-[var(--border-default)]">
          {[1, 2, 3, 4, 5].map((row) => (
            <div key={row} className="flex items-center justify-between px-4 py-3">
              <div className="h-4 w-48 animate-pulse rounded-[2px] bg-[var(--bg-subtle)]" />
              <div className="h-4 w-20 animate-pulse rounded-[2px] bg-[var(--bg-subtle)]" />
            </div>
          ))}
        </Card>
      ) : response.source !== 'live' ? (
        <Card className="p-6">
          <div className="flex flex-col gap-2">
            <div className="flex items-center gap-2">
              <StatusTag tone={response.source === 'unconfigured' ? 'warning' : 'danger'}>
                {response.source === 'unconfigured' ? '42 API Credentials Required' : 'Offline / Error'}
              </StatusTag>
            </div>
            <p className="text-sm text-[var(--text-primary)]">
              {response.error || 'Unable to load leaderboard data.'}
            </p>
            <p className="text-xs text-[var(--text-secondary)]">
              Configure <code className="font-mono">FORTYTWO_CLIENT_ID</code> and{' '}
              <code className="font-mono">FORTYTWO_CLIENT_SECRET</code> in your server environment
              (<code className="font-mono">.env</code> or Secrets) so the backend / Electron main
              process can query <code className="font-mono">/v2/cursus_users</code>.
            </p>
          </div>
        </Card>
      ) : filteredEntries.length === 0 ? (
        <Card className="p-8 text-center text-sm text-[var(--text-secondary)]">
          No students match the selected campus, cohort, and search filters.
        </Card>
      ) : (
        <Card className="overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-left text-sm">
              <thead className="border-b border-[var(--gold)] bg-[var(--bg-subtle)]/65 font-sans text-[11px] uppercase tracking-[0.08em] text-[var(--accent)]">
                <tr>
                  <th className="w-20 px-4 py-3 font-semibold">Rank</th>
                  <th className="px-4 py-3 font-semibold">Student</th>
                  <th className="px-4 py-3 font-semibold">Level</th>
                  <th className="px-4 py-3 font-semibold">Seat</th>
                  <th className="px-4 py-3 text-right font-semibold">Eval Pts</th>
                  <th className="px-4 py-3 text-right font-semibold">Wallet</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--border-hairline)]">
                {filteredEntries.map((entry) => {
                  const isCurrentUser =
                    authStatus.login &&
                    entry.login.toLowerCase() === authStatus.login.toLowerCase();
                  const isTopTen = entry.rank <= 10;
                  const levelPct = Math.round((entry.level % 1) * 100);

                  return (
                    <tr
                      key={entry.login}
                      className={
                        isCurrentUser
                          ? 'bg-[var(--accent-subtle)]'
                          : 'hover:bg-[var(--bg-hover)]'
                      }
                    >
                      <td className="px-4 py-2.5 font-mono text-xs font-medium text-[var(--text-secondary)] tabular-nums">
                        {isTopTen ? (
                          <span className="rarity-gold-badge inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-bold">
                            <FourPointStar size={8} tone="ink" />
                            #{entry.rank}
                          </span>
                        ) : (
                          <span>#{entry.rank}</span>
                        )}
                      </td>
                      <td className="px-4 py-2.5">
                        <div className="flex items-center gap-3">
                          <StudentAvatar login={entry.login} avatarUrl={entry.avatarUrl} />
                          <div className="min-w-0">
                            <div className="flex items-center gap-2">
                              <span className="truncate font-semibold text-[var(--text-primary)]">
                                {entry.login}
                              </span>
                              {isCurrentUser && <StatusTag tone="violet">You</StatusTag>}
                            </div>
                            <p className="truncate text-xs text-[var(--text-muted)]">
                              {entry.fullName}
                              {entry.poolYear ? ` · ${entry.poolMonth ?? ''} ${entry.poolYear}` : ''}
                            </p>
                          </div>
                        </div>
                      </td>
                      <td className="px-4 py-2.5">
                        <div className="flex items-center gap-2">
                          <span className="w-12 font-mono text-xs font-semibold text-[var(--text-primary)] tabular-nums">
                            {entry.level.toFixed(2)}
                          </span>
                          <div className="h-2 w-20 overflow-hidden rounded-full border border-[var(--border-hairline)] bg-[var(--bg-subtle)]">
                            <div
                              className="h-full rounded-full"
                              style={{
                                width: `${levelPct}%`,
                                backgroundColor: isTopTen ? 'var(--gold)' : 'var(--rarity-violet)',
                              }}
                            />
                          </div>
                        </div>
                      </td>
                      <td className="px-4 py-2.5 font-mono text-xs text-[var(--text-secondary)]">
                        {entry.location ? entry.location : 'Offline'}
                      </td>
                      <td className="px-4 py-2.5 text-right font-mono text-xs text-[var(--text-primary)] tabular-nums">
                        {entry.correctionPoints}
                      </td>
                      <td className="px-4 py-2.5 text-right font-mono text-xs text-[var(--text-primary)] tabular-nums">
                        {entry.wallet}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          <div className="flex items-center justify-between border-t border-[var(--border-default)] px-4 py-3">
            <Button
              size="sm"
              variant="secondary"
              disabled={query.page <= 1}
              onClick={() => setQuery((p) => ({ ...p, page: Math.max(1, p.page - 1) }))}
            >
              <ChevronLeft className="h-3.5 w-3.5" />
              <span>Previous</span>
            </Button>
            <span className="text-xs text-[var(--text-secondary)] tabular-nums">
              Page {query.page}
            </span>
            <Button
              size="sm"
              variant="secondary"
              disabled={response.entries.length < 100}
              onClick={() => setQuery((p) => ({ ...p, page: p.page + 1 }))}
            >
              <span>Next</span>
              <ChevronRight className="h-3.5 w-3.5" />
            </Button>
          </div>
        </Card>
      )}
    </div>
  );
}

function StudentAvatar({ login, avatarUrl }: { login: string; avatarUrl: string | null }) {
  const [failed, setFailed] = useState(false);

  if (!avatarUrl || failed) {
    return (
      <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full border border-[var(--gold)] bg-[var(--bg-subtle)] font-display text-[11px] font-semibold uppercase text-[var(--accent)]">
        {login.slice(0, 2)}
      </div>
    );
  }

  return (
    <img
      src={avatarUrl}
      alt={login}
      loading="lazy"
      decoding="async"
      referrerPolicy="no-referrer"
      onError={() => setFailed(true)}
      className="h-8 w-8 shrink-0 rounded-full border border-[var(--gold)] object-cover"
    />
  );
}
