import { Test, TestingModule } from '@nestjs/testing';
import { SearchService, RedisProvider } from './search.service';

const mockRedis = {
  zrange: jest.fn().mockResolvedValue([]),
  zrangebyscore: jest.fn().mockResolvedValue([]),
  zcard: jest.fn().mockResolvedValue(0),
  hgetall: jest.fn().mockResolvedValue({}),
  pipeline: jest.fn().mockReturnValue({
    hgetall: jest.fn().mockReturnThis(),
    exec: jest.fn().mockResolvedValue([]),
  }),
};

describe('SearchService', () => {
  let service: SearchService;

  beforeEach(async () => {
    mockRedis.pipeline.mockReturnValue({
      hgetall: jest.fn().mockReturnThis(),
      exec: jest.fn().mockResolvedValue([]),
    });
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        { provide: RedisProvider.provide, useValue: mockRedis },
        SearchService,
      ],
    }).compile();

    service = module.get<SearchService>(SearchService);
  });

  it('should be defined', () => {
    expect(service).toBeDefined();
  });
});
