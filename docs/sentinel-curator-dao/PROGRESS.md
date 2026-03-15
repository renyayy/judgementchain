# Sentinel Curator DAO - 進捗チェックリスト

タスクの進捗を一覧で確認するためのチェックリストです。  
**詳細なサブタスク**は [.kiro/specs/sentinel-curator-dao/tasks.md](../../.kiro/specs/sentinel-curator-dao/tasks.md) を参照してください。

---

## サマリー

| Phase | 内容 | 状態 | 進捗 |
|-------|------|------|------|
| 1 | プロジェクト初期化とセットアップ | ✅ 完了 | 5/5 |
| 2 | データベーススキーマ実装 | ✅ 完了 | 4/4 |
| 3 | バックエンド API 実装 | ⬜ 未着手 | 0/7 |
| 4 | スマートコントラクト実装 | ⬜ 未着手 | 0/6 |
| 5 | フロントエンド実装 | ⬜ 未着手 | 0/6 |
| 6 | バックエンド・ブロックチェーン統合 | ⬜ 未着手 | 0/5 |
| 7 | テスト実装 | ⬜ 未着手 | 0/5 |
| 8 | デプロイメント & ドキュメント | ⬜ 未着手 | 0/4 |
| 9 | 正確性プロパティテスト | ⬜ 未着手 | 0/5 |
| 10 | 最終調整・リリース | ⬜ 未着手 | 0/5 |

**現在の詳細**: [STATUS.md](./STATUS.md) を参照。

**凡例**: セクション単位で `[x]` にすると「完了」。サブ項目は tasks.md で管理し、ここでは大項目のみチェックする想定です。

---

## Phase 1: プロジェクト初期化とセットアップ

- [x] 1.1 プロジェクトリポジトリ初期化
- [x] 1.2 バックエンド環境セットアップ（Express、/api、/health、PORT 4000）
- [x] 1.3 フロントエンド環境セットアップ（Nav・レイアウト・検索/提案/投票/ダッシュボードリンク）
- [x] 1.4 データベース環境セットアップ
- [x] 1.5 スマートコントラクト環境セットアップ（foundry.toml Sepolia/solc、.env.example、Deploy.s.sol）

→ 詳細: [tasks-01-phase-1-setup.md](./tasks-01-phase-1-setup.md)

---

## Phase 2: データベーススキーマ実装

- [x] 2.1 提案テーブル (proposals)
- [x] 2.2 投票テーブル (votes)
- [x] 2.3 ホワイトリスト/ブラックリストテーブル
- [x] 2.4 報酬テーブル (rewards)

→ 詳細: [tasks-02-phase-2-database.md](./tasks-02-phase-2-database.md)

---

## Phase 3: バックエンド API 実装

- [ ] 3.1 提案管理 API
- [ ] 3.2 プロファイリング API
- [ ] 3.3 投票 API
- [ ] 3.4 コンセンサス計算 API
- [ ] 3.5 報酬計算 API
- [ ] 3.6 検索 API
- [ ] 3.7 エラーハンドリング & ロギング

→ 詳細: [tasks-03-phase-3-backend-api.md](./tasks-03-phase-3-backend-api.md), [tasks-04-phase-3-backend-api-cont.md](./tasks-04-phase-3-backend-api-cont.md)

---

## Phase 4: スマートコントラクト実装

- [ ] 4.1 基本的なコントラクト構造 (struct 定義)
- [ ] 4.2 提案管理コントラクト
- [ ] 4.3 投票管理コントラクト
- [ ] 4.4 分類・報酬コントラクト
- [ ] 4.5 スマートコントラクトテスト
- [ ] 4.6 デプロイ (Sepolia・スクリプト・アドレス記録)

→ 詳細: [tasks-05-phase-4-contracts.md](./tasks-05-phase-4-contracts.md)

---

## Phase 5: フロントエンド実装

- [ ] 5.1 検索ページ
- [ ] 5.2 提案提出ページ
- [ ] 5.3 投票ページ
- [ ] 5.4 ダッシュボード
- [ ] 5.5 ウォレット統合
- [ ] 5.6 UI/UX 改善

→ 詳細: [tasks-06-phase-5-frontend.md](./tasks-06-phase-5-frontend.md)

---

## Phase 6: バックエンド・ブロックチェーン統合

- [ ] 6.1 Web3 ライブラリ統合 (ethers, ABI, インスタンス)
- [ ] 6.2 提案オンチェーン記録
- [ ] 6.3 投票オンチェーン記録
- [ ] 6.4 報酬分配オンチェーン実行
- [ ] 6.5 ホワイトリスト/ブラックリスト更新・同期

→ 詳細: [tasks-07-phase-6-integration.md](./tasks-07-phase-6-integration.md)

---

## Phase 7: テスト実装

- [ ] 7.1 ユニットテスト
- [ ] 7.2 統合テスト
- [ ] 7.3 API テスト
- [ ] 7.4 スマートコントラクトテスト
- [ ] 7.5 E2E テスト

→ 詳細: [tasks-08-phase-7-tests.md](./tasks-08-phase-7-tests.md)

---

## Phase 8: デプロイメント & ドキュメント

- [ ] 8.1 Docker コンテナ化
- [ ] 8.2 本番環境デプロイ (Cloud SQL, Cloud Run, Vercel)
- [ ] 8.3 ドキュメント作成 (API, コントラクト, セットアップ, ユーザー)
- [ ] 8.4 監視・ロギング設定

→ 詳細: [tasks-09-phase-8-deploy.md](./tasks-09-phase-8-deploy.md)

---

## Phase 9: 正確性プロパティテスト

- [ ] 9.1 プロパティ1: 検索結果はホワイトリストのみ
- [ ] 9.2 プロパティ2: 提案ステーキング検証
- [ ] 9.3 プロパティ3: コンセンサス計算
- [ ] 9.4 プロパティ4: 報酬分配正確性
- [ ] 9.5 プロパティ5: ブロックチェーン不変性

→ 詳細: [tasks-10-phase-9-properties.md](./tasks-10-phase-9-properties.md)

---

## Phase 10: 最終調整・リリース

- [ ] 10.1 パフォーマンス最適化
- [ ] 10.2 セキュリティ監査
- [ ] 10.3 バグ修正・改善
- [ ] 10.4 リリース準備 (ノート・手順書・ロールバック)
- [ ] 10.5 本番リリース・検証・監視確認

→ 詳細: [tasks-11-phase-10-release.md](./tasks-11-phase-10-release.md)

---

## 更新のしかた

1. **このファイル (PROGRESS.md)**: Phase 内の大項目を完了したら `[ ]` → `[x]` に変更。必要ならサマリー表の「進捗」列も更新。
2. **仕様のタスク (.kiro/specs/.../tasks.md)**: サブタスク単位で `[ ]` → `[x]` に変更。AGENTS.md のルールに従い、実装完了時にここを更新する。
3. **コマンド**: `/kiro:spec-status sentinel-curator-dao` で仕様と Phase の整合を確認できます。
