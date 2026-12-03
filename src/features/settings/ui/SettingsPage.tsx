import { useState } from 'react';
import { KeyRound, LogIn, LogOut, Trash2 } from 'lucide-react';
import type { AppSettings, Auth42Status, ThemeMode } from '../../../shared/ipc/channels';
import { getAppBridge } from '../../../shared/services/bridge';
import { Button, Card, CardHeader, PageHeader, StatusTag } from '../../../shared/ui';
import { CAMPUS_OPTIONS, CURSUS_OPTIONS } from '../../leaderboard/types';

interface SettingsPageProps {
  settings: AppSettings;
  authStatus: Auth42Status;
  onUpdateSettings: (patch: Partial<AppSettings>) => Promise<void>;
  onAuthChange: (next: Auth42Status) => Promise<void>;
}

export function SettingsPage({
  settings,
  authStatus,
  onUpdateSettings,
  onAuthChange,
}: SettingsPageProps) {
  const [authError, setAuthError] = useState<string | null>(null);
  const [credFeedback, setCredFeedback] = useState<string | null>(null);
  const [credError, setCredError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [savingCreds, setSavingCreds] = useState(false);
  const [clientId, setClientId] = useState('');
  const [clientSecret, setClientSecret] = useState('');
  const [redirectUri, setRedirectUri] = useState('');
  const [avatarFailed, setAvatarFailed] = useState(false);

  const handleLogin = async () => {
    setBusy(true);
    setAuthError(null);
    try {
      const next = await getAppBridge().loginWith42();
      await onAuthChange(next);
    } catch (err) {
      setAuthError(err instanceof Error ? err.message : '42 OAuth login failed.');
    } finally {
      setBusy(false);
    }
  };

  const handleLogout = async () => {
    setBusy(true);
    setAuthError(null);
    try {
      const next = await getAppBridge().logout42();
      await onAuthChange(next);
    } finally {
      setBusy(false);
    }
  };

  const handleSaveCredentials = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingCreds(true);
    setCredError(null);
    setCredFeedback(null);
    try {
      const next = await getAppBridge().save42Credentials({
        clientId,
        clientSecret,
        redirectUri: redirectUri.trim() || undefined,
      });
      setClientId('');
      setClientSecret('');
      setRedirectUri('');
      await onAuthChange(next);
      setCredFeedback('Host 42 API credentials encrypted and saved on this machine.');
    } catch (err) {
      setCredError(err instanceof Error ? err.message : 'Unable to save host credentials.');
    } finally {
      setSavingCreds(false);
    }
  };

  const handleClearCredentials = async () => {
    setSavingCreds(true);
    setCredError(null);
    setCredFeedback(null);
    try {
      const next = await getAppBridge().clear42Credentials();
      await onAuthChange(next);
      setCredFeedback(
        next.credentialSource === 'env'
          ? 'Host override removed. Falling back to server .env credentials.'
          : 'Saved host credentials removed.',
      );
    } catch (err) {
      setCredError(err instanceof Error ? err.message : 'Unable to clear host credentials.');
    } finally {
      setSavingCreds(false);
    }
  };

  const setTheme = (theme: ThemeMode) => {
    void onUpdateSettings({ theme });
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="Settings"
        description="Manage color theme, default 42 campus filters, and per-host 42 API credentials."
      />

      <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
        <Card>
          <CardHeader title="Appearance" subtitle="Shared CSS design tokens" />
          <div className="flex items-center justify-between p-4">
            <span className="text-sm text-[var(--text-secondary)]">Interface Theme</span>
            <div className="flex items-center gap-2">
              <Button
                size="sm"
                variant={settings.theme === 'light' ? 'primary' : 'secondary'}
                onClick={() => setTheme('light')}
              >
                Light
              </Button>
              <Button
                size="sm"
                variant={settings.theme === 'dark' ? 'primary' : 'secondary'}
                onClick={() => setTheme('dark')}
              >
                Dark
              </Button>
            </div>
          </div>
        </Card>

        <Card>
          <CardHeader
            title="42 Intra OAuth Session"
            subtitle="Sign in with your 42 account to sync cursus stats and rank"
            action={
              <StatusTag tone={authStatus.authenticated ? 'success' : authStatus.configured ? 'neutral' : 'warning'}>
                {authStatus.authenticated
                  ? `Signed in: ${authStatus.login}`
                  : authStatus.configured
                    ? 'Ready'
                    : 'No API Keys'}
              </StatusTag>
            }
          />
          <div className="space-y-3 p-4">
            {authStatus.authenticated && authStatus.login && (
              <div className="flex items-center gap-3">
                {authStatus.avatarUrl && !avatarFailed ? (
                  <img
                    src={authStatus.avatarUrl}
                    alt={authStatus.login}
                    referrerPolicy="no-referrer"
                    onError={() => setAvatarFailed(true)}
                    className="h-10 w-10 rounded-full border border-[var(--gold)] object-cover"
                  />
                ) : (
                  <div className="flex h-10 w-10 items-center justify-center rounded-full border border-[var(--gold)] bg-[var(--bg-subtle)] font-display text-xs font-semibold uppercase text-[var(--accent)]">
                    {authStatus.login.slice(0, 2)}
                  </div>
                )}
                <div className="text-xs">
                  <p className="font-medium text-[var(--text-primary)]">@{authStatus.login}</p>
                  {authStatus.campusId && (
                    <p className="text-[var(--text-muted)]">Campus #{authStatus.campusId}</p>
                  )}
                </div>
              </div>
            )}
            <p className="text-xs text-[var(--text-secondary)]">
              Active key source:{' '}
              <span className="font-mono font-medium text-[var(--text-primary)]">
                {authStatus.credentialSource === 'host'
                  ? `Host config (${authStatus.clientIdMasked ?? 'saved'})`
                  : authStatus.credentialSource === 'env'
                    ? `Environment (${authStatus.clientIdMasked ?? '.env'})`
                    : 'None configured'}
              </span>
            </p>
            {authError && (
              <p className="text-xs text-[var(--status-danger)]">{authError}</p>
            )}
            <div className="flex items-center gap-2">
              {authStatus.authenticated ? (
                <Button size="sm" variant="secondary" disabled={busy} onClick={() => void handleLogout()}>
                  <LogOut className="h-3.5 w-3.5" />
                  <span>Sign Out</span>
                </Button>
              ) : (
                <Button
                  size="sm"
                  variant="primary"
                  disabled={busy || !authStatus.configured}
                  onClick={() => void handleLogin()}
                >
                  <LogIn className="h-3.5 w-3.5" />
                  <span>{busy ? 'Authorizing...' : 'Sign in with 42'}</span>
                </Button>
              )}
            </div>
          </div>
        </Card>

        <Card className="md:col-span-2">
          <CardHeader
            title="Host Machine 42 API Credentials"
            subtitle="Encrypted and stored locally per host machine (electron-store / ~/.config/42-workspace); never sent back to the UI"
            action={
              <StatusTag tone={authStatus.credentialSource === 'host' ? 'accent' : 'neutral'}>
                {authStatus.credentialSource === 'host'
                  ? 'Host Override Active'
                  : authStatus.credentialSource === 'env'
                    ? 'Using .env Fallback'
                    : 'Unconfigured'}
              </StatusTag>
            }
          />
          <form onSubmit={(e) => void handleSaveCredentials(e)} className="space-y-4 p-4">
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div>
                <label
                  htmlFor="ft-client-id"
                  className="block text-xs font-medium text-[var(--text-secondary)]"
                >
                  42 Client ID (UID)
                </label>
                <input
                  id="ft-client-id"
                  type="text"
                  required
                  autoComplete="off"
                  value={clientId}
                  onChange={(e) => setClientId(e.target.value)}
                  placeholder={authStatus.clientIdMasked ? `Saved: ${authStatus.clientIdMasked}` : 'u-s4t2ud-...'}
                  className="mt-1 h-9 w-full rounded-full border border-[var(--border-default)] bg-[var(--bg-elevated)] px-3.5 font-mono text-xs text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:border-[var(--gold)] focus:outline-none"
                />
              </div>

              <div>
                <label
                  htmlFor="ft-client-secret"
                  className="block text-xs font-medium text-[var(--text-secondary)]"
                >
                  42 Client Secret
                </label>
                <input
                  id="ft-client-secret"
                  type="password"
                  required
                  autoComplete="new-password"
                  value={clientSecret}
                  onChange={(e) => setClientSecret(e.target.value)}
                  placeholder={authStatus.configured ? '•••••••••••••••••••• (stored on host)' : 's-s4t2ud-...'}
                  className="mt-1 h-9 w-full rounded-full border border-[var(--border-default)] bg-[var(--bg-elevated)] px-3.5 font-mono text-xs text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:border-[var(--gold)] focus:outline-none"
                />
              </div>
            </div>

            <div>
              <label
                htmlFor="ft-redirect-uri"
                className="block text-xs font-medium text-[var(--text-secondary)]"
              >
                OAuth Redirect URI (optional)
              </label>
              <input
                id="ft-redirect-uri"
                type="url"
                autoComplete="off"
                value={redirectUri}
                onChange={(e) => setRedirectUri(e.target.value)}
                placeholder="http://localhost:3000/api/auth42/callback"
                className="mt-1 h-9 w-full rounded-full border border-[var(--border-default)] bg-[var(--bg-elevated)] px-3.5 font-mono text-xs text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:border-[var(--gold)] focus:outline-none"
              />
            </div>

            {credError && <p className="text-xs text-[var(--status-danger)]">{credError}</p>}
            {credFeedback && <p className="text-xs text-[var(--status-success)]">{credFeedback}</p>}

            <div className="flex flex-wrap items-center gap-2">
              <Button type="submit" size="sm" variant="primary" disabled={savingCreds}>
                <KeyRound className="h-3.5 w-3.5" />
                <span>{savingCreds ? 'Saving...' : 'Save on This Host'}</span>
              </Button>
              {authStatus.credentialSource === 'host' && (
                <Button
                  type="button"
                  size="sm"
                  variant="secondary"
                  disabled={savingCreds}
                  onClick={() => void handleClearCredentials()}
                >
                  <Trash2 className="h-3.5 w-3.5" />
                  <span>Clear Host Keys</span>
                </Button>
              )}
            </div>
          </form>
        </Card>

        <Card className="md:col-span-2">
          <CardHeader title="Leaderboard Defaults" subtitle="Default campus and cursus selection" />
          <div className="grid grid-cols-1 gap-4 p-4 sm:grid-cols-2">
            <div>
              <label className="block text-xs font-medium text-[var(--text-secondary)]">
                Default Campus
              </label>
              <select
                value={settings.defaultCampusId}
                onChange={(e) =>
                  void onUpdateSettings({ defaultCampusId: Number(e.target.value) })
                }
                className="mt-1 h-9 w-full rounded-full border border-[var(--border-default)] bg-[var(--bg-elevated)] px-3 text-xs text-[var(--text-primary)] focus:border-[var(--gold)] focus:outline-none"
              >
                {CAMPUS_OPTIONS.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-[var(--text-secondary)]">
                Default Cursus
              </label>
              <select
                value={settings.defaultCursusId}
                onChange={(e) =>
                  void onUpdateSettings({ defaultCursusId: Number(e.target.value) })
                }
                className="mt-1 h-9 w-full rounded-full border border-[var(--border-default)] bg-[var(--bg-elevated)] px-3 text-xs text-[var(--text-primary)] focus:border-[var(--gold)] focus:outline-none"
              >
                {CURSUS_OPTIONS.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </select>
            </div>
          </div>
        </Card>
      </div>
    </div>
  );
}
