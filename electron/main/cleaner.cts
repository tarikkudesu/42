import * as fs from 'node:fs/promises';
import * as os from 'node:os';
import * as path from 'node:path';
import type {
  CleanerCategoryScan,
  CleanerExecuteRequest,
  CleanerExecuteResult,
  CleanerScanResult,
  CleanerTargetItem,
} from '../../src/shared/ipc/channels.js';

interface ScannedTargetEntry {
  categoryId: string;
  targetPath: string;
  contentsOnly: boolean;
  bytes: number;
  isWipe: boolean;
}

let lastScannedTargets = new Map<string, ScannedTargetEntry>();

async function pathExists(p: string): Promise<boolean> {
  try {
    await fs.lstat(p);
    return true;
  } catch {
    return false;
  }
}

async function getEntrySize(targetPath: string): Promise<number> {
  try {
    const stat = await fs.lstat(targetPath);
    if (stat.isSymbolicLink()) return 0;
    if (!stat.isDirectory()) return stat.size;

    const entries = await fs.readdir(targetPath, { withFileTypes: true });
    let total = 0;
    for (const entry of entries) {
      total += await getEntrySize(path.join(targetPath, entry.name));
    }
    return total;
  } catch {
    return 0;
  }
}

async function getDirContentsSize(dirPath: string): Promise<number> {
  try {
    const entries = await fs.readdir(dirPath, { withFileTypes: true });
    let total = 0;
    for (const entry of entries) {
      total += await getEntrySize(path.join(dirPath, entry.name));
    }
    return total;
  } catch {
    return 0;
  }
}

async function expandDirChildren(dirPath: string, labelPrefix: string): Promise<ScannedTargetEntry[]> {
  try {
    const entries = await fs.readdir(dirPath, { withFileTypes: true });
    const results: ScannedTargetEntry[] = [];
    for (const entry of entries) {
      const full = path.join(dirPath, entry.name);
      const bytes = await getEntrySize(full);
      if (bytes > 0) {
        results.push({
          categoryId: '',
          targetPath: full,
          contentsOnly: false,
          bytes,
          isWipe: false,
        });
      }
    }
    void labelPrefix;
    return results;
  } catch {
    return [];
  }
}

async function findMatchingEntries(
  rootDir: string,
  opts: {
    matchDirName?: string[];
    matchFileExt?: string[];
    matchExactName?: string[];
    excludePaths: string[];
    maxDepth?: number;
  },
  depth = 0,
): Promise<string[]> {
  if ((opts.maxDepth ?? 6) < depth) return [];
  const results: string[] = [];

  try {
    const entries = await fs.readdir(rootDir, { withFileTypes: true });
    for (const entry of entries) {
      if (entry.isSymbolicLink()) continue;
      const full = path.join(rootDir, entry.name);

      // Preserve excluded config/venv directories (mirrors 04P_Kleenex LevelDB & .venv guards)
      if (opts.excludePaths.some((ex) => full === ex || full.startsWith(ex + path.sep))) {
        continue;
      }

      if (entry.isDirectory()) {
        if (opts.matchDirName?.includes(entry.name)) {
          results.push(full);
          continue;
        }
        const nested = await findMatchingEntries(full, opts, depth + 1);
        results.push(...nested);
      } else if (entry.isFile()) {
        const lower = entry.name.toLowerCase();
        if (
          opts.matchExactName?.includes(entry.name) ||
          opts.matchFileExt?.some((ext) => lower.endsWith(ext))
        ) {
          results.push(full);
        }
      }
    }
  } catch {
    // Skip unreadable directories safely
  }

  return results;
}

