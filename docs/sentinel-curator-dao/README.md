# Sentinel Curator DAO - 実装タスク詳細ドキュメント

本ドキュメントは `.kiro/specs/sentinel-curator-dao/` の requirements.md・design.md・tasks.md に基づき、同一タスクをより細かく記述した実装ガイドです。

## 参照仕様

- **要件定義**: `.kiro/specs/sentinel-curator-dao/requirements.md`
- **技術設計**: `.kiro/specs/sentinel-curator-dao/design.md`
- **タスク一覧**: `.kiro/specs/sentinel-curator-dao/tasks.md`
- **進捗チェックリスト**: [PROGRESS.md](./PROGRESS.md) — タスクの進捗を一覧で確認
- **現在の状況**: [STATUS.md](./STATUS.md) — 実装状況の詳細（最終確認日付付き）

## ドキュメント構成


| ファイル                                                                           | 内容                                         | 行数目安  |
| ------------------------------------------------------------------------------ | ------------------------------------------ | ----- |
| [tasks-01-phase-1-setup.md](./tasks-01-phase-1-setup.md)                       | Phase 1: プロジェクト初期化とセットアップ                  | ~250行 |
| [tasks-02-phase-2-database.md](./tasks-02-phase-2-database.md)                 | Phase 2: データベーススキーマ実装                      | ~200行 |
| [tasks-03-phase-3-backend-api.md](./tasks-03-phase-3-backend-api.md)           | Phase 3: バックエンド API（提案・プロファイリング・投票・コンセンサス） | ~300行 |
| [tasks-04-phase-3-backend-api-cont.md](./tasks-04-phase-3-backend-api-cont.md) | Phase 3 続き: 報酬・検索・エラーハンドリング                | ~200行 |
| [tasks-05-phase-4-contracts.md](./tasks-05-phase-4-contracts.md)               | Phase 4: スマートコントラクト実装                      | ~280行 |
| [tasks-06-phase-5-frontend.md](./tasks-06-phase-5-frontend.md)                 | Phase 5: フロントエンド実装                         | ~280行 |
| [tasks-07-phase-6-integration.md](./tasks-07-phase-6-integration.md)           | Phase 6: バックエンド・ブロックチェーン統合                 | ~200行 |
| [tasks-08-phase-7-tests.md](./tasks-08-phase-7-tests.md)                       | Phase 7: テスト実装                             | ~250行 |
| [tasks-09-phase-8-deploy.md](./tasks-09-phase-8-deploy.md)                     | Phase 8: デプロイメント & ドキュメント                  | ~200行 |
| [tasks-10-phase-9-properties.md](./tasks-10-phase-9-properties.md)             | Phase 9: 正確性プロパティテスト                       | ~180行 |
| [tasks-11-phase-10-release.md](./tasks-11-phase-10-release.md)                 | Phase 10: 最終調整・リリース                        | ~180行 |


## 用語（要件定義より）

- **DAO**: 分散型自律組織。ブロックチェーン投票によるコミュニティ統治。
- **提案（Proposal）**: ユーザーがトークンをステーキングして提出するURL提出リクエスト。
- **キュレーター（Curator）**: URLの分類に投票するDAOメンバー。
- **ホワイトリスト**: 信頼できるURLの承認リスト。
- **ブラックリスト**: 悪意のある、または疑わしいURLの拒否リスト。
- **投票ラウンド**: キュレーターが提案に投票する時間制限付き期間。
- **報酬分配**: 正当な投票者と提案提出者へのトークン配分プロセス。

## 技術スタック（設計より）

- **フロントエンド**: Next.js + TypeScript
- **バックエンド**: Node.js + Express + TypeScript
- **DB**: PostgreSQL
- **ブロックチェーン**: Sepolia テストネット (Solidity)。スマートコントラクト開発は **Foundry**（forge, anvil, cast）を使用。

