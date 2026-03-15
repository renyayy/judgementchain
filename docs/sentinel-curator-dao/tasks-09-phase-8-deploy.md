# Phase 8: デプロイメント & ドキュメント（詳細タスク）

design.md の「デプロイメントアーキテクチャ」に基づき、Docker 化・本番デプロイ・ドキュメント・監視を整備します。

---

## 8.1 Docker コンテナ化

### 8.1.1 バックエンド Dockerfile

- **目的**: バックエンドを再現可能なコンテナイメージでビルド・実行する。
- **実施内容**:
  - ベースイメージ: node:20-alpine 等。WORKDIR /app。package.json と package-lock.json をコピーし npm ci。src をコピーし npm run build。本番用に node dist/index.js で起動。マルチステージでビルド用と実行用を分けても可。
  - 環境変数はランタイムで注入（ENV でデフォルトのみ）。DATABASE_URL, PORT, CONTRACT_ADDRESS, SEPOLIA_RPC_URL 等をドキュメントに列挙。
  - .dockerignore で node_modules, .env, tests を除外。
- **完了条件**: docker build でイメージがビルドし、docker run でアプリが起動する。

### 8.1.2 フロントエンド Dockerfile

- **目的**: Next.js を本番用にビルドしたコンテナを用意する。
- **実施内容**:
  - Next.js の公式 Docker 例に従う。node で npm run build し、standalone 出力を使う場合は copy .next/standalone と .next/static。ポート 3000 を EXPOSE。
  - 環境変数: NEXT_PUBLIC_API_URL 等、ビルド時または実行時に必要なものをドキュメントに記載。
  - .dockerignore で .next, node_modules を除外。
- **完了条件**: コンテナから Next が起動し、バックエンド API を呼べる。

### 8.1.3 docker-compose.yml 作成

- **目的**: 開発・検証用に DB・バックエンド・フロントを一括起動する（design.md 開発環境）。
- **実施内容**:
  - サービス: postgres（2.1 のイメージと環境変数）、backend（8.1.1 のイメージ、DATABASE_URL で postgres に接続）、frontend（8.1.2 のイメージ、API URL は backend のサービス名）。必要なら volumes で永続化。
  - ローカル用に .env を読み込む。Sepolia はホストの RPC URL を渡すか、コンテナ内で別設定。
  - README に `docker compose up -d` の手順を記載。
- **完了条件**: docker compose up で DB・バックエンド・フロントが起動し、ブラウザから利用できる。

---

## 8.2 本番環境デプロイ

### 8.2.1 Cloud SQL セットアップ

- **目的**: 本番用 PostgreSQL をマネージドで運用する（design.md 本番環境）。
- **実施内容**:
  - GCP で Cloud SQL for PostgreSQL インスタンスを作成。プライベート IP または Public IP + 承認ネットワーク。データベースとユーザーを作成し、DATABASE_URL を発行。
  - マイグレーションは CI または手動で実行。バックアップとメンテナンスウィンドウを設定。
  - 秘密情報は Secret Manager に格納し、Cloud Run から参照する形を推奨。
- **完了条件**: 本番用 DB が存在し、マイグレーションが適用されている。

### 8.2.2 Cloud Run デプロイ (バックエンド)

- **目的**: バックエンド API をサーバーレスコンテナとして運用する。
- **実施内容**:
  - 8.1.1 のイメージを GCR または Artifact Registry に push。Cloud Run でサービスを作成し、イメージを指定。環境変数で DATABASE_URL, CONTRACT_ADDRESS, SEPOLIA_RPC_URL 等を設定（Secret Manager 連携）。
  - 最小インスタンス 0、最大 10、メモリ・CPU を調整。VPC で Cloud SQL に接続する場合は Connector または VPC ピアリングを設定。
  - ヘルスチェックパス /health を設定。
- **完了条件**: Cloud Run の URL で API が応答する。

### 8.2.3 Vercel デプロイ (フロントエンド)

- **目的**: Next.js を Vercel でホストする（design.md）。
- **実施内容**:
  - リポジトリを Vercel に連携。ルートまたは frontend ディレクトリを指定。ビルドコマンド npm run build、出力ディレクトリ .next。環境変数 NEXT_PUBLIC_API_URL に Cloud Run の URL を設定。
  - プレビュー環境と本番環境を分離。本番のみに Secret を設定。
- **完了条件**: Vercel の URL でフロントが表示され、API を呼べる。

### 8.2.4 環境変数設定