function getAppBaseDirs(home: string, platform: NodeJS.Platform): Record<string, string[]> {
  if (platform === 'darwin') {
    const appSupport = path.join(home, 'Library', 'Application Support');
    const caches = path.join(home, 'Library', 'Caches');
    return {
      vscode: [path.join(appSupport, 'Code'), path.join(caches, 'com.microsoft.VSCode')],
      chrome: [path.join(appSupport, 'Google', 'Chrome'), path.join(caches, 'Google', 'Chrome')],
      firefox: [path.join(appSupport, 'Firefox'), path.join(caches, 'Firefox')],
      brave: [
        path.join(appSupport, 'BraveSoftware', 'Brave-Browser'),
        path.join(caches, 'BraveSoftware', 'Brave-Browser'),
      ],
      discord: [path.join(appSupport, 'discord'), path.join(caches, 'com.hnc.Discord')],
      spotify: [path.join(appSupport, 'Spotify'), path.join(caches, 'com.spotify.client')],
      zen: [path.join(appSupport, 'zen'), path.join(caches, 'zen')],
    };
  }

  if (platform === 'win32') {
    const localAppData = process.env.LOCALAPPDATA || path.join(home, 'AppData', 'Local');
    const roaming = process.env.APPDATA || path.join(home, 'AppData', 'Roaming');
    return {
      vscode: [path.join(roaming, 'Code')],
      chrome: [path.join(localAppData, 'Google', 'Chrome', 'User Data')],
      firefox: [path.join(localAppData, 'Mozilla', 'Firefox', 'Profiles')],
      brave: [path.join(localAppData, 'BraveSoftware', 'Brave-Browser', 'User Data')],
      discord: [path.join(roaming, 'discord')],
      spotify: [path.join(localAppData, 'Spotify')],
      zen: [path.join(localAppData, 'zen', 'Profiles')],
    };
  }

  // Linux (Flatpak + native paths matching 04P_Kleenex)
  return {
    vscode: [path.join(home, '.var', 'app', 'com.visualstudio.code'), path.join(home, '.config', 'Code')],
    chrome: [path.join(home, '.var', 'app', 'com.google.Chrome'), path.join(home, '.config', 'google-chrome')],
    firefox: [path.join(home, '.var', 'app', 'org.mozilla.firefox'), path.join(home, '.mozilla', 'firefox')],
    brave: [
      path.join(home, '.var', 'app', 'com.brave.Browser'),
      path.join(home, '.config', 'BraveSoftware', 'Brave-Browser'),
    ],
    discord: [path.join(home, '.var', 'app', 'com.discordapp.Discord'), path.join(home, '.config', 'discord')],
    spotify: [path.join(home, '.var', 'app', 'com.spotify.Client'), path.join(home, '.config', 'spotify')],
    zen: [path.join(home, '.var', 'app', 'app.zen_browser.zen'), path.join(home, '.zen')],
  };
}

async function getDiskStats(home: string): Promise<{ total: number; avail: number; used: number }> {
  try {
    const stats = await fs.statfs(home);
    const total = stats.blocks * stats.bsize;
    const avail = stats.bavail * stats.bsize;
    return { total, avail, used: Math.max(0, total - avail) };
  } catch {
    return { total: 0, avail: 0, used: 0 };
  }
}

