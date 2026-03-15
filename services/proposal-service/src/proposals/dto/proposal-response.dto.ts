/**
 * Response for POST /api/v1/proposals (design: 02-design.md).
 */
export interface ProposalResponseDto {
  proposal_id: string;
  url: string;
  status: 'awaiting_ai_analysis';
  staking_amount: string;
  submitted_at: string;
  tx_hash: string | null;
}

export type ProposalStatusDto =
  | 'awaiting_ai_analysis'
  | 'voting_ready'
  | 'voting_active'
  | 'consensus_reached';

/** Profiling report summary (GET /api/v1/proposals/:id, 02-design). */
export interface ProfilingReportSummaryDto {
  ipfs_hash: string;
  risk_score: number;
  anomalies: string[];
  data_sources?: {
    ssl?: string;
    whois?: string;
    server?: string;
    ids?: string;
  };
}

/** Voting round summary (GET /api/v1/proposals/:id, 02-design). */
export interface VotingRoundSummaryDto {
  start_time: string;
  end_time: string;
  status: 'pending' | 'active' | 'ended';
}

/** Classification after consensus (02-design, task S5). */
export type ProposalClassificationDto = 'whitelist' | 'blacklist' | 'inconclusive';

/**
 * Response for GET /api/v1/proposals/:id (task S4, 02-design).
 */
export interface ProposalDetailResponseDto extends Omit<ProposalResponseDto, 'status'> {
  status: ProposalStatusDto;
  classification?: ProposalClassificationDto;
  finalized_at?: string;
  profiling_report?: ProfilingReportSummaryDto;
  voting_round?: VotingRoundSummaryDto;
}
