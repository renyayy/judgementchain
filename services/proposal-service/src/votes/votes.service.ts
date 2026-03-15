import { randomBytes } from 'crypto';
import {
  Inject,
  Injectable,
  BadRequestException,
  NotFoundException,
  ConflictException,
} from '@nestjs/common';
import Redis from 'ioredis';
import { REDIS_CLIENT } from '../redis/redis.module';
import {
  VOTING_VOTES_SET_PREFIX,
  VOTE_RECORD_KEY_PREFIX,
  VALID_VOTES,
  WHITELIST_CONSENSUS_THRESHOLD,
  BLACKLIST_CONSENSUS_THRESHOLD,
} from './votes.constants';
import {
  PROPOSAL_KEY_PREFIX,
  VOTING_ROUND_KEY_PREFIX,
} from '../proposals/proposals.constants';
import type { VoteChoice } from '@judgementchain/types';
import type {
  VoteResponse,
  ProposalVotesResponse,
  VoteDistribution,
  Consensus,
  VotingRoundInfo,
} from '@judgementchain/types';

function voteRecordKey(proposalId: string, voter: string): string {
  return `${VOTE_RECORD_KEY_PREFIX}${proposalId}:${voter}`;
}

@Injectable()
export class VotesService {
  constructor(@Inject(REDIS_CLIENT) private readonly redis: Redis) {}

  /**
   * Submit a vote (POST /api/v1/votes). Validates proposal exists and is in voting period,
   * prevents duplicate vote, stores vote and returns response.
   */
  async submit(
    proposalId: string,
    vote: VoteChoice,
    signature: string,
    voter: string,
  ): Promise<VoteResponse> {
    const id = (proposalId || '').trim();
    if (!id) {
      throw new BadRequestException({
        error: {
          code: 'INVALID_INPUT',
          message: 'proposal_id は必須です',
          details: { field: 'proposal_id' },
          timestamp: new Date().toISOString(),
        },
      });
    }
    if (!VALID_VOTES.includes(vote)) {
      throw new BadRequestException({
        error: {
          code: 'INVALID_VOTE',
          message: 'vote は whitelist, blacklist, abstain のいずれかです',
          details: { vote },
          timestamp: new Date().toISOString(),
        },
      });
    }
    const addr = (voter || '').trim();
    if (!addr) {
      throw new BadRequestException({
        error: {
          code: 'INVALID_INPUT',
          message: 'voter（投票者アドレス）は必須です',
          details: { field: 'voter' },
          timestamp: new Date().toISOString(),
        },
      });
    }

    const proposalKey = PROPOSAL_KEY_PREFIX + id;
    const exists = await this.redis.exists(proposalKey);
    if (!exists) {
      throw new NotFoundException({
        error: {
          code: 'PROPOSAL_NOT_FOUND',
          message: '提案が見つかりません',
          details: { proposal_id: id },
          timestamp: new Date().toISOString(),
        },
      });
    }

    const roundKey = VOTING_ROUND_KEY_PREFIX + id;
    const round = await this.redis.hgetall(roundKey);
    const roundStatus = round?.status ?? 'pending';
    if (roundStatus !== 'active' && roundStatus !== 'voting_active') {
      throw new BadRequestException({
        error: {
          code: 'VOTING_NOT_ACTIVE',
          message: 'この提案は投票受付中ではありません',
          details: { proposal_id: id, status: roundStatus },
          timestamp: new Date().toISOString(),
        },
      });
    }

    const votesSet = VOTING_VOTES_SET_PREFIX + id;
    const already = await this.redis.sismember(votesSet, addr);
    if (already) {
      throw new ConflictException({
        error: {
          code: 'ALREADY_VOTED',
          message: 'この提案には既に投票済みです',
          details: { proposal_id: id, voter: addr },
          timestamp: new Date().toISOString(),
        },
      });
    }

    const voteId = '0x' + randomBytes(16).toString('hex');
    const votedAt = new Date().toISOString();
    const recordKey = voteRecordKey(id, addr);

    await this.redis
      .multi()
      .hset(recordKey, {
        vote_id: voteId,
        vote,
        voted_at: votedAt,
        signature: signature || '',
      })
      .sadd(votesSet, addr)
      .hincrby(roundKey, `${vote}_count`, 1)
      .hincrby(roundKey, 'vote_count', 1)
      .exec();

    const res: VoteResponse = {
      vote_id: voteId,
      proposal_id: id,
      voter: addr,
      vote,
      timestamp: votedAt,
      tx_hash: undefined,
    };
    return res;
  }

