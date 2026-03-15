/**
 * 報酬 API 共通型（02-design 報酬分配コンポーネント）
 */

export interface CuratorRewardBreakdown {
  curator: string;
  vote: string;
  base_reward: string; // wei string
  heretic_bonus: string;
  total_reward: string;
}

export interface RewardDistribution {
  curator_rewards: string;
  submitter_reward: string;
}

export type RewardsStatus = 'pending_distribution' | 'distributed' | 'failed';

export interface RewardsResponse {
  proposal_id: string;
  total_reward_pool: string; // wei string
  distribution: RewardDistribution;
  curator_breakdown: CuratorRewardBreakdown[];
  status: RewardsStatus;
}
