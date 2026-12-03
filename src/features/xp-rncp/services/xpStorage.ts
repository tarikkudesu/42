import type { FortyTwoCursusSnapshot } from '../../../shared/ipc/channels';
import type { LocalXpWorkspaceState, PlanMap } from '../types';

const XP_STATE_KEY = '42_workspace_xp_state_v2';

const DEFAULT_XP_STATE: LocalXpWorkspaceState = {
  manualLevel: 0,
  manualEvents: 0,
  validatedProjects: {},
  planned: {},
  plannedOrder: [],
  selectedTitleIndex: 0,
};

function sanitizePlannedOrder(planned: PlanMap, order?: unknown): number[] {
  const validIds = new Set(Object.keys(planned).map(Number));
  const next: number[] = [];
  if (Array.isArray(order)) {
    for (const rawId of order) {
      const id = Number(rawId);
      if (validIds.has(id) && !next.includes(id)) {
        next.push(id);
      }
    }
  }
  for (const id of validIds) {
    if (!next.includes(id)) {
      next.push(id);
    }
  }
  return next;
}

export function loadXpWorkspaceState(): LocalXpWorkspaceState {
  try {
    const raw = window.localStorage.getItem(XP_STATE_KEY);
    if (!raw) return DEFAULT_XP_STATE;
    const parsed = JSON.parse(raw) as Partial<LocalXpWorkspaceState>;
    const planned = parsed.planned ?? DEFAULT_XP_STATE.planned;
    return {
      manualLevel:
        typeof parsed.manualLevel === 'number' ? parsed.manualLevel : DEFAULT_XP_STATE.manualLevel,
      manualEvents:
        typeof parsed.manualEvents === 'number'
          ? parsed.manualEvents
          : DEFAULT_XP_STATE.manualEvents,
      validatedProjects: parsed.validatedProjects ?? DEFAULT_XP_STATE.validatedProjects,
      planned,
      plannedOrder: sanitizePlannedOrder(planned, parsed.plannedOrder),
      selectedTitleIndex:
        typeof parsed.selectedTitleIndex === 'number' ? parsed.selectedTitleIndex : 0,
    };
  } catch {
    return DEFAULT_XP_STATE;
  }
}

export function saveXpWorkspaceState(state: LocalXpWorkspaceState): void {
  try {
    window.localStorage.setItem(XP_STATE_KEY, JSON.stringify(state));
  } catch {
    // Ignore quota errors
  }
}

export function buildEffectiveCursus(
  remoteCursus: FortyTwoCursusSnapshot | null,
  local: LocalXpWorkspaceState,
): FortyTwoCursusSnapshot {
  if (remoteCursus) {
    return remoteCursus;
  }
  return {
    id: 21,
    name: '42cursus',
    slug: '42cursus',
    level: local.manualLevel,
    events: local.manualEvents,
    projects: local.validatedProjects,
  };
}
