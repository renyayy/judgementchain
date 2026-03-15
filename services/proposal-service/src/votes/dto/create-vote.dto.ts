import type { VoteChoice } from '@judgementchain/types';

/**
 * Body for POST /api/v1/votes (02-design).
 * voter: Phase 1 ではリクエストで必須。将来は署名から復元予定。
 */
export class CreateVoteDto {
  proposal_id!: string;
  vote!: VoteChoice;
  signature!: string;
  voter!: string;
}