- **目的**: 本番・ステージングで必要な変数を漏れなく管理する。
- **実施内容**:
  - 一覧表を作成: 変数名、説明、例、必須/任意。バックエンド: DATABASE_URL, PORT, NODE_ENV, CONTRACT_ADDRESS, SEPOLIA_RPC_URL, WALLET_PRIVATE_KEY（または KMS）。フロント: NEXT_PUBLIC_API_URL。DB のマイグレーション用に別の DATABASE_URL も記載。
  - 本番では平文をコミットせず、Secret Manager / Vercel Secrets を使用。ドキュメントに「どこに何を設定するか」を記載。
- **完了条件**: ドキュメントを見れば本番環境を再現できる。

---

## 8.3 ドキュメント作成

### 8.3.1 API ドキュメント (OpenAPI/Swagger)

- **目的**: API の契約を明文化し、フロント・第三者開発が参照できるようにする。
- **実施内容**:
  - OpenAPI 3.0 の YAML または JSON を作成。paths: /api/search, /api/proposals, /api/proposals/{id}, /api/votes, /api/proposals/{id}/rewards 等。各エンドポイントの request/response とエラーを記載。design.md のレスポンス例を反映。
  - Swagger UI を /api-docs で提供するか、静的ファイルで配布。バックエンドに swagger-ui-express を追加しても可。
- **完了条件**: OpenAPI が公開され、主要エンドポイントがドキュメント化されている。

### 8.3.2 スマートコントラクト ドキュメント

- **目的**: コントラクトのインターフェースとデプロイ情報を残す。
- **実施内容**:
  - 関数一覧: submitProposal, recordVote, finalizeClassification, distributeRewards, isWhitelisted, isBlacklisted の引数・戻り値・挙動。イベントの説明。デプロイ先ネットワーク（Sepolia）とアドレス。`forge verify-contract` で Etherscan にソースを公開している場合はリンクを記載。
- **完了条件**: 開発者がコントラクトの使い方をドキュメントだけで理解できる。

### 8.3.3 セットアップガイド

- **目的**: 新規開発者がローカルで環境を立ち上げられるようにする。
- **実施内容**:
  - 前提: Node.js バージョン、Docker、Git、Foundry（forge, anvil, cast）。リポジトリの clone。backend / frontend の依存インストール、contracts は `forge build`。.env のコピーと値の設定。DB の起動とマイグレーション。バックエンド・フロント・Anvil（必要時）の起動手順。テストは `forge test`（コントラクト）、npm test（API 等）。
  - トラブルシューティング: よくあるエラーと対処（ポート競合、DB 接続失敗、RPC 制限等）。
- **完了条件**: 新規メンバーが README とセットアップガイドに従ってローカル環境を構築できる。

### 8.3.4 ユーザーガイド

- **目的**: エンドユーザー（検索者・提案者・キュレーター）がアプリの使い方を理解できるようにする。
- **実施内容**:
  - 検索の仕方、URL の提案方法（ステーキングの説明）、投票の仕方（ホワイトリスト/ブラックリスト/棄権）、報酬の受け取り方。ウォレット接続とネットワーク（Sepolia）の説明。用語集（DAO、提案、キュレーター等）は requirements.md を参照。
- **完了条件**: ユーザーガイドを公開し、主要操作が説明されている。

---

## 8.4 監視・ロギング設定

### 8.4.1 Cloud Logging 設定

- **目的**: 本番のログを集約し、検索・アラートに使う（design.md）。
- **実施内容**:
  - Cloud Run は標準で Cloud Logging に送信。ログレベル（info, error）を統一。構造化ログ（JSON）に request_id, user_id 等を含めると追跡しやすい。
  - 3.7.2 のロギングミドルウェアの出力がそのまま Cloud Logging に流れるようにする。
- **完了条件**: GCP コンソールでログが確認でき、レベル別にフィルタできる。

### 8.4.2 Cloud Monitoring 設定

- **目的**: メトリクスとダッシュボードで健全性を把握する。
- **実施内容**:
  - Cloud Run のリクエスト数、レイテンシ、エラー率をダッシュボードに表示。カスタムメトリクス（提案数、投票数等）を送信してもよい。
  - アラートは 8.4.3 で設定。
- **完了条件**: 主要メトリクスが可視化されている。

### 8.4.3 アラート設定

- **目的**: 障害や異常を早期に検知する。
- **実施内容**:
  - 条件例: エラー率が N% 超、5xx が連続、レイテンシが閾値超。通知先: Email、Slack、PagerDuty 等。Cloud Monitoring のアラートポリシーで設定。
  - DB 接続失敗や RPC 障害を検知するアラートも検討。
- **完了条件**: テストでアラートが発火し、通知が届くことを確認できる。
