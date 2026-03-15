# Sentinel Curator DAO - 現在の状況

最終確認: 2025-03-15

**エージェント**: 状況を再確認するときは Cursor で `/status-check` を実行すると、このファイルと PROGRESS.md が更新されます。

---

## サマリー

| 項目 | 状態 |
|------|------|
| **Phase 1** | 🔄 進行中（約 80%） |
| **Phase 2** | ✅ 完了（スキーマ・マイグレーション済み） |
| **Phase 3 以降** | ⬜ 未着手 |

---

## Phase 1: プロジェクト初期化とセットアップ

| タスク | 状態 | 備考 |
|--------|------|------|
| 1.1 リポジトリ初期化 | ✅ | Git, .gitignore, README（JudgementChain 概要）あり |
| 1.2 バックエンド | 🔄 一部 | `backend/`: Bun + TypeScript, .env.example あり。**Express 未導入**（`src/index.ts` は Hello のみ） |
| 1.3 フロントエンド | 🔄 一部 | `search-ui/`: Next.js 16 + React 19 + Prisma + Tailwind。**レイアウトは create-next-app のまま**（検索・提案・投票へのナビ未実装） |
| 1.4 データベース | ✅ | `compose.yaml` で PostgreSQL。**Prisma は search-ui にあり**、マイグレーション `20260315084606_init` で全テーブル作成済み |
| 1.5 スマートコントラクト | 🔄 一部 | `contract/`: Foundry 初期化済み。**Counter.sol のみ**。Sentinel Curator コントラクト未実装。foundry.toml に Sepolia 設定なし |

---

## Phase 2: データベーススキーマ実装

| タスク | 状態 | 備考 |
|--------|------|------|
| 2.1 proposals | ✅ | Prisma モデル + マイグレーション。status, url インデックスあり |
| 2.2 votes | ✅ | proposalId インデックスあり |
| 2.3 whitelist / blacklist | ✅ | domain インデックスあり（Blacklist は design では risk_score、Prisma は trustScore） |
| 2.4 rewards | ✅ | RewardDistribution。design では distributedAt が NULL 可の想定、Prisma は NOT NULL |

→ **スキーマは search-ui/prisma で完結。バックエンドは現状 DB を直接使っていない。**

---

## Phase 3 以降

- **Phase 3**: バックエンドに API なし。提案・プロファイリング・投票・検索・報酬のエンドポイントは未実装。
- **Phase 4**: Sentinel Curator 用 Solidity コントラクト未実装（submitProposal, recordVote 等なし）。
- **Phase 5**: 検索ページ・提案フォーム・投票 UI・ダッシュボード・ウォレット統合は未実装。
- **Phase 6〜10**: 未着手。

---

## ディレクトリ構成（現状）

```
judgementchain/
├── backend/          # Bun + TS、Express 未導入
├── search-ui/        # Next.js + Prisma、全テーブル定義・マイグレーション済み
├── contract/         # Foundry、Counter のみ
├── compose.yaml      # postgres のみ
├── docs/sentinel-curator-dao/
├── .kiro/specs/sentinel-curator-dao/
└── README.md
```

---

## 次のアクション案

1. **Phase 1 を完了させる**
   - バックエンド: Express 導入、`/api` の骨組み、`/health`。
   - フロント: 共通レイアウトに検索・提案・投票・ダッシュボードへのリンクを追加。
   - コントラクト: foundry.toml に Sepolia（または anvil）の RPC 設定。

2. **Phase 3 に進む**
   - バックエンドで DB 接続（search-ui の Prisma を使うか、backend 用に別 Prisma/Knex を用意するか方針決定）。
   - `GET /api/search`、`POST /api/proposals` 等の実装開始。

3. **Phase 4 に並行**
   - `contract/src/` に Sentinel Curator 用コントラクトを追加（Proposal, Vote, リスト管理）。

進捗のチェックは [PROGRESS.md](./PROGRESS.md) を更新して管理してください。
