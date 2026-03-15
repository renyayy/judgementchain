import { BadRequestException, NotFoundException } from '@nestjs/common';
import { Test, TestingModule } from '@nestjs/testing';
import { REDIS_CLIENT } from '../redis/redis.module';
import { ProposalsService } from './proposals.service';
import { VotesService } from '../votes/votes.service';

describe('ProposalsService', () => {
  let service: ProposalsService;
  let hgetall: jest.Mock;

  const mockRedis = {
    multi: () => ({
      hset: () => ({ sadd: () => ({ exec: () => Promise.resolve() }) }),
    }),
    hgetall: (() => undefined) as unknown as jest.Mock,
    hset: () => Promise.resolve(),
    exists: () => Promise.resolve(1),
  };

  const mockVotesService = {
    getByProposal: jest.fn().mockResolvedValue({
      consensus: { result: 'inconclusive' as const },
    }),
  };

  beforeEach(async () => {
    hgetall = jest.fn();
    mockRedis.hgetall = hgetall;
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        ProposalsService,
        { provide: REDIS_CLIENT, useValue: mockRedis },
        { provide: VotesService, useValue: mockVotesService },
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

  describe('getById (S4)', () => {
    it('should throw NotFoundException for empty id', async () => {
      await expect(service.getById('')).rejects.toThrow(NotFoundException);
      await expect(service.getById('   ')).rejects.toThrow(NotFoundException);
    });

    it('should throw NotFoundException when proposal does not exist', async () => {
      hgetall.mockResolvedValue({});
      await expect(service.getById('0xabc')).rejects.toThrow(NotFoundException);
    });

    it('should return proposal detail without profiling or voting_round', async () => {
      hgetall
        .mockResolvedValueOnce({
          proposal_id: '0x123',
          url: 'https://example.com',
          status: 'awaiting_ai_analysis',
          staking_amount: '1000000000000000000',
          submitted_at: '2024-01-15T10:00:00.000Z',
          tx_hash: '',
        })
        .mockResolvedValueOnce({})
        .mockResolvedValueOnce({});
      const res = await service.getById('0x123');
      expect(res).toMatchObject({
        proposal_id: '0x123',
        url: 'https://example.com',
        status: 'awaiting_ai_analysis',
        staking_amount: '1000000000000000000',
        submitted_at: '2024-01-15T10:00:00.000Z',
        tx_hash: null,
      });
      expect(res.profiling_report).toBeUndefined();
      expect(res.voting_round).toBeUndefined();
    });

    it('should include profiling_report and voting_round when present in Redis', async () => {
      hgetall
        .mockResolvedValueOnce({
          proposal_id: '0x456',
          url: 'https://site.com',
          status: 'voting_active',
          staking_amount: '2000000000000000000',
          submitted_at: '2024-01-16T00:00:00.000Z',
        })
        .mockResolvedValueOnce({
          ipfs_hash: 'QmXxxx',
          risk_score: '45',
          anomalies: '["new_domain","certificate_mismatch"]',
          data_sources: '{"ssl":"valid","whois":"recent"}',
        })
        .mockResolvedValueOnce({
          start_time: '2024-01-16T10:30:00Z',
          end_time: '2024-01-17T10:30:00Z',
          status: 'active',
        });
      const res = await service.getById('0x456');
      expect(res.status).toBe('voting_active');
      expect(res.profiling_report).toEqual({
        ipfs_hash: 'QmXxxx',
        risk_score: 45,
        anomalies: ['new_domain', 'certificate_mismatch'],
        data_sources: { ssl: 'valid', whois: 'recent' },
      });
      expect(res.voting_round).toEqual({
        start_time: '2024-01-16T10:30:00Z',
        end_time: '2024-01-17T10:30:00Z',
        status: 'active',
      });
    });
  });
});
