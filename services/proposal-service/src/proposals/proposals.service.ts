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
  MIN_STAKING_AMOUNT_WEI,
  PROPOSAL_KEY_PREFIX,
  PROPOSAL_IDS_SET,
  PROFILING_REPORT_KEY_PREFIX,
  VOTING_ROUND_KEY_PREFIX,
  PROPOSAL_STATUS_TRANSITIONS,
  DEFAULT_VOTING_DURATION_MS,
} from './proposals.constants';
import { CreateProposalDto } from './dto/create-proposal.dto';
import type { AttachProfilingDto } from './dto/attach-profiling.dto';
import type {
  ProposalResponseDto,
  ProposalDetailResponseDto,
  ProposalStatusDto,
  ProposalClassificationDto,
  ProfilingReportSummaryDto,
  VotingRoundSummaryDto,
} from './dto/proposal-response.dto';
import { VotesService } from '../votes/votes.service';

function isValidUrl(s: string): boolean {
  try {
    const u = new URL(s);
    return u.protocol === 'https:' || u.protocol === 'http:';
  } catch {
    return false;
  }
}

function generateProposalId(): string {
  return '0x' + randomBytes(32).toString('hex');
}

@Injectable()
export class ProposalsService {
  constructor(
    @Inject(REDIS_CLIENT) private readonly redis: Redis,
    private readonly votesService: VotesService,
  ) {}

  async create(dto: CreateProposalDto): Promise<ProposalResponseDto> {
    const url = typeof dto.url === 'string' ? dto.url.trim() : '';
    if (!url) {
      throw new BadRequestException({
        error: {
          code: 'INVALID_INPUT',
          message: 'url は必須です',
          details: { field: 'url' },
          timestamp: new Date().toISOString(),
        },
      });
    }
    if (!isValidUrl(url)) {
      throw new BadRequestException({
        error: {
          code: 'INVALID_URL',
          message: '有効な http または https の URL を指定してください',
          details: { url },
          timestamp: new Date().toISOString(),
        },
      });
    }

    let stakingAmount: bigint;
    try {
      stakingAmount = BigInt(dto.staking_amount);
    } catch {
      throw new BadRequestException({
        error: {
          code: 'INVALID_STAKING',
          message: 'staking_amount は整数（wei 文字列）で指定してください',
          details: { provided: dto.staking_amount },
          timestamp: new Date().toISOString(),
        },
      });
    }
    if (stakingAmount < MIN_STAKING_AMOUNT_WEI) {
      throw new BadRequestException({
        error: {
          code: 'INSUFFICIENT_STAKING',
          message: 'ステーキング額が最小要件を下回っています',
          details: {
            required: MIN_STAKING_AMOUNT_WEI.toString(),
            provided: stakingAmount.toString(),
          },
          timestamp: new Date().toISOString(),
        },
      });
    }

    const proposalId = generateProposalId();
    const submittedAt = new Date().toISOString();
    const status = 'awaiting_ai_analysis';

    const key = PROPOSAL_KEY_PREFIX + proposalId;
    const metadataJson = dto.metadata
      ? JSON.stringify(dto.metadata)
      : '{}';
    await this.redis
      .multi()
      .hset(key, {
        proposal_id: proposalId,
        url,
        status,
        staking_amount: stakingAmount.toString(),
        submitted_at: submittedAt,
        metadata: metadataJson,
      })
      .sadd(PROPOSAL_IDS_SET, proposalId)
      .exec();

    const response: ProposalResponseDto = {
      proposal_id: proposalId,
      url,
      status: 'awaiting_ai_analysis',
      staking_amount: stakingAmount.toString(),
      submitted_at: submittedAt,
      tx_hash: null,
    };
    return response;
  }

