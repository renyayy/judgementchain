/**
 * 提案 API 共通型（02-design 提案管理コンポーネント）
 */

export type ProposalStatus =
  | 'awaiting_ai_analysis'
  | 'voting_ready'
  | 'voting_active'
  | 'consensus_reached';

export interface ProposalSubmitBody {
  url: string;
  staking_amount: string; // wei string
  metadata?: {
    submitter_reason?: string;
    category?: string;
    [key: string]: unknown;
  };
}

export interface ProposalResponse {
  proposal_id: string;
  url: string;
  status: ProposalStatus;
  staking_amount: string;
  submitted_at: string; // ISO8601
  tx_hash?: string;
}

export interface DataSources {
  ssl?: string;
  whois?: string;
  server?: string;
  ids?: string;
}

export interface ProfilingReportSummary {
  ipfs_hash?: string;
  risk_score: number;
  anomalies: string[];
  data_sources?: DataSources;
}

export interface VotingRoundSummary {
  start_time: string; // ISO8601
  end_time: string; // ISO8601
  status: 'pending' | 'active' | 'ended';
}

export interface ProposalDetailResponse extends ProposalResponse {
  profiling_report?: ProfilingReportSummary;
  voting_round?: VotingRoundSummary;
}
