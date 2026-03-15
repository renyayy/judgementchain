import { verifyMessage } from "ethers";

/** 投票用メッセージ（EIP-191 用）。フロントと形式を統一すること */
export function buildVoteMessage(proposalId: string, vote: string, timestamp: string): string {
  return `Sentinel Curator DAO Vote\nproposal_id: ${proposalId}\nvote: ${vote}\ntimestamp: ${timestamp}`;
}

export function verifyVoteSignature(
  message: string,
  signature: string,
  expectedAddress: string
): boolean {
  try {
    const recovered = verifyMessage(message, signature);
    return recovered.toLowerCase() === expectedAddress.toLowerCase();
  } catch {
    return false;
  }
}
