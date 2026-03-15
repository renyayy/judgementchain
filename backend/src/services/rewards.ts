import { prisma } from "../lib/db.js";
import {
  TOTAL_REWARD_POOL,
  SUBMITTER_REWARD_RATIO,
} from "../lib/constants.js";

export async function ensureRewardsCalculated(proposalId: string): Promise<boolean> {
  const proposal = await prisma.proposal.findUnique({
    where: { id: proposalId },
    include: { votes: true, rewards: true },
  });
  if (!proposal || (proposal.status !== "consensus_reached" && proposal.status !== "finalized")) {
    return false;
  }
  if (proposal.classification !== "whitelist" && proposal.classification !== "blacklist") {
    return false;
  }
  if (proposal.rewards.length > 0) {
    return true;
  }
  const correctVoters = proposal.votes.filter((v) => v.vote === proposal.classification);
  const curatorShare = TOTAL_REWARD_POOL * BigInt(Math.floor((1 - SUBMITTER_REWARD_RATIO) * 1000)) / 1000n;
  const submitterShare = TOTAL_REWARD_POOL - curatorShare;
  const curatorCount = correctVoters.length;
  const perCurator = curatorCount > 0 ? curatorShare / BigInt(curatorCount) : 0n;
  const rewards: Array<{ recipientAddress: string; rewardAmount: bigint; rewardType: string }> = [];
  for (const v of correctVoters) {
    rewards.push({
      recipientAddress: v.voterAddress,
      rewardAmount: perCurator,
      rewardType: "curator",
    });
  }
  rewards.push({
    recipientAddress: proposal.submitterAddress,
    rewardAmount: submitterShare,
    rewardType: "submitter",
  });
  await prisma.reward.createMany({
    data: rewards.map((r) => ({
      proposalId: proposal.id,
      recipientAddress: r.recipientAddress,
      rewardAmount: r.rewardAmount,
      rewardType: r.rewardType,
    })),
  });
  return true;
}
