import { Router, Request, Response, NextFunction } from "express";
import { randomUUID } from "node:crypto";
import { prisma } from "../lib/db.js";
import { MIN_STAKING_AMOUNT, VOTING_ROUND_DURATION_MS } from "../lib/constants.js";
import {
  insufficientStaking,
  proposalNotFound,
  invalidUrl,
} from "../lib/errors.js";
import { runProfiling } from "../services/profiling.js";
import { validateCreateProposal, validateProposalIdParam } from "../middleware/validate.js";

const router = Router();

/** 3.1.1 POST /api/proposals - 提案作成 */
router.post("/", validateCreateProposal, async (req: Request, res: Response, next: NextFunction) => {
  try {
    const { url, staking_amount, submitter_address } = req.body as {
      url: string;
      staking_amount: string;
      submitter_address?: string;
    };
    const amount = BigInt(staking_amount);
    if (amount < MIN_STAKING_AMOUNT) {
      return next(
        insufficientStaking(MIN_STAKING_AMOUNT.toString(), staking_amount)
      );
    }
    try {
      new URL(url);
    } catch {
      return next(invalidUrl());
    }
    const id = randomUUID();
    const blockchainId = "0x" + randomUUID().replace(/-/g, "").padStart(64, "0").slice(0, 64);
    const submittedAt = new Date();
    const proposal = await prisma.proposal.create({
      data: {
        id,
        blockchainId,
        url,
        submitterAddress: submitter_address ?? "0x0000000000000000000000000000000000000000",
        stakingAmount: amount,
        status: "awaiting_profiling",
        submittedAt,
      },
    });
    setImmediate(() => {
      completeProfilingForProposal(proposal.id).catch((err) =>
        console.error("Profiling failed for proposal", proposal.id, err)
      );
    });
    res.status(201).json({
      proposal_id: proposal.blockchainId,
      url: proposal.url,
      status: proposal.status,
      submitted_at: proposal.submittedAt.toISOString(),
    });
  } catch (e) {
    next(e);
  }
});

/** 3.1.2 GET /api/proposals/:id - 提案取得 (id は UUID または blockchain_id) */
router.get("/:id", validateProposalIdParam, async (req: Request, res: Response, next: NextFunction) => {
  try {
    const { id } = req.params;
    const proposal = await prisma.proposal.findFirst({
      where: { id } as { id: string },
      include: { votes: true },
    });
    const byBlockchain = await prisma.proposal.findFirst({
      where: { blockchainId: id },
      include: { votes: true },
    });
    const p = proposal ?? byBlockchain;
    if (!p) return next(proposalNotFound());
    const report = p.profilingReport as Record<string, unknown> | null;
    const body: Record<string, unknown> = {
      proposal_id: p.blockchainId,
      url: p.url,
      status: p.status,
      submitter_address: p.submitterAddress,
      staking_amount: p.stakingAmount.toString(),
      submitted_at: p.submittedAt.toISOString(),
      finalized_at: p.finalizedAt?.toISOString() ?? null,
      classification: p.classification,
    };
    if (["voting_active", "consensus_reached", "finalized"].includes(p.status)) {
      if (report) {
        body.profiling_report = {
          risk_score: p.riskScore ?? report.risk_score,
          ssl_valid: (report.ssl_data as { chain_valid?: boolean })?.chain_valid,
          domain_age_days: (report.whois_data as { domain_age_days?: number })?.domain_age_days,
        };
      }
      if (p.votingRoundStartAt && p.votingRoundEndAt) {
        body.voting_round = {
          start_time: p.votingRoundStartAt.toISOString(),
          end_time: p.votingRoundEndAt.toISOString(),
        };
      }
    }
    res.json(body);
  } catch (e) {
    next(e);
  }
});

/** 3.1.3 GET /api/proposals - 提案一覧 */
router.get("/", async (req: Request, res: Response, next: NextFunction) => {
  try {
    const status = (req.query.status as string) || undefined;
    const page = Math.max(1, Number(req.query.page) || 1);
    const limit = Math.min(100, Math.max(1, Number(req.query.limit) || 20));
    const skip = (page - 1) * limit;
    const [list, total] = await Promise.all([
      prisma.proposal.findMany({
        where: status ? { status } : undefined,
        orderBy: [{ status: "asc" }, { submittedAt: "desc" }],
        skip,
        take: limit,
        select: {
          id: true,
          blockchainId: true,
          url: true,
          status: true,
          submittedAt: true,
          riskScore: true,
        },
      }),
      prisma.proposal.count({ where: status ? { status } : undefined }),
    ]);
    res.json({
      data: list.map((p) => ({
        id: p.id,
        proposal_id: p.blockchainId,
        url: p.url,
        status: p.status,
        submitted_at: p.submittedAt.toISOString(),
        risk_score: p.riskScore,
      })),
      page,
      limit,
      total,
    });
  } catch (e) {
    next(e);
  }
});

/** 提案をプロファイリング完了→voting_active に更新（バッチ or 手動用） */
export async function completeProfilingForProposal(proposalId: string): Promise<void> {
  const p = await prisma.proposal.findUnique({
    where: { id: proposalId },
  });
  if (!p || p.status !== "awaiting_profiling") return;
  const report = await runProfiling(p.url);
  const start = new Date();
  const end = new Date(start.getTime() + VOTING_ROUND_DURATION_MS);
  await prisma.proposal.update({
    where: { id: proposalId },
    data: {
      status: "voting_active",
      riskScore: report.risk_score,
      profilingReport: report as unknown as object,
      votingRoundStartAt: start,
      votingRoundEndAt: end,
    },
  });
}

export default router;
