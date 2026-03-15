/**
 * Proposal submission constants (design: 02-design.md, requirement 2).
 */
/** Minimum staking amount in wei (e.g. 1 token with 18 decimals). */
export const MIN_STAKING_AMOUNT_WEI = BigInt('1000000000000000000');

/** Redis key prefix for proposal data (proposal:{id} -> hash). */
export const PROPOSAL_KEY_PREFIX = 'proposal:';

/** Redis key for set of all proposal IDs (for listing / uniqueness). */
export const PROPOSAL_IDS_SET = 'proposals:ids';
