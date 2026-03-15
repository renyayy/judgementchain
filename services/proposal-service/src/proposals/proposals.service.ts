import { randomBytes } from 'crypto';
import { Inject, Injectable, BadRequestException } from '@nestjs/common';
import Redis from 'ioredis';
import { REDIS_CLIENT } from '../redis/redis.module';
import {
  MIN_STAKING_AMOUNT_WEI,
  PROPOSAL_KEY_PREFIX,
  PROPOSAL_IDS_SET,
} from './proposals.constants';
import { CreateProposalDto } from './dto/create-proposal.dto';
import type { ProposalResponseDto } from './dto/proposal-response.dto';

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
  constructor(@Inject(REDIS_CLIENT) private readonly redis: Redis) {}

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
}
