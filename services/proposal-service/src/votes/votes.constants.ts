/**
 * Voting Redis keys (02-design: voting:round:{id}, voting:votes:{id}).
 */
export const VOTING_VOTES_SET_PREFIX = 'voting:votes:';
/** Per-vote record: vote:record:{proposal_id}:{voter_address} -> hash */
export const VOTE_RECORD_KEY_PREFIX = 'vote:record:';

export const VALID_VOTES = ['whitelist', 'blacklist', 'abstain'] as const;
