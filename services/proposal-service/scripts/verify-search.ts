/**
 * 検索 API の動作確認スクリプト。
 * 事前に Redis にシードデータを投入し、proposal-service を起動した状態で実行する。
 * 実行: bun run verify:search
 * 環境変数: API_BASE_URL (未設定時は http://localhost:3000)
 */
const BASE = process.env.API_BASE_URL ?? 'http://localhost:3000';

async function get(path: string): Promise<{ status: number; body: unknown }> {
  const res = await fetch(path);
  let body: unknown;
  const ct = res.headers.get('content-type');
  if (ct?.includes('application/json')) {
    body = await res.json();
  } else {
    body = await res.text();
  }
  return { status: res.status, body };
}

async function main() {
  console.log('API Base:', BASE);
  console.log('');

  // 1) GET /api/v1/search
  const searchUrl = `${BASE}/api/v1/search`;
  console.log('1. GET /api/v1/search');
  const search = await get(searchUrl);
  console.log('   Status:', search.status);
  if (search.status !== 200) {
    console.log('   Body:', JSON.stringify(search.body, null, 2));
    process.exitCode = 1;
    return;
  }
  const s = search.body as { results?: unknown[]; total_count?: number; query_time_ms?: number };
  console.log('   total_count:', s.total_count);
  console.log('   query_time_ms:', s.query_time_ms);
  console.log('   results length:', s.results?.length ?? 0);
  if ((s.results?.length ?? 0) === 0) {
    console.log('   ⚠ 結果が0件です。bun run seed:search を実行しましたか？');
  } else {
    console.log('   ✓ 検索APIは正常に応答しています');
  }
  console.log('');

  // 2) GET /api/v1/search?q=example
  const searchQ = `${BASE}/api/v1/search?q=example`;
  console.log('2. GET /api/v1/search?q=example');
  const searchQRes = await get(searchQ);
  console.log('   Status:', searchQRes.status);
  const sq = searchQRes.body as { results?: unknown[] };
  console.log('   results length:', sq.results?.length ?? 0);
  console.log('');

  // 3) GET /api/v1/search/blacklist-warning?url=...
  const blacklistUrl = `${BASE}/api/v1/search/blacklist-warning?url=https://malicious.com`;
  console.log('3. GET /api/v1/search/blacklist-warning?url=https://malicious.com');
  const bl = await get(blacklistUrl);
  console.log('   Status:', bl.status);
  if (bl.status === 200) {
    const b = bl.body as { status?: string; risk_score?: number };
    console.log('   status:', b.status);
    console.log('   risk_score:', b.risk_score);
    console.log('   ✓ ブラックリスト警告APIは正常に応答しています');
  } else if (bl.status === 404) {
    console.log('   ⚠ 404 — ブラックリストに該当URLがありません。bun run seed:search を実行しましたか？');
  } else {
    console.log('   Body:', JSON.stringify(bl.body, null, 2));
  }
  console.log('');

  console.log('確認完了');
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