  /**
   * Get votes for a proposal: distribution, consensus, voting_round (GET /api/v1/proposals/:id/votes).
   */
  async getByProposal(proposalId: string): Promise<ProposalVotesResponse> {
    const id = (proposalId || '').trim();
    if (!id) {
      throw new NotFoundException({
        error: {
          code: 'PROPOSAL_NOT_FOUND',
          message: '提案が見つかりません',
          details: { proposal_id: proposalId },
          timestamp: new Date().toISOString(),
        },
      });
    }

    const proposalKey = PROPOSAL_KEY_PREFIX + id;
    const exists = await this.redis.exists(proposalKey);
    if (!exists) {
      throw new NotFoundException({
        error: {
          code: 'PROPOSAL_NOT_FOUND',
          message: '提案が見つかりません',
          details: { proposal_id: id },
          timestamp: new Date().toISOString(),
        },
      });
    }

    const roundKey = VOTING_ROUND_KEY_PREFIX + id;
    const round = await this.redis.hgetall(roundKey);
    const startTime = round?.start_time ?? new Date().toISOString();
    const endTime = round?.end_time ?? new Date().toISOString();
    let status: VotingRoundInfo['status'] = 'pending';
    if (round?.status === 'active' || round?.status === 'voting_active') status = 'active';
    else if (round?.status === 'ended') status = 'ended';

    const votesSet = VOTING_VOTES_SET_PREFIX + id;
    const voters = await this.redis.smembers(votesSet);
    const distribution: VoteDistribution = { whitelist: 0, blacklist: 0, abstain: 0 };
    for (const v of voters) {
      const recKey = voteRecordKey(id, v);
      const vote = await this.redis.hget(recKey, 'vote');
      if (vote && (vote === 'whitelist' || vote === 'blacklist' || vote === 'abstain')) {
        distribution[vote as VoteChoice]++;
      }
    }
    const total = distribution.whitelist + distribution.blacklist + distribution.abstain;

    const consensus = this.computeConsensus(distribution, total);
    const timeRemaining =
      status === 'active' && endTime
        ? Math.max(0, Math.floor(new Date(endTime).getTime() / 1000 - Date.now() / 1000))
        : undefined;

    const voting_round: VotingRoundInfo = {
      start_time: startTime,
      end_time: endTime,
      status,
      time_remaining_seconds: timeRemaining,
    };

    return {
      proposal_id: id,
      total_votes: total,
      vote_distribution: distribution,
      consensus,
      voting_round,
    };
  }

  /**
   * Consensus (task S7): whitelist >50%, blacklist >66% of total votes, else inconclusive.
   */
  private computeConsensus(
    dist: VoteDistribution,
    total: number,
  ): Consensus {
    if (total === 0) {
      return { result: 'inconclusive', confidence: 0, threshold_met: false };
    }
    const w = dist.whitelist;
    const b = dist.blacklist;
    const effective = w + b;
    if (effective === 0) {
      return { result: 'inconclusive', confidence: 0, threshold_met: false };
    }
    const whitelistPct = w / total;
    const blacklistPct = b / total;
    if (whitelistPct > WHITELIST_CONSENSUS_THRESHOLD) {
      return {
        result: 'whitelist',
        confidence: whitelistPct,
        threshold_met: true,
      };
    }
    if (blacklistPct > BLACKLIST_CONSENSUS_THRESHOLD) {
      return {
        result: 'blacklist',
        confidence: blacklistPct,
        threshold_met: true,
      };
    }
    return {
      result: 'inconclusive',
      confidence: Math.max(whitelistPct, blacklistPct),
      threshold_met: false,
    };
  }
}
