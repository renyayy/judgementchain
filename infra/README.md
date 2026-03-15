# Infra (Docker Compose)

PostgreSQL, Redis, IPFS, Kong, Airflow を起動します。

## 起動

```bash
cd infra
docker compose up -d
```

## PostgreSQL スキーマ (02-design)

初回 `docker compose up` で **postgres** のデータディレクトリが空の場合、`migrations/` 内の SQL が自動実行され、次のテーブルが作成されます。

- **proposals** — 提案
- **votes** — 投票
- **profiling_reports** — プロファイリングレポート
- **rewards** — 報酬
- **whitelist** / **blacklist** — ホワイトリスト・ブラックリスト
- **audit_logs** — 監査ログ
- **curator_metrics** — キュレーターメトリクス

既存 DB に手動で適用する場合:

```bash
psql "$DATABASE_URL" -f migrations/001_initial_schema.sql
```

## Kong API ゲートウェイ

Kong は **8000** (HTTP), **8443** (HTTPS) で待ち受け、`/api/v1` を proposal-service にプロキシします。

### 前提

- **proposal-service** はホストで起動しておく（例: `cd services/proposal-service && bun run start:dev` → ポート 3000）
- Kong は `host.docker.internal:3000` に転送するため、Mac/Windows の Docker で動作します（Linux の場合は compose の extra_hosts 等で host を解決する必要がある場合があります）

### 検索 API をゲートウェイ経由で叩く

```bash
# 直接 proposal-service
curl "http://localhost:3000/api/v1/search"

# Kong 経由（同じレスポンス）
curl "http://localhost:8000/api/v1/search"
```

### フロントからゲートウェイ経由にする

apps/web で API を Kong 経由にする場合:

```bash
NUXT_PUBLIC_API_BASE=http://localhost:8000 bun run dev
```

ブラウザからは同じオリジンまたは CORS 許可が必要なため、Kong で CORS を付与するか、Nuxt の server でプロキシする運用にするとよいです。

### 設定ファイル

- `kong.yml` — 宣言的設定（DB-less）。proposal-service の URL を変更する場合は `services[].url` を編集してください。
