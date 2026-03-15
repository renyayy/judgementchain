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
