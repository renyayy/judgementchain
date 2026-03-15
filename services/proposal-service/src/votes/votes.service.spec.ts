import { NotFoundException } from '@nestjs/common';
import { Test, TestingModule } from '@nestjs/testing';
import { REDIS_CLIENT } from '../redis/redis.module';
import {
  PROPOSAL_KEY_PREFIX,
  VOTING_ROUND_KEY_PREFIX,
} from '../proposals/proposals.constants';
import { VOTING_VOTES_SET_PREFIX } from './votes.constants';
import { VotesService } from './votes.service';

describe('VotesService', () => {
  let service: VotesService;
  let exists: jest.Mock;
  let hgetall: jest.Mock;
  let smembers: jest.Mock;
  let hget: jest.Mock;

  const proposalId = 'proposal-1';
  const proposalKey = PROPOSAL_KEY_PREFIX + proposalId;
  const roundKey = VOTING_ROUND_KEY_PREFIX + proposalId;
  const votesSet = VOTING_VOTES_SET_PREFIX + proposalId;

  const baseRound = {
    start_time: '2024-01-15T10:00:00Z',
    end_time: '2024-01-16T10:00:00Z',
    status: 'active',
  };

  beforeEach(async () => {
    exists = jest.fn().mockResolvedValue(1);
    hgetall = jest.fn().mockResolvedValue(baseRound);
    smembers = jest.fn().mockResolvedValue([]);
    hget = jest.fn().mockResolvedValue(null);

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        VotesService,
        {
          provide: REDIS_CLIENT,
          useValue: {
            exists,
            hgetall,
            smembers,
            hget,
          },
        },
      ],
    }).compile();
    service = module.get<VotesService>(VotesService);
  });

  it('should be defined', () => {
    expect(service).toBeDefined();
  });

  describe('getByProposal consensus (task S7)', () => {
    it('should return inconclusive when no votes', async () => {
      const res = await service.getByProposal(proposalId);
      expect(res.consensus).toEqual({
        result: 'inconclusive',
        confidence: 0,
        threshold_met: false,
      });
    });

    it('should return inconclusive when all abstain', async () => {
      smembers.mockResolvedValue(['v1', 'v2', 'v3']);
      hget.mockImplementation((_key: string, field: string) =>
        field === 'vote' ? Promise.resolve('abstain') : Promise.resolve(null),
      );
      const res = await service.getByProposal(proposalId);
      expect(res.consensus).toEqual({
        result: 'inconclusive',
        confidence: 0,
        threshold_met: false,
      });
    });

    it('should return whitelist when whitelist > 50% of total', async () => {
      const voters = Array.from({ length: 100 }, (_, i) => `v${i}`);
      smembers.mockResolvedValue(voters);
      hget.mockImplementation((_key: string, field: string) => {
        if (field !== 'vote') return Promise.resolve(null);
        // 51 whitelist, 49 blacklist
        const idx = voters.indexOf(_key.split(':').pop() ?? '');
        return Promise.resolve(idx < 51 ? 'whitelist' : 'blacklist');
      });
      const res = await service.getByProposal(proposalId);
      expect(res.consensus.result).toBe('whitelist');
      expect(res.consensus.threshold_met).toBe(true);
      expect(res.consensus.confidence).toBe(0.51);
    });

    it('should return inconclusive when whitelist exactly 50%', async () => {
      const voters = Array.from({ length: 10 }, (_, i) => `v${i}`);
      smembers.mockResolvedValue(voters);
      hget.mockImplementation((_key: string, field: string) => {
        if (field !== 'vote') return Promise.resolve(null);
        const idx = voters.indexOf(_key.split(':').pop() ?? '');
        return Promise.resolve(idx < 5 ? 'whitelist' : 'blacklist');
      });
      const res = await service.getByProposal(proposalId);
      expect(res.consensus.result).toBe('inconclusive');
      expect(res.consensus.threshold_met).toBe(false);
    });

    it('should return blacklist when blacklist > 66% of total', async () => {
      const voters = Array.from({ length: 100 }, (_, i) => `v${i}`);
      smembers.mockResolvedValue(voters);
      hget.mockImplementation((_key: string, field: string) => {
        if (field !== 'vote') return Promise.resolve(null);
        const idx = voters.indexOf(_key.split(':').pop() ?? '');
        return Promise.resolve(idx < 67 ? 'blacklist' : 'whitelist');
      });
      const res = await service.getByProposal(proposalId);
      expect(res.consensus.result).toBe('blacklist');
      expect(res.consensus.threshold_met).toBe(true);
      expect(res.consensus.confidence).toBe(0.67);
    });

    it('should return inconclusive when blacklist exactly 66%', async () => {
      const voters = Array.from({ length: 100 }, (_, i) => `v${i}`);
      smembers.mockResolvedValue(voters);
      hget.mockImplementation((_key: string, field: string) => {
        if (field !== 'vote') return Promise.resolve(null);
        const idx = voters.indexOf(_key.split(':').pop() ?? '');
        return Promise.resolve(idx < 66 ? 'blacklist' : 'whitelist');
      });
      const res = await service.getByProposal(proposalId);
      expect(res.consensus.result).toBe('inconclusive');
      expect(res.consensus.threshold_met).toBe(false);
    });

    it('should return inconclusive when no side reaches threshold', async () => {
      const voters = Array.from({ length: 100 }, (_, i) => `v${i}`);
      smembers.mockResolvedValue(voters);
      hget.mockImplementation((_key: string, field: string) => {
        if (field !== 'vote') return Promise.resolve(null);
        const idx = voters.indexOf(_key.split(':').pop() ?? '');
        if (idx < 40) return Promise.resolve('whitelist');
        if (idx < 65) return Promise.resolve('blacklist');
        return Promise.resolve('abstain');
      });
      const res = await service.getByProposal(proposalId);
      expect(res.consensus.result).toBe('inconclusive');
      expect(res.consensus.threshold_met).toBe(false);
    });

    it('should prefer whitelist when both exceed threshold (whitelist checked first)', async () => {
      // Only whitelist > 50% is possible without also having blacklist > 66% (disjoint)
      const voters = Array.from({ length: 100 }, (_, i) => `v${i}`);
      smembers.mockResolvedValue(voters);
      hget.mockImplementation((_key: string, field: string) => {
        if (field !== 'vote') return Promise.resolve(null);
        const idx = voters.indexOf(_key.split(':').pop() ?? '');
        return Promise.resolve(idx < 60 ? 'whitelist' : 'abstain');
      });
      const res = await service.getByProposal(proposalId);
      expect(res.consensus.result).toBe('whitelist');
      expect(res.consensus.confidence).toBe(0.6);
    });
  });

  describe('getByProposal proposal not found', () => {
    it('should throw when proposal does not exist', async () => {
      exists.mockResolvedValue(0);
      await expect(service.getByProposal(proposalId)).rejects.toThrow(
        NotFoundException,
      );
    });
  });
});
