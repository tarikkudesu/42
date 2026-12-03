import { getAppBridge } from '../../../shared/services/bridge';
import type { CleanerExecuteRequest, CleanerExecuteResult, CleanerScanResult } from '../../../shared/ipc/channels';

export async function scanCleanTargets(includeWipe: boolean): Promise<CleanerScanResult> {
  return getAppBridge().scanCleaner(includeWipe);
}

export async function executeCleanTargets(req: CleanerExecuteRequest): Promise<CleanerExecuteResult> {
  if (!req.confirmed) {
    throw new Error('Destructive action requires explicit confirmation.');
  }
  return getAppBridge().executeCleaner(req);
}
