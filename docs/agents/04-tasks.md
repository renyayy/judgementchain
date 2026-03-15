# Sentinel Curator DAO - やるべきこと（タスク一覧）

本ドキュメントは [01-requirements.md](01-requirements.md)（要件）・[02-design.md](02-design.md)（設計）・[03-structure.md](03-structure.md)（構成・構築順序）に基づき、**Phase 1（MVP）** でやるべきタスクを一覧化したものです。AI／エージェントや開発者が進捗を追いやすいよう、チェックリスト形式にしています。

---

## 前提・参照

- **Phase 1 必須機能**: ホワイトリスト検索、URL提案提出、AIプロファイリング、シンプル投票、ブロックチェーン記録、報酬分配、投票UI（[01-requirements.md](01-requirements.md) 必須機能と非実装機能の明確化）
- **構築順序**: 03-structure 推奨順 — ①infra → ②contracts → ③マイクロサービス → ④ai-oracle → ⑤web → ⑥gateway
- **技術スタック**: 02-design のコンポーネント・API・DBスキーマに準拠

---

## 1. インフラ（infra）

| # | タスク | 状態 | 備考 |
|---|--------|:----:|------|
| I1 | `infra/compose.yml` で PostgreSQL, Redis, IPFS(Kubo), Kong, Airflow を定義し `docker compose up -d` で起動できるようにする | ✅ | 既存 compose.yml を 02-design のサービス構成に合わせて拡張 |
| I2 | Kong のルーティング設定（`kong.yml`）で `/api/v1/*` を各マイクロサービスに振り分ける | ✅ | 基本ルート済み。パス別振り分けは今後検討 |
| I3 | 開発用の環境変数・シークレットの例（`.env.example`）を用意する | ✅ | DB接続・Redis・RPC 等 |
| I4 | （任意）K8s マニフェストのひな型を `infra/k8s/` に用意する | ⬜ | ステージング／本番用 |

---

## 2. スマートコントラクト（contracts）

| # | タスク | 状態 | 備考 |
|---|--------|:----:|------|
| C1 | 提案レジストリ: `submitProposal(url, stakingAmount, metadata)` と `getProposal(proposalId)` を実装する | ✅ | 02-design の Proposal 構造体に準拠 |
| C2 | 投票レジストリ: `recordVote(proposalId, vote, signature)` と `getVotes(proposalId)` を実装する | ✅ | Vote 構造体、重複投票防止 |
| C3 | 分類・報酬: `finalizeClassification(proposalId, classification, reportHash)` と `distributeRewards(proposalId, recipients, amounts)` を実装する | ⬜ | 02-design のインターフェース |
| C4 | ホワイトリスト／ブラックリスト: `addToWhitelist` / `removeFromWhitelist`、`addToBlacklist` / `removeFromBlacklist`、`isWhitelisted` / `isBlacklisted` を実装する | ⬜ | 02-design のストレージスキーマ |
| C5 | Foundry テストとデプロイスクリプトを追加し、Scroll テストネット用 RPC を `foundry.toml` に設定する | ⬜ | 02-design L2 Scroll (zkEVM) |
| C6 | ビルド成果物（ABI）を `packages/` にエクスポートする仕組みを用意する | ⬜ | 他サービスから参照 |

---

## 3. 共有パッケージ（packages）

| # | タスク | 状態 | 備考 |
|---|--------|:----:|------|
| P1 | `packages/types` または同等で、提案・投票・検索結果の共通型定義を用意する | ⬜ | 02-design の API レスポンス型 |
| P2 | contracts の ABI を格納するディレクトリを用意し、proposal-service 等から参照できるようにする | ⬜ | C6 と連携 |

---

## 4. ユーザーサービス（user-service）

| # | タスク | 状態 | 備考 |
|---|--------|:----:|------|
| U1 | ヘルスチェック `GET /health` を維持する | ✅ | 既存 main.go |
| U2 | 認証エンドポイント（例: ウォレット署名検証・JWT 発行）の設計と実装 | ⬜ | 02-design 認証・認可 |
| U3 | ユーザー／キュレーター情報の取得 API（必要に応じて DB 接続） | ⬜ | Phase 1 では最小限で可 |

---

## 5. 提案サービス（proposal-service）

| # | タスク | 状態 | 備考 |
|---|--------|:----:|------|
| S1 | **検索 API**: `GET /api/v1/search` を実装する（q, domain, trust_score_min/max, classification_date のフィルタ、< 500ms 目標） | ✅ | 既存 search モジュールを 02-design のレスポンス形式に揃える |
| S2 | 検索バックエンドに Redis 検索インデックスを導入し、ホワイトリストのみ検索・ブラックリスト除外を保証する | ⬜ | 02-design 検索エンジン、ブルームフィルタ検討 |
| S3 | **提案提出**: `POST /api/v1/proposals` を実装する（URL, staking_amount, metadata）。最小ステーキング検証、一意ID・タイムスタンプ、状態「AI分析待機中」 | ✅ | 要件2、02-design 提案管理 |
| S4 | `GET /api/v1/proposals/:id` で提案詳細（ステータス、プロファイリングレポート参照、投票ラウンド情報）を返す | ⬜ | 02-design |
| S5 | 提案のステートマシン（awaiting_ai_analysis → voting_ready → voting_active → consensus_reached）を実装する | ⬜ | 02-design ステートマシン |
| S6 | **投票 API**: `POST /api/v1/votes` と `GET /api/v1/proposals/:id/votes` を実装する（投票記録・分布・コンセンサス表示） | ⬜ | 要件4, 9、02-design 投票エンジン |
| S7 | コンセンサス計算（ホワイトリスト >50%、ブラックリスト >66%、結論不可）を実装する | ⬜ | 02-design コンセンサスルール、要件15 |
| S8 | **報酬計算**: `GET /api/v1/proposals/:id/rewards` を実装する（正投票者の基本報酬、Phase 1 では異端の強みは簡易 or スキップ可） | ⬜ | 要件5、02-design 報酬分配 |
| S9 | PostgreSQL スキーマを 02-design に合わせて導入する（proposals, votes, profiling_reports, rewards, whitelist, blacklist, audit_logs, curator_metrics） | ✅ | 02-design データベーススキーマ |
| S10 | ブロックチェーン連携: 提案提出・投票・分類確定時にオンチェーン記録を呼び出す（contracts の ABI 使用） | ⬜ | 要件6、02-design ブロックチェーンレイヤー |
| S11 | 分類確定時にホワイトリスト／ブラックリストと検索インデックスを更新する | ⬜ | 02-design フロー最終段 |