  /**
   * Get proposal by ID (task S4). Returns proposal + optional profiling_report and voting_round from Redis.
   */
  async getById(proposalId: string): Promise<ProposalDetailResponseDto> {
    const id = typeof proposalId === 'string' ? proposalId.trim() : '';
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

    const key = PROPOSAL_KEY_PREFIX + id;
    const raw = await this.redis.hgetall(key);
    if (!raw?.proposal_id) {
      throw new NotFoundException({
        error: {
          code: 'PROPOSAL_NOT_FOUND',
          message: '提案が見つかりません',
          details: { proposal_id: id },
          timestamp: new Date().toISOString(),
        },
      });
    }

    const status = this.normalizeStatus(raw.status);
    const classification = this.normalizeClassification(raw.classification);
    const base: ProposalDetailResponseDto = {
      proposal_id: raw.proposal_id,
      url: raw.url ?? '',
      status,
      staking_amount: raw.staking_amount ?? '0',
      submitted_at: raw.submitted_at ?? '',
      tx_hash: raw.tx_hash && raw.tx_hash !== '' ? raw.tx_hash : null,
    };
    if (classification) base.classification = classification;
    if (raw.finalized_at) base.finalized_at = raw.finalized_at;

    const profiling = await this.loadProfilingReport(id);
    if (profiling) base.profiling_report = profiling;

    const votingRound = await this.loadVotingRound(id);
    if (votingRound) base.voting_round = votingRound;

    return base;
  }

  private normalizeStatus(s: string | undefined): ProposalStatusDto {
    const allowed: ProposalStatusDto[] = [
      'awaiting_ai_analysis',
      'voting_ready',
      'voting_active',
      'consensus_reached',
    ];
    if (s && allowed.includes(s as ProposalStatusDto)) return s as ProposalStatusDto;
    return 'awaiting_ai_analysis';
  }

  private normalizeClassification(
    s: string | undefined,
  ): ProposalClassificationDto | undefined {
    if (s === 'whitelist' || s === 'blacklist' || s === 'inconclusive') return s;
    return undefined;
  }

  /** Get current proposal status from Redis (throws if not found). */
  private async getCurrentStatus(proposalId: string): Promise<ProposalStatusDto> {
    const key = PROPOSAL_KEY_PREFIX + proposalId;
    const raw = await this.redis.hgetall(key);
    if (!raw?.proposal_id) {
      throw new NotFoundException({
        error: {
          code: 'PROPOSAL_NOT_FOUND',
          message: '提案が見つかりません',
          details: { proposal_id: proposalId },
          timestamp: new Date().toISOString(),
        },
      });
    }
    return this.normalizeStatus(raw.status);
  }

  /**
   * Transition proposal to a new status if allowed by state machine (task S5).
   */
  private async transitionStatus(
    proposalId: string,
    toStatus: ProposalStatusDto,
  ): Promise<void> {
    const current = await this.getCurrentStatus(proposalId);
    const allowed = PROPOSAL_STATUS_TRANSITIONS[current];
    if (!allowed?.includes(toStatus)) {
      throw new ConflictException({
        error: {
          code: 'INVALID_STATUS_TRANSITION',
          message: `この提案は ${toStatus} に遷移できません（現在: ${current}）`,
          details: { proposal_id: proposalId, current, requested: toStatus },
          timestamp: new Date().toISOString(),
        },
      });
    }
    const key = PROPOSAL_KEY_PREFIX + proposalId;
    await this.redis.hset(key, 'status', toStatus);
  }

  /**
   * Attach profiling report and transition awaiting_ai_analysis → voting_ready (task S5).
   * Called by ai-oracle or Airflow when report is ready.
   */
  async attachProfilingReport(
    proposalId: string,
    dto: AttachProfilingDto,
  ): Promise<ProposalDetailResponseDto> {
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
    const ipfsHash = (dto.ipfs_hash ?? '').trim();
    if (!ipfsHash) {
      throw new BadRequestException({
        error: {
          code: 'INVALID_INPUT',
          message: 'ipfs_hash は必須です',
          details: { field: 'ipfs_hash' },
          timestamp: new Date().toISOString(),
        },
      });
    }
    const riskScore =
      typeof dto.risk_score === 'number' && Number.isFinite(dto.risk_score)
        ? Math.max(0, Math.min(100, Math.round(dto.risk_score)))
        : 0;
    await this.transitionStatus(id, 'voting_ready');
    const reportKey = PROFILING_REPORT_KEY_PREFIX + id;
    const anomaliesJson = Array.isArray(dto.anomalies)
      ? JSON.stringify(dto.anomalies)
      : '[]';
    const dataSourcesJson =
      dto.data_sources && typeof dto.data_sources === 'object'
        ? JSON.stringify(dto.data_sources)
        : '{}';
    await this.redis.hset(reportKey, {
      ipfs_hash: ipfsHash,
      risk_score: riskScore.toString(),
      anomalies: anomaliesJson,
      data_sources: dataSourcesJson,
    });
    return this.getById(id);
  }

