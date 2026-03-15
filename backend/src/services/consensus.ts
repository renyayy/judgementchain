import { prisma } from "../lib/db.js";
import { MIN_QUORUM, WHITELIST_MAJORITY, BLACKLIST_SUPERMAJORITY } from "../lib/constants.js";

export type Classification = "whitelist" | "blacklist" | "inconclusive";

export function computeConsensus(
  whitelistCount: number,
  blacklistCount: number,
  abstainCount: number
): { classification: Classification; confidence: number } {
  const effective = whitelistCount + blacklistCount;
  if (effective < MIN_QUORUM) {
    return { classification: "inconclusive", confidence: 0 };
  }
  const whitelistRatio = whitelistCount / effective;
  const blacklistRatio = blacklistCount / effective;
  if (whitelistRatio > WHITELIST_MAJORITY) {
    return { classification: "whitelist", confidence: whitelistRatio };
  }
  if (blacklistRatio > BLACKLIST_SUPERMAJORITY) {
    return { classification: "blacklist", confidence: blacklistRatio };
  }
  return { classification: "inconclusive", confidence: 0 };
}

function getDomainFromUrl(url: string): string {
  try {
    return new URL(url).hostname;
  } catch {
    return url;
  }
}

export async function tryFinalizeVotingRound(proposalId: string): Promise<boolean> {
  const proposal = await prisma.proposal.findUnique({
    where: { id: proposalId },
    include: { votes: true },
  });
  if (!proposal || proposal.status !== "voting_active" || !proposal.votingRoundEndAt) {
    return false;
  }
  if (new Date() < proposal.votingRoundEndAt) {
    return false;
  }
  const whitelistCount = proposal.votes.filter((v) => v.vote === "whitelist").length;
  const blacklistCount = proposal.votes.filter((v) => v.vote === "blacklist").length;
  const abstainCount = proposal.votes.filter((v) => v.vote === "abstain").length;
  const { classification } = computeConsensus(whitelistCount, blacklistCount, abstainCount);
  const now = new Date();
  const domain = getDomainFromUrl(proposal.url);
  const voteCount = proposal.votes.length;
  const newStatus =
    classification === "inconclusive" ? "inconclusive" : "finalized";

  if (classification === "whitelist") {
    await prisma.whitelist.upsert({
      where: { url: proposal.url },
      create: {
        url: proposal.url,
        domain,
        classificationDate: now,
        trustScore: 100 - (proposal.riskScore ?? 50),
        voteCount,
      },
      update: {
        classificationDate: now,
        trustScore: 100 - (proposal.riskScore ?? 50),
        voteCount,
      },
    });
  } else if (classification === "blacklist") {
    await prisma.blacklist.upsert({
      where: { url: proposal.url },
      create: {
        url: proposal.url,
        domain,
        classificationDate: now,
        riskScore: proposal.riskScore ?? 50,
        voteCount,
      },
      update: {
        classificationDate: now,
        riskScore: proposal.riskScore ?? 50,
        voteCount,
      },
    });
  }

  await prisma.proposal.update({
    where: { id: proposalId },
    data: {
      status: newStatus,
      classification,
      finalizedAt: classification !== "inconclusive" ? now : null,
    },
  });
  return true;
}