---

## 6. AI オラクル（ai-oracle）

| # | タスク | 状態 | 備考 |
|---|--------|:----:|------|
| A1 | ヘルスチェックを維持する | ✅ | 既存 main.py |
| A2 | データ収集パイプライン: SSL証明書・WHOIS・サーバー挙動のコレクターを実装する（失敗時は最大3回リトライ、欠落は文書化） | ⬜ | 要件3, 7、02-design データ収集 |
| A3 | （Phase 1 は軽量で可）IDS データ統合のスタブまたは簡易実装 | ⬜ | 要件7 |
| A4 | データバリデーターとリスクスコアラー（0–100、信頼区間）を実装する | ⬜ | 要件3, 8、02-design リスクスコア |
| A5 | 異常検知（ルールベース: 新規ドメイン、証明書不整合等）を実装する | ⬜ | 要件8、02-design 異常検知 |
| A6 | プロファイリングレポートを生成し、IPFS または Cloud Storage に保存してハッシュを返す | ⬜ | 02-design プロファイリングレポートスキーマ |
| A7 | proposal-service または Airflow から「提案ID に対するプロファイリング実行」をトリガーできる API/タスクを用意する | ⬜ | 02-design コンポーネント相互作用 |
| A8 | Celery ワーカーと Redis ブローカーを導入し、重い収集・レポート生成を非同期で実行する | ⬜ | 02-design ai-oracle 構成 |

---

## 7. オーケストレーション（Airflow）

| # | タスク | 状態 | 備考 |
|---|--------|:----:|------|
| F1 | 「AI分析待機中」の提案をポールし、ai-oracle のプロファイリング処理をキックする DAG を定義する | ⬜ | 02-design フロー |
| F2 | （任意）投票ラウンド終了を検知してコンセンサス計算・報酬計算をトリガーする DAG | ⬜ | バッチ運用 |

---

## 8. フロントエンド（apps/web）

| # | タスク | 状態 | 備考 |
|---|--------|:----:|------|
| W1 | ホワイトリスト検索 UI: 検索クエリ・フィルタ入力と結果一覧（信頼スコア、分類日、投票数）、結果クリックで URL へ遷移 | ✅ | 既存 index.vue を 02-design の検索仕様に合わせて完成させる |
| W2 | 検索結果がホワイトリストのみであること、およびブラックリスト警告表示がないことを確認する | ⬜ | 要件1 |
| W3 | 提案提出ページ: URL・ステーキング額・メタデータ入力と `POST /api/v1/proposals` 呼び出し、成功時は提案ID・ステータス表示 | ⬜ | 要件2、02-design 提案管理 |
| W4 | キュレーター用投票 UI: アクティブな提案一覧、プロファイリングレポート・リスクスコア・異常表示、ホワイトリスト／ブラックリスト／棄権の選択と送信 | ⬜ | 要件9、02-design 投票インターフェース |
| W5 | 投票ラウンドの残り時間・現在の投票数の表示 | ⬜ | 要件9 |
| W6 | ゲートウェイ経由で API を呼ぶようにし、必要なら認証（JWT/署名）を組み込む | ⬜ | 02-design ゲートウェイ・認証 |

---

## 9. API ゲートウェイ（gateway / Kong）

| # | タスク | 状態 | 備考 |
|---|--------|:----:|------|
| G1 | `/api/v1/search*` → proposal-service、`/api/v1/proposals*` → proposal-service、`/api/v1/votes*` → proposal-service にルーティングする | ⬜ | I2 と統合 |
| G2 | user-service 向けルート（認証等）を追加する | ⬜ | U2 と連携 |
| G3 | レート制限プラグインを有効化し、要件11 に沿ったポリシーを設定する | ⬜ | 02-design エラーハンドリング |

---

## 10. 横断・品質

| # | タスク | 状態 | 備考 |
|---|--------|:----:|------|
| Q1 | API エラーレスポンス形式を 02-design に合わせる（code, message, details, timestamp） | ⬜ | 全サービス |
| Q2 | 検索レイテンシ < 500ms を満たすための計測とチューニング（Redis インデックス・キャッシュ） | ⬜ | 要件1.7, 11.3 |
| Q3 | 監査ログ: 提案作成・投票・分類確定時に audit_logs に記録する | ⬜ | 要件14、02-design 監査ログ |
| Q4 | （推奨）主要フローの E2E テストと、提案・投票・報酬のユニットテストを追加する | ⬜ | 02-design テスト戦略 |

---

## 進捗の付け方

- **✅** 実装済み・受け入れ済み
- **⬜** 未着手
- **🔄** 作業中（必要に応じて列を追加して担当・ブランチをメモ）

定期的に 01 / 02 / 03 と照らしてスコープを確認し、Phase 2（異端の強み、IDS 強化、ブラウザ拡張等）は本タスク一覧の反映後に別セクションで追加することを推奨します。
