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
