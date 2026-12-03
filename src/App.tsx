import { useCallback, useEffect, useState } from 'react';
import { ChessPuzzlesPage } from './features/chess-puzzles/ui/ChessPuzzlesPage';
import { ChessSettingsPage } from './features/chess-puzzles/ui/ChessSettingsPage';
import { ChessStockfishPage } from './features/chess-puzzles/ui/ChessStockfishPage';
import { LeaderboardPage } from './features/leaderboard/ui/LeaderboardPage';
import { OverviewPage } from './features/overview/ui/OverviewPage';
import { SalahPage } from './features/salah/ui/SalahPage';
import { SessionCleanerPage } from './features/session-cleaner/ui/SessionCleanerPage';
import { SettingsPage } from './features/settings/ui/SettingsPage';
import { TypingPage } from './features/typing/ui/TypingPage';
import { XpRncpPage } from './features/xp-rncp/ui/XpRncpPage';
import type {
  AppSettings,
  Auth42Status,
  FeatureRoute,
  FortyTwoCursusSnapshot,
  SalahSettings,
} from './shared/ipc/channels';
import { getAppBridge } from './shared/services/bridge';
import { DiamondBullet, FourPointStar } from './shared/ui';

const NAV_ITEMS: { id: FeatureRoute; label: string }[] = [
  { id: 'overview', label: 'HANDBOOK' },
  { id: 'xp-rncp', label: 'RNCP ASCENSION' },
  { id: 'leaderboard', label: 'RANKS' },
  { id: 'chess-stockfish', label: 'THE CHESS TRIAL' },
  { id: 'chess-puzzles', label: 'THE CHESS CHAMBER' },
  { id: 'chess-settings', label: 'CHESS REFINEMENT' },
  { id: 'typing', label: 'PRIMOTYPE' },
  { id: 'session-cleaner', label: 'CLEANSE' },
  { id: 'salah', label: 'SALAH' },
  { id: 'settings', label: 'MENU' },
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
    void Promise.all([
      bridge.getSettings(),
      bridge.getAuthStatus(),
      bridge.getUserCursus(false),
    ]).then(async ([loadedSettings, loadedAuth, loadedCursus]) => {
      setSettings(loadedSettings);
      setAuthStatus(loadedAuth);
      if (loadedCursus) {
        setRemoteCursus(loadedCursus);
      } else if (loadedAuth.authenticated) {
        const refreshed = await bridge.getUserCursus(true);
        setRemoteCursus(refreshed);
      }
    });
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
      const campusId =
        remoteCursus?.campusId ?? authStatus.campusId ?? settings.defaultCampusId;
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
    <div className="relative flex h-dvh w-full overflow-hidden bg-[var(--bg-canvas)] text-[var(--text-primary)]">
      {/* Left Flat Slate-Navy Vertical Menu */}
      <aside className="relative flex h-full min-h-0 w-60 shrink-0 flex-col overflow-hidden border-r border-[var(--border-sidebar)] bg-[var(--bg-sidebar)] text-[var(--text-sidebar)]">
        <div className="flex h-16 shrink-0 items-center gap-2.5 border-b border-[var(--border-sidebar)] px-5">
          <span className="flex h-7 w-7 items-center justify-center rounded-full border border-[var(--gold)] bg-[var(--bg-sidebar-elevated)]">
            <FourPointStar size={12} />
          </span>
          <div className="min-w-0">
            <span className="block truncate font-display text-base font-semibold tracking-wider text-[var(--text-sidebar)]">
              42 Workspace
            </span>
          </div>
        </div>

        <nav aria-label="Primary navigation" className="min-h-0 flex-1 space-y-1 overflow-y-auto px-3.5 py-4">
          {NAV_ITEMS.map((item) => {
            const active = route === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setRoute(item.id)}
                className={`group flex w-full cursor-pointer items-center gap-3 rounded-full border px-3.5 py-2 text-left font-sans text-[11px] font-semibold uppercase tracking-[0.12em] whitespace-nowrap focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--gold)] ${
                  active
                    ? 'border-[var(--gold)] bg-[var(--bg-sidebar-elevated)] text-[var(--gold)]'
                    : 'border-transparent text-[var(--text-sidebar-muted)] hover:bg-[var(--bg-sidebar-elevated)] hover:text-[var(--text-sidebar)]'
                }`}
              >
                <span className="flex w-3 items-center justify-center">
                  {active ? (
                    <DiamondBullet accent size={9} />
                  ) : (
                    <span
                      aria-hidden="true"
                      className="inline-block h-1.5 w-1.5 rotate-45 border border-[var(--gold)] opacity-45 group-hover:opacity-100"
                    />
                  )}
                </span>
                <span className="truncate">{item.label}</span>
              </button>
            );
          })}
        </nav>

        <div className="flex shrink-0 items-center justify-between gap-2 border-t border-[var(--border-sidebar)] px-4 py-3.5">
          <div className="flex min-w-0 items-center gap-2.5">
            {activeAvatarUrl && !sidebarAvatarFailed ? (
              <img
                src={activeAvatarUrl}
                alt={activeLogin || '42 user'}
                referrerPolicy="no-referrer"
                onError={() => setSidebarAvatarFailed(true)}
                className="h-6 w-6 shrink-0 rounded-full border border-[var(--gold)] object-cover"
              />
            ) : (
              <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full border border-[var(--gold)] bg-[var(--bg-sidebar-elevated)]">
                <FourPointStar size={9} />
              </span>
            )}
            <span className="truncate font-sans text-[11px] font-medium uppercase tracking-[0.08em] text-[var(--text-sidebar-muted)]">
              {activeLogin || 'TRAVELER'}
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
            className="cream-pill inline-flex cursor-pointer items-center gap-1.5 px-3 py-1 font-sans text-[10px] font-semibold uppercase tracking-[0.1em] whitespace-nowrap focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--gold)]"
          >
            <FourPointStar size={8} />
            <span>{settings.theme === 'light' ? 'DARK' : 'LIGHT'}</span>
          </button>
        </div>
      </aside>

      {/* Main Content Canvas */}
      <main
        className={`canvas-texture min-w-0 flex-1 px-5 py-4 lg:px-8 lg:py-5 ${
          route === 'chess-puzzles' ||
          route === 'chess-stockfish' ||
          route === 'chess-settings' ||
          route === 'typing'
            ? 'overflow-hidden'
            : 'overflow-y-auto [scrollbar-gutter:stable]'
        }`}
      >
        <div
          className={`mx-auto w-full max-w-[1200px] ${
            route === 'chess-puzzles' ||
            route === 'chess-stockfish' ||
            route === 'chess-settings' ||
            route === 'typing'
              ? 'h-full min-h-0'
              : ''
          }`}
        >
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
            <LeaderboardPage
              settings={settings}
              authStatus={authStatus}
              onUserRankDetected={setUserRank}
            />
          )}
          {route === 'chess-puzzles' && (
            <ChessPuzzlesPage
              onOpenChessSettings={() => setRoute('chess-settings')}
            />
          )}
          {route === 'chess-stockfish' && (
            <ChessStockfishPage
              onOpenChessSettings={() => setRoute('chess-settings')}
            />
          )}
          {route === 'chess-settings' && <ChessSettingsPage />}
          {route === 'typing' && <TypingPage />}
          {route === 'session-cleaner' && <SessionCleanerPage />}
          {route === 'salah' && (
            <SalahPage
              settings={settings}
              onUpdateSalahSettings={handleUpdateSalahSettings}
            />
          )}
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
