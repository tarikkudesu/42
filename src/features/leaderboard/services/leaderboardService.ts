import type { LeaderboardQuery, LeaderboardResponse } from '../../../shared/ipc/channels';
import { getAppBridge } from '../../../shared/services/bridge';

export async function fetchLeaderboardData(query: LeaderboardQuery): Promise<LeaderboardResponse> {
  return getAppBridge().fetchLeaderboard(query);
}
