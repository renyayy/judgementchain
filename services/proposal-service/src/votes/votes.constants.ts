/**
 * Voting Redis keys (02-design: voting:round:{id}, voting:votes:{id}).
 */
export const VOTING_VOTES_SET_PREFIX = 'voting:votes:';
/** Per-vote record: vote:record:{proposal_id}:{voter_address} -> hash */
export const VOTE_RECORD_KEY_PREFIX = 'vote:record:';

export const VALID_VOTES = ['whitelist', 'blacklist', 'abstain'] as const;

/**
 * Consensus thresholds (02-design, task S7, requirement 15).
 * - Whitelist: > 50% of total votes (simple majority).
 * - Blacklist: > 66% of total votes (2/3+ to minimize false positives).
 */
export const WHITELIST_CONSENSUS_THRESHOLD = 0.5;
export const BLACKLIST_CONSENSUS_THRESHOLD = 2 / 3;