export async function scanCleanTargets(includeWipe: boolean): Promise<CleanerScanResult> {
  const home = os.homedir();
  const tmp = os.tmpdir();
  const platform = process.platform;
  const appBases = getAppBaseDirs(home, platform);
  const nextTargets = new Map<string, ScannedTargetEntry>();
  let itemSeq = 0;

  const addItem = (
    items: CleanerTargetItem[],
    categoryId: string,
    targetPath: string,
    label: string,
    bytes: number,
    contentsOnly: boolean,
    isWipe = false,
  ) => {
    if (bytes <= 0) return;
    const id = `${categoryId}:${++itemSeq}`;
    nextTargets.set(id, { categoryId, targetPath, contentsOnly, bytes, isWipe });
    items.push({ id, path: targetPath, label, bytes });
  };

  const categories: CleanerCategoryScan[] = [];

  // 1. General (Safe) — ported from 04P_Kleenex clean_general()
  {
    const items: CleanerTargetItem[] = [];
    const generalRoots: [string, string, boolean][] = [
      [path.join(home, '.local', 'share', 'Trash', 'files'), 'Trash files', true],
      [path.join(home, '.local', 'share', 'Trash', 'info'), 'Trash metadata', true],
      [path.join(home, '.Trash'), 'macOS Trash', true],
      [path.join(home, '.cache', 'thumbnails'), 'Thumbnails', true],
      [path.join(home, '.thumbnails'), 'Legacy thumbnails', true],
      [path.join(home, '.config', 'obsidian', 'Cache'), 'Obsidian cache', true],
      [path.join(home, '.config', 'obsidian', 'Code Cache'), 'Obsidian code cache', true],
      [path.join(home, '.config', 'obsidian', 'GPUCache'), 'Obsidian GPU cache', true],
      [path.join(home, '.local', 'share', 'PrismLauncher', 'cache'), 'Prism Launcher cache', true],
      [path.join(home, '.local', 'share', 'PrismLauncher', 'logs'), 'Prism Launcher logs', true],
    ];

    for (const [dir, label, contentsOnly] of generalRoots) {
      if (await pathExists(dir)) {
        const bytes = contentsOnly ? await getDirContentsSize(dir) : await getEntrySize(dir);
        addItem(items, 'general', dir, label, bytes, contentsOnly);
      }
    }

    // ~/.cache/* entries (excluding thumbnails already counted)
    const userCacheDir = path.join(home, '.cache');
    if (await pathExists(userCacheDir)) {
      for (const child of await expandDirChildren(userCacheDir, 'User cache')) {
        if (path.basename(child.targetPath) === 'thumbnails') continue;
        addItem(items, 'general', child.targetPath, `Cache: ${path.basename(child.targetPath)}`, child.bytes, false);
      }
    }

    // ~/.42* and ~/.zcompdump*
    try {
      for (const entry of await fs.readdir(home, { withFileTypes: true })) {
        if (entry.name.startsWith('.42') || entry.name.startsWith('.zcompdump')) {
          const full = path.join(home, entry.name);
          const bytes = await getEntrySize(full);
          addItem(items, 'general', full, `Shell/42 cache: ${entry.name}`, bytes, false);
        }
      }
    } catch {
      // Ignore
    }

    // Stray *.log / LOG.old outside ~/.config and Flatpak config/* (protects LevelDB)
    const strayLogs = await findMatchingEntries(home, {
      matchFileExt: ['.log'],
      matchExactName: ['LOG.old'],
      excludePaths: [
        path.join(home, '.config'),
        path.join(home, '.var', 'app'),
        path.join(home, 'Library', 'Application Support'),
      ],
      maxDepth: 5,
    });
    for (const logPath of strayLogs) {
      const bytes = await getEntrySize(logPath);
      addItem(items, 'general', logPath, 'Stray log file', bytes, false);
    }

    // User-owned temp entries under os.tmpdir()
    const uid = typeof process.getuid === 'function' ? process.getuid() : null;
    try {
      for (const entry of await fs.readdir(tmp, { withFileTypes: true })) {
        const full = path.join(tmp, entry.name);
        const stat = await fs.lstat(full);
        if (uid !== null && stat.uid !== uid) continue;
        const bytes = await getEntrySize(full);
        addItem(items, 'general', full, `Temp: ${entry.name}`, bytes, false);
      }
    } catch {
      // Ignore unreadable tmp entries
    }

    categories.push({
      id: 'general',
      label: 'General System & Logs',
      risk: 'safe',
      description: 'Trash, user caches, thumbnails, temp files, and stray logs (preserves app config LevelDB stores).',
      itemCount: items.length,
      totalBytes: items.reduce((s, x) => s + x.bytes, 0),
      availableOnSystem: true,
      paths: items,
    });
  }

  // 2. Python & Dev Package Caches (Safe) — ported from clean_python()
  {
    const items: CleanerTargetItem[] = [];
    const devCaches: [string, string][] = [
      [path.join(home, '.cache', 'pip'), 'pip cache'],
      [path.join(home, '.local', 'share', 'pip-cache'), 'pip user cache'],
      [path.join(home, '.cache', 'pytest'), 'pytest cache'],
      [path.join(home, '.cache', 'mypy'), 'mypy cache'],
      [path.join(home, '.cache', 'ruff'), 'Ruff cache'],
      [path.join(home, '.cache', 'uv'), 'uv cache'],
      [path.join(home, '.npm', '_cacache'), 'npm cache'],
      [path.join(home, '.yarn', 'cache'), 'Yarn cache'],
      [path.join(home, '.cache', 'pnpm'), 'pnpm cache'],
      [path.join(home, '.local', 'share', 'pnpm', 'store'), 'pnpm store cache'],
      [path.join(home, '.cargo', 'registry', 'cache'), 'Cargo registry cache'],
      [path.join(home, '.cargo', 'git', 'db'), 'Cargo git cache'],
    ];

    for (const [dir, label] of devCaches) {
      if (await pathExists(dir)) {
        const bytes = await getDirContentsSize(dir);
        addItem(items, 'python', dir, label, bytes, true);
      }
    }

    const pyJunk = await findMatchingEntries(home, {
      matchDirName: ['__pycache__', '.pytest_cache'],
      matchFileExt: ['.pyc', '.pyo'],
      excludePaths: [path.join(home, '.cache'), path.join(home, '.local')],
      maxDepth: 5,
    });
    for (const target of pyJunk) {
      if (target.includes(`${path.sep}.venv${path.sep}`)) continue;
      const bytes = await getEntrySize(target);
      addItem(items, 'python', target, path.basename(target), bytes, false);
    }

    categories.push({
      id: 'python',
      label: 'Developer & Package Caches',
      risk: 'safe',
      description: 'pip, uv, npm, pnpm, yarn, Cargo caches, __pycache__, and .pyc/.pyo (.venv untouched).',
      itemCount: items.length,
      totalBytes: items.reduce((s, x) => s + x.bytes, 0),
      availableOnSystem: true,
      paths: items,
    });
  }

  // 3. App Cache Categories (Medium) — VS Code, Chrome, Firefox, Brave, Discord, Spotify, Zen
  const appMeta: { id: string; label: string; desc: string }[] = [
    { id: 'vscode', label: 'VS Code', desc: 'Caches, logs, and Crashpad (settings, snippets, and extensions kept).' },
    { id: 'chrome', label: 'Google Chrome', desc: 'Cache, Code Cache, GPUCache, and Service Worker caches (logins/history kept).' },
    { id: 'firefox', label: 'Firefox', desc: 'cache2, startupCache, shader-cache, and thumbnails (bookmarks/logins kept).' },
    { id: 'brave', label: 'Brave Browser', desc: 'Cache, Code Cache, GPUCache, and Service Worker caches (logins/history kept).' },
    { id: 'discord', label: 'Discord', desc: 'Renderer, GPU, and Service Worker caches (session token kept).' },
    { id: 'spotify', label: 'Spotify', desc: 'Audio/renderer caches (preferences and offline cache kept).' },
    { id: 'zen', label: 'Zen Browser', desc: 'Gecko cache2, startupCache, and shader-cache (profiles/themes kept).' },
  ];

  const chromiumCacheSubdirs = [
    'Cache',
    'Code Cache',
    'GPUCache',
    'DawnWebGPUCache',
    'DawnGraphiteCache',
    'Application Cache',
    'blob_storage',
    path.join('Service Worker', 'CacheStorage'),
    path.join('Service Worker', 'ScriptCache'),
  ];

  for (const app of appMeta) {
    const items: CleanerTargetItem[] = [];
    const bases = appBases[app.id] ?? [];
    let foundBase = false;

    for (const base of bases) {
      if (!(await pathExists(base))) continue;
      foundBase = true;

      const flatpakCache = path.join(base, 'cache');
      if (base.includes('.var') && (await pathExists(flatpakCache))) {
        addItem(items, app.id, flatpakCache, 'Flatpak cache', await getDirContentsSize(flatpakCache), true);
      }

      if (app.id === 'firefox' || app.id === 'zen') {
        const geckoSubdirs = ['cache2', 'startupCache', 'shader-cache', 'thumbnails', 'OfflineCache'];
        for (const sub of geckoSubdirs) {
          const direct = path.join(base, sub);
          if (await pathExists(direct)) {
            addItem(items, app.id, direct, sub, await getDirContentsSize(direct), true);
          }
        }
      } else {
        const extraConfigRoots = [
          base,
          path.join(base, 'config', 'Code'),
          path.join(base, 'config', 'google-chrome'),
          path.join(base, 'config', 'BraveSoftware', 'Brave-Browser'),
          path.join(base, 'config', 'discord'),
          path.join(base, 'config', 'spotify'),
        ];

        for (const root of extraConfigRoots) {
          if (!(await pathExists(root))) continue;
          const candidateDirs = [
            ...chromiumCacheSubdirs,
            'CachedData',
            'CachedProfilesData',
            'logs',
            'Crashpad',
            'Crash Reports',
            'ShaderCache',
            'GrShaderCache',
          ];
          for (const sub of candidateDirs) {
            const full = path.join(root, sub);
            if (await pathExists(full)) {
              addItem(items, app.id, full, sub, await getDirContentsSize(full), true);
            }
          }
          // Check Default and Profile* folders
          try {
            for (const entry of await fs.readdir(root, { withFileTypes: true })) {
              if (entry.isDirectory() && (entry.name === 'Default' || entry.name.startsWith('Profile'))) {
                const profileDir = path.join(root, entry.name);
                for (const sub of chromiumCacheSubdirs) {
                  const full = path.join(profileDir, sub);
                  if (await pathExists(full)) {
                    addItem(items, app.id, full, `${entry.name}/${sub}`, await getDirContentsSize(full), true);
                  }
                }
              }
            }
          } catch {
            // Ignore
          }
        }
      }
    }

    categories.push({
      id: app.id,
      label: app.label,
      risk: 'medium',
      description: app.desc,
      itemCount: items.length,
      totalBytes: items.reduce((s, x) => s + x.bytes, 0),
      availableOnSystem: foundBase,
      paths: items,
    });
  }

  // 4. Wipe Mode (Opt-In Dangerous Full Data Wipe)
  if (includeWipe) {
    for (const app of appMeta) {
      const items: CleanerTargetItem[] = [];
      const bases = appBases[app.id] ?? [];
      let foundBase = false;
      for (const base of bases) {
        if (await pathExists(base)) {
          foundBase = true;
          addItem(items, `wipe-${app.id}`, base, `Full profile directory (${base})`, await getEntrySize(base), false, true);
        }
      }
      categories.push({
        id: `wipe-${app.id}`,
        label: `Wipe ${app.label}`,
        risk: 'wipe',
        description: `Removes entire local profile data for ${app.label}, including logins, history, and settings.`,
        itemCount: items.length,
        totalBytes: items.reduce((s, x) => s + x.bytes, 0),
        availableOnSystem: foundBase,
        paths: items,
      });
    }
  }

  lastScannedTargets = nextTargets;
  const disk = await getDiskStats(home);
  const totalReclaimableBytes = categories
    .filter((c) => c.risk !== 'wipe')
    .reduce((sum, c) => sum + c.totalBytes, 0);

  return {
    scannedAt: Date.now(),
    platform,
    availableBytes: disk.avail,
    totalDiskBytes: disk.total,
    usedDiskBytes: disk.used,
    totalReclaimableBytes,
    categories,
  };
}

