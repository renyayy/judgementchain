/**
 * 投票 API 共通型（02-design 投票エンジンコンポーネント）
 */

export type VoteChoice = 'whitelist' | 'blacklist' | 'abstain';

export interface VoteSubmitBody {
  proposal_id: string;
  vote: VoteChoice;
  signature: string;
}

export interface VoteResponse {
  vote_id: string;
  proposal_id: string;
  voter: string;
  vote: VoteChoice;
  timestamp: string; // ISO8601
  tx_hash?: string;
}

export interface VoteDistribution {
  whitelist: number;
  blacklist: number;
  abstain: number;
}

export interface Consensus {
  result: VoteChoice | 'inconclusive';
  confidence: number;
  threshold_met: boolean;
}

export interface VotingRoundInfo {
  start_time: string;
  end_time: string;
  status: 'pending' | 'active' | 'ended';
  time_remaining_seconds?: number;
}

export interface ProposalVotesResponse {
  proposal_id: string;
  total_votes: number;
  vote_distribution: VoteDistribution;
  consensus: Consensus;
  voting_round: VotingRoundInfo;
}
