# Your 42 companion — Desktop Suite

A cross-platform **Hybrid Web + Electron** (`server.ts` + Electron + React + TypeScript) dashboard combining four tools into one unified interface:

1. **XP Calculator & RNCP Dashboard** (ported from `lucas-ht/42calculator`): Simulates 42cursus project grades, `+4.2%` coalition bonuses, level interpolation, and RNCP 6/7 title requirements.
2. **42 Leaderboard** (ported from `Mohammed-Maghri/The-Official-New-Leets`): Campus, cursus, cohort year/month rankings, search, and workstation seat filtering via `/v2/cursus_users`.
3. **Session Cleaner** (ported from `RowanSe7en/04P_Kleenex`): Main-process scanner for system/dev caches and browser/VS Code cache directories with mandatory confirmation before deletion.
4. **Salah Reminders**: Daily prayer schedule (`Fajr`, `Dhuhr`, `Asr`, `Maghrib`, `Isha`) via the Aladhan API with offline caching, configurable location/method/pre-alert offset, native OS notifications, and system tray keep-alive when closed.

# Install 42 Custom UI - V2.1.0

Use with your own 42 API keys, comfigurable from the in app settings.

```bash
curl -fsSL https://github.com/tarikkudesu/42/releases/download/2.1.0/42 -o 42 && chmod +x ./42
./42
```

![Install 42 Custom UI - V2.1.0](V2.1.0.png)

# Install 42 Minimal UI - V1.0.0

Use with your own 42 API keys, comfigurable from the in app settings.

```bash
curl -fsSL https://github.com/tarikkudesu/42/releases/download/1.0.0/42 -o 42 && chmod +x ./42
./42
```

![Install 42 Custom UI - V1.0.0](V1.0.0.png)

## Environment Variables

Copy `.env.example` to `.env` and fill in your 42 Intra OAuth application credentials (kept strictly on the `server.ts` backend / Electron main process):

```env
FORTYTWO_API_BASE="https://api.intra.42.fr"
FORTYTWO_CLIENT_ID="your_42_client_id"
FORTYTWO_CLIENT_SECRET="your_42_client_secret"
FORTYTWO_REDIRECT_URI="http://localhost:3000/api/auth42/callback"
```

## Setup & Commands

```bash
# Install web + server dependencies
npm install

# Run full-stack Hybrid Web preview (Express + Vite on port 3000)
npm run dev

# Build production web bundle & run production server
npm run build
npm start

# Install Electron desktop & packaging tooling locally
npm install -D electron electron-builder electron-store concurrently wait-on

# Launch Electron desktop app in development
npm run electron:dev

# Package desktop installers (.dmg / .exe / .AppImage) into release/
npm run electron:build
```

## Folder Structure

```text
electron/
  main/
    main.cts          # BrowserWindow lifecycle, tray keep-alive, single-instance lock
    ipc.cts           # Validated IPC handler registration
    store.cts         # electron-store settings, tokens, and Salah cache
    tray.cts          # System tray menu and next-prayer status tooltip
    fortyTwo.cts      # 42 OAuth, client-credentials token, leaderboard & cursus API
    cleaner.cts       # Cross-platform session/cache scanner & confirmed deleter
    salah.cts         # Aladhan prayer fetcher & background OS notification scheduler
  preload/
    preload.cts       # Strict contextBridge exposing window.appBridge
src/
  App.tsx             # Sidebar shell and route switcher
  shared/
    ipc/channels.ts   # Shared typed IPC contract
    services/bridge.ts# Renderer bridge accessor with web preview fallback
    styles/tokens.css # Light & Dark CSS variables
    ui/               # Button, Card, PageHeader, StatusTag
    utils/format.ts   # Byte & countdown formatting helpers
  features/
    overview/         # At-a-glance summary dashboard
    xp-rncp/          # 42calculator port + bundled 42cursus JSON datasets
    leaderboard/      # The-Official-New-Leets port
    session-cleaner/  # 04P_Kleenex port
    salah/            # Daily prayer schedule & reminder controls
    settings/         # Theme, 42 OAuth status, and default filters
```
