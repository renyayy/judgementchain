import { BadRequestException } from '@nestjs/common';
import { Test, TestingModule } from '@nestjs/testing';
import { REDIS_CLIENT } from '../redis/redis.module';
import { ProposalsService } from './proposals.service';

describe('ProposalsService', () => {
  let service: ProposalsService;

  const mockRedis = {
    multi: () => ({
      hset: () => ({ sadd: () => ({ exec: () => Promise.resolve() }) }),
    }),
  };

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        ProposalsService,
        { provide: REDIS_CLIENT, useValue: mockRedis },
      ],
    }).compile();
    service = module.get<ProposalsService>(ProposalsService);
  });

  it('should be defined', () => {
    expect(service).toBeDefined();
  });

  it('should reject empty url', async () => {
    await expect(
      service.create({
        url: '',
        staking_amount: '1000000000000000000',
      }),
    ).rejects.toThrow(BadRequestException);
  });

  it('should reject invalid url', async () => {
    await expect(
      service.create({
        url: 'not-a-url',
        staking_amount: '1000000000000000000',
      }),
    ).rejects.toThrow(BadRequestException);
  });

  it('should reject insufficient staking', async () => {
    await expect(
      service.create({
        url: 'https://example.com',
        staking_amount: '100',
      }),
    ).rejects.toThrow(BadRequestException);
  });

  it('should create proposal with valid input', async () => {
    const res = await service.create({
      url: 'https://example.com',
      staking_amount: '1000000000000000000',
      metadata: { submitter_reason: 'test' },
    });
    expect(res).toMatchObject({
      url: 'https://example.com',
      status: 'awaiting_ai_analysis',
      staking_amount: '1000000000000000000',
      tx_hash: null,
    });
    expect(res.proposal_id).toMatch(/^0x[0-9a-f]{64}$/);
    expect(res.submitted_at).toBeDefined();
  });
});
