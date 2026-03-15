/**
 * Redis に検索用ホワイトリスト（とオプションでブラックリスト）のサンプルデータを投入するスクリプト。
 * 実行: bun run seed:search
 * 環境変数: REDIS_URL (未設定時は redis://localhost:6379)
 */
import Redis from 'ioredis';

const REDIS_URL = process.env.REDIS_URL ?? 'redis://localhost:6379';

const WHITELIST_INDEX = 'search:whitelist:index';
const WHITELIST_META = 'search:whitelist:metadata:';
const BLACKLIST_META = 'search:blacklist:metadata:';

interface WhitelistEntry {
  url: string;
  domain: string;
  trust_score: number;
  vote_count: number;
  classification_date: string;
}

const sampleWhitelist: WhitelistEntry[] = [
  {
    url: 'https://example.com',
    domain: 'example.com',
    trust_score: 85,
    vote_count: 150,
    classification_date: '2024-01-15T10:30:00Z',
  },
  {
    url: 'https://docs.example.com',
    domain: 'docs.example.com',
    trust_score: 90,
    vote_count: 200,
    classification_date: '2024-02-01T08:00:00Z',
  },
  {
    url: 'https://github.com',
    domain: 'github.com',
    trust_score: 95,
    vote_count: 500,
    classification_date: '2024-01-10T12:00:00Z',
  },
  {
    url: 'https://www.npmjs.com',
    domain: 'www.npmjs.com',
    trust_score: 88,
    vote_count: 320,
    classification_date: '2024-02-10T09:15:00Z',
  },
];

const sampleBlacklist = {
  url: 'https://malicious.com',
  risk_score: 92,
  reason: 'フィッシング指標が検出されました',
  warning_level: 'high' as const,
};

async function main() {
  const redis = new Redis(REDIS_URL);

  console.log('Seeding search whitelist index...');
  for (const e of sampleWhitelist) {
    await redis.zadd(WHITELIST_INDEX, e.trust_score, e.url);
    await redis.hset(WHITELIST_META + e.url, {
      domain: e.domain,
      classification_date: e.classification_date,
      vote_count: String(e.vote_count),
      trust_score: String(e.trust_score),
    });
  }

  console.log('Seeding sample blacklist entry (for blacklist-warning test)...');
  await redis.hset(BLACKLIST_META + sampleBlacklist.url, {
    risk_score: String(sampleBlacklist.risk_score),
    reason: sampleBlacklist.reason,
    warning_level: sampleBlacklist.warning_level,
  });

  const count = await redis.zcard(WHITELIST_INDEX);
  console.log(`Done. Whitelist entries: ${count}`);
  redis.quit();
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