export async function executeCleanTargets(req: CleanerExecuteRequest): Promise<CleanerExecuteResult> {
  if (!req.confirmed) {
    throw new Error('Explicit user confirmation is required before deleting any files.');
  }

  const home = path.resolve(os.homedir());
  const tmp = path.resolve(os.tmpdir());
  const allowedCategories = new Set(req.categoryIds);
  const allowedWipes = new Set(req.wipeAppIds.map((id) => (id.startsWith('wipe-') ? id : `wipe-${id}`)));

  let freedBytes = 0;
  let deletedCount = 0;
  const errors: string[] = [];

  for (const [, target] of lastScannedTargets) {
    const selected = target.isWipe
      ? allowedWipes.has(target.categoryId)
      : allowedCategories.has(target.categoryId);

    if (!selected) continue;

    // Confine deletion strictly inside home or tmp
    const resolved = path.resolve(target.targetPath);
    const inHome = resolved.startsWith(home + path.sep);
    const inTmp = resolved.startsWith(tmp + path.sep);
    if (!inHome && !inTmp) {
      errors.push(`Blocked unsafe path outside user directories: ${resolved}`);
      continue;
    }

    try {
      if (target.contentsOnly) {
        const children = await fs.readdir(resolved);
        for (const child of children) {
          await fs.rm(path.join(resolved, child), { recursive: true, force: true });
        }
      } else {
        await fs.rm(resolved, { recursive: true, force: true });
      }
      freedBytes += target.bytes;
      deletedCount += 1;
    } catch (err) {
      errors.push(`${resolved}: ${err instanceof Error ? err.message : 'Delete failed'}`);
    }
  }

  return { freedBytes, deletedCount, errors };
}
