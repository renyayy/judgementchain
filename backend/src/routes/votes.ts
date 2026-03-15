import { Router, Request, Response, NextFunction } from "express";
import { randomUUID } from "node:crypto";
import { prisma } from "../lib/db.js";
import { invalidSignature, proposalNotFound, voteConflict, AppError } from "../lib/errors.js";
import { buildVoteMessage, verifyVoteSignature } from "../lib/signature.js";
import { tryFinalizeVotingRound } from "../services/consensus.js";
import { validateCreateVote, validateProposalIdParam } from "../middleware/validate.js";

const router = Router();

/** 3.3.1 POST /api/votes - 投票記録 */
router.post("/", validateCreateVote, async (req: Request, res: Response, next: NextFunction) => {
  try {
    const { proposal_id, vote, signature, voter_address, timestamp } = req.body as {
      proposal_id: string;
      vote: "whitelist" | "blacklist" | "abstain";
      signature: string;
      voter_address: string;
      timestamp?: string;
    };
    const proposal = await prisma.proposal.findFirst({
      where: { id: proposal_id } as { id: string },
    }) ?? await prisma.proposal.findFirst({
      where: { blockchainId: proposal_id },
    });
    if (!proposal) return next(proposalNotFound());
    if (proposal.status !== "voting_active") {
      return next(new AppError(400, "VALIDATION_ERROR", "この提案は投票受付中ではありません"));
    }
    if (proposal.votingRoundEndAt && new Date() > proposal.votingRoundEndAt) {
      return next(new AppError(400, "VALIDATION_ERROR", "投票期間は終了しています"));
    }
    const ts = timestamp ?? new Date().toISOString();
    const message = buildVoteMessage(proposal_id, vote, ts);
    if (!verifyVoteSignature(message, signature, voter_address)) {
      return next(invalidSignature());
    }
    const existing = await prisma.vote.findUnique({
      where: {
        proposalId_voterAddress: {
          proposalId: proposal.id,
          voterAddress: voter_address,
        },
      },
    });
    if (existing) return next(voteConflict());
    const voteId = randomUUID();
    const blockchainVoteId = "0x" + randomUUID().replace(/-/g, "").padStart(64, "0").slice(0, 64);
    const votedAt = new Date();
    await prisma.vote.create({
      data: {
        id: voteId,
        blockchainId: blockchainVoteId,
        proposalId: proposal.id,
        voterAddress: voter_address,
        vote,
        votedAt,
      },
    });
    await tryFinalizeVotingRound(proposal.id);
    res.status(201).json({
      vote_id: blockchainVoteId,
      proposal_id: proposal.blockchainId,
      timestamp: votedAt.toISOString(),
    });
  } catch (e) {
    next(e);
  }
});

/** 3.3.2 GET /api/proposals/:id/votes - 投票一覧（proposals ルーターにマウントする想定） */
export async function getProposalVotes(req: Request, res: Response, next: NextFunction) {
  try {
    const { id } = req.params;
    const proposal = await prisma.proposal.findFirst({
      where: { id } as { id: string },
      include: { votes: true },
    }) ?? await prisma.proposal.findFirst({
      where: { blockchainId: id },
      include: { votes: true },
    });
    if (!proposal) return next(proposalNotFound());
    const whitelist = proposal.votes.filter((v) => v.vote === "whitelist").length;
    const blacklist = proposal.votes.filter((v) => v.vote === "blacklist").length;
    const abstain = proposal.votes.filter((v) => v.vote === "abstain").length;
    const { computeConsensus } = await import("../services/consensus.js");
    const consensus = computeConsensus(whitelist, blacklist, abstain);
    const result =
      proposal.status === "voting_active" && proposal.votingRoundEndAt && new Date() < proposal.votingRoundEndAt
        ? { result: "pending" as const, confidence: 0 }
        : { result: consensus.classification, confidence: consensus.confidence };
    res.json({
      proposal_id: proposal.blockchainId,
      total_votes: proposal.votes.length,
      vote_distribution: { whitelist, blacklist, abstain },
      consensus: result,
    });
  } catch (e) {
    next(e);
  }
}

export default router;
