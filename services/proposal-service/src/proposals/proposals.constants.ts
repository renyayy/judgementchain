/**
 * Proposal submission constants (design: 02-design.md, requirement 2).
 */
/** Minimum staking amount in wei (e.g. 1 token with 18 decimals). */
export const MIN_STAKING_AMOUNT_WEI = BigInt('1000000000000000000');

/** Redis key prefix for proposal data (proposal:{id} -> hash). */
export const PROPOSAL_KEY_PREFIX = 'proposal:';

/** Redis key for set of all proposal IDs (for listing / uniqueness). */
export const PROPOSAL_IDS_SET = 'proposals:ids';

/** Redis key for profiling report by proposal (profiling:report:{id} -> hash). S4 / ai-oracle. */
export const PROFILING_REPORT_KEY_PREFIX = 'profiling:report:';

/** Redis key for voting round by proposal (voting:round:{id} -> hash). 02-design Redis schema. */
export const VOTING_ROUND_KEY_PREFIX = 'voting:round:';

/** Allowed proposal status transitions (02-design state machine, task S5). */
export const PROPOSAL_STATUS_TRANSITIONS: Record<string, string[]> = {
  awaiting_ai_analysis: ['voting_ready'],
  voting_ready: ['voting_active'],
  voting_active: ['consensus_reached'],
  consensus_reached: [], // terminal
};

/** Default voting period: 24 hours (ms). */
export const DEFAULT_VOTING_DURATION_MS = 24 * 60 * 60 * 1000;