  /**
   * Start voting round and transition voting_ready → voting_active (task S5).
   */
  async startVotingRound(
    proposalId: string,
    options?: { start_time?: string; end_time?: string },
  ): Promise<ProposalDetailResponseDto> {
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
    await this.transitionStatus(id, 'voting_active');
    const now = Date.now();
    const startTime =
      options?.start_time ?? new Date(now).toISOString();
    const endTime =
      options?.end_time ??
      new Date(now + DEFAULT_VOTING_DURATION_MS).toISOString();
    const roundKey = VOTING_ROUND_KEY_PREFIX + id;
    await this.redis.hset(roundKey, {
      start_time: startTime,
      end_time: endTime,
      status: 'active',
      vote_count: '0',
      whitelist_count: '0',
      blacklist_count: '0',
      abstain_count: '0',
    });
    return this.getById(id);
  }

  /**
   * Finalize voting: compute consensus, set classification, transition voting_active → consensus_reached (task S5).
   */
  async finalizeVoting(proposalId: string): Promise<ProposalDetailResponseDto> {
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
    await this.transitionStatus(id, 'consensus_reached');
    const votesResponse = await this.votesService.getByProposal(id);
    const classification = votesResponse.consensus.result as ProposalClassificationDto;
    const finalizedAt = new Date().toISOString();
    const proposalKey = PROPOSAL_KEY_PREFIX + id;
    await this.redis.hset(proposalKey, {
      classification,
      finalized_at: finalizedAt,
    });
    const roundKey = VOTING_ROUND_KEY_PREFIX + id;
    await this.redis.hset(roundKey, 'status', 'ended');
    return this.getById(id);
  }

  private async loadProfilingReport(proposalId: string): Promise<ProfilingReportSummaryDto | null> {
    const key = PROFILING_REPORT_KEY_PREFIX + proposalId;
    const raw = await this.redis.hgetall(key);
    if (!raw?.ipfs_hash && raw?.risk_score === undefined) return null;
    const riskScore = raw.risk_score != null ? parseInt(raw.risk_score, 10) : 0;
    let anomalies: string[] = [];
    if (raw.anomalies) {
      try {
        anomalies = JSON.parse(raw.anomalies) as string[];
      } catch {
        anomalies = [];
      }
    }
    let data_sources: ProfilingReportSummaryDto['data_sources'] | undefined;
    if (raw.data_sources) {
      try {
        data_sources = JSON.parse(raw.data_sources) as ProfilingReportSummaryDto['data_sources'];
      } catch {
        // ignore
      }
    }
    return {
      ipfs_hash: raw.ipfs_hash ?? '',
      risk_score: Number.isNaN(riskScore) ? 0 : riskScore,
      anomalies,
      data_sources,
    };
  }

  private async loadVotingRound(proposalId: string): Promise<VotingRoundSummaryDto | null> {
    const key = VOTING_ROUND_KEY_PREFIX + proposalId;
    const raw = await this.redis.hgetall(key);
    if (!raw?.start_time || !raw?.end_time) return null;
    const status =
      raw.status === 'active' || raw.status === 'ended' || raw.status === 'pending'
        ? raw.status
        : 'pending';
    return {
      start_time: raw.start_time,
      end_time: raw.end_time,
      status,
    };
  }
}
