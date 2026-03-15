/**
 * Body for POST /api/v1/proposals (design: 02-design.md).
 */
export class CreateProposalDto {
  /** URL to propose for whitelist/blacklist. */
  url!: string;
  /** Staking amount in wei (string to avoid precision loss). */
  staking_amount!: string;
  /** Optional metadata (submitter_reason, category, etc.). */
  metadata?: {
    submitter_reason?: string;
    category?: string;
    [key: string]: unknown;
  };
}
