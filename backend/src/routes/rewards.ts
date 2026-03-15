import { Router, Request, Response, NextFunction } from "express";
import { prisma } from "../lib/db.js";
import { proposalNotFound } from "../lib/errors.js";
import { ensureRewardsCalculated } from "../services/rewards.js";
import { TOTAL_REWARD_POOL, SUBMITTER_REWARD_RATIO } from "../lib/constants.js";
import { validateProposalIdParam } from "../middleware/validate.js";

const router = Router();

/** 3.5.1 GET /api/proposals/:id/rewards - 報酬計算（proposals にネストしてマウント） */
export async function getProposalRewards(req: Request, res: Response, next: NextFunction) {
  try {
    const { id } = req.params;
    const proposal = await prisma.proposal.findFirst({
      where: { id } as { id: string },
      include: { rewards: true },
    }) ?? await prisma.proposal.findFirst({
      where: { blockchainId: id },
      include: { rewards: true },
    });
    if (!proposal) return next(proposalNotFound());
    if (proposal.classification !== "whitelist" && proposal.classification !== "blacklist") {
      return res.json({
        proposal_id: proposal.blockchainId,
        total_reward_pool: "0",
        distribution: { curator_rewards: "0", submitter_reward: "0" },
        message: "inconclusive のため報酬なし",
      });
    }
    await ensureRewardsCalculated(proposal.id);
    const updated = await prisma.proposal.findUnique({
      where: { id: proposal.id },
      include: { rewards: true },
    })!;
    const curatorTotal = updated!.rewards
      .filter((r) => r.rewardType === "curator")
      .reduce((a, r) => a + r.rewardAmount, 0n);
    const submitterTotal = updated!.rewards
      .filter((r) => r.rewardType === "submitter")
      .reduce((a, r) => a + r.rewardAmount, 0n);
    res.json({
      proposal_id: updated!.blockchainId,
      total_reward_pool: TOTAL_REWARD_POOL.toString(),
      distribution: {
        curator_rewards: curatorTotal.toString(),
        submitter_reward: submitterTotal.toString(),
      },
    });
  } catch (e) {
    next(e);
  }
}

export default router;
