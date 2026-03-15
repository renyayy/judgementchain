# AI / エージェント向けドキュメント

このリポジトリで AI やエージェントが参照する仕様・設計・プロジェクト構成は、以下のドキュメントにまとめています。

## プロジェクト概要

**Sentinel Curator DAO** は、DAOメンバーがAIプロファイリングに基づいてURLの信頼性に投票し、ホワイトリスト/ブラックリストを構築する分散型Web防衛ネットワークです。検索エンジン、提案提出、AIオラクル、投票エンジン、ブロックチェーン記録を組み合わせたモノレポで開発しています。

**技術スタック（設計上の目標）:** フロントエンド Astro + Vue 3 + UnoCSS、APIゲートウェイ KrakenD、マイクロサービス Rust (Axum) / Bun (Elysia)、AIオラクル Temporal + Vertex AI / Gemini、DB CockroachDB + Dragonfly、L2 Scroll (zkEVM)。

---

## 目次

| ドキュメント | 説明 |
|-------------|------|
| [docs/agents/01-requirements.md](docs/agents/01-requirements.md) | **要件定義** — 用語集、要件1〜18、Phase1/2、ステークホルダー、受け入れ基準 |
| [docs/agents/02-design.md](docs/agents/02-design.md) | **技術設計** — アーキテクチャ、コンポーネント、API、スマートコントラクト、デプロイ・監視 |
| [docs/agents/03-structure.md](docs/agents/03-structure.md) | **プロジェクト構成・構築ガイド** — モノレポ構成、初期化コマンド、推奨構築順序 |
| [docs/agents/04-tasks.md](docs/agents/04-tasks.md) | **やるべきこと** — Phase1 タスク一覧（インフラ・contracts・各サービス・フロント・横断） |

---

## 用語（要約）

- **DAO** — 分散型自律組織（ブロックチェーン投票）
- **提案（Proposal）** — トークンステーキング付きURL提出
- **AIオラクル** — SSL/WHOIS/サーバー/IDS 収集とプロファイリングレポート生成
- **キュレーター** — URL分類に投票するDAOメンバー
- **異端の強み** — 少数派の早期検出に報酬を与える投票メカニズム
- **投票ラウンド** — 時間制限付き投票期間
- **報酬分配** — 正当投票者・提案提出者へのトークン配分

詳細は [01-requirements.md](docs/agents/01-requirements.md) の用語集を参照してください。

---

## コミットメッセージ

**コミットする際は [CONVENTIONAL_COMMIT.md](CONVENTIONAL_COMMIT.md) の規約に従うこと。**

- 形式: `<type>(<scope>): <subject>`（subject は 50 文字未満）
- type: `feat` | `fix` | `docs` | `style` | `refactor` | `test` | `chore`
- scope: 変更の影響範囲（例: `cli`, `api`, サービス名など）
- 必要に応じて body / footer を追加する

例: `feat(proposal-service): add POST /api/v1/proposals`


