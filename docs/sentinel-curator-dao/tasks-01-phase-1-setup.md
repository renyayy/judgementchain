# Phase 1: プロジェクト初期化とセットアップ（詳細タスク）

requirements.md の「必須機能（MVP）」および design.md の「デプロイメントアーキテクチャ」に基づく環境構築タスクです。

---

## 1.1 プロジェクトリポジトリ初期化

### 1.1.1 Git リポジトリ作成

- **目的**: バージョン管理の基点を用意する。
- **実施内容**:
  - 既存リポジトリの場合はスキップ可。新規の場合は `git init` を実行。
  - メインブランチ名を決める（例: `main`）。
  - リモートの登録が必要なら `git remote add` を実施。
- **完了条件**: `git status` でクリーンな状態が確認できる。

### 1.1.2 .gitignore 設定

- **目的**: ビルド成果物・依存・秘密情報をリポジトリに含めない。
- **実施内容**:
  - Node: `node_modules/`, `npm-debug.log`, `.env`, `.env.local` 等。
  - Next.js: `.next/`, `out/`。
  - TypeScript: `*.tsbuildinfo`。
  - テスト: `coverage/`。
  - Foundry: `cache/`, `out/`（必要に応じて一部はコミット方針を検討）。
  - IDE: `.idea/`, `.vscode/`（共有したい設定は例外とする）。
  - OS: `.DS_Store`, `Thumbs.db`。
- **参照**: design.md の開発環境（Docker Compose、Foundry）で使うパスも考慮する。

### 1.1.3 README.md 作成

- **目的**: リポジトリの概要・セットアップ手順を記載する。
- **実施内容**:
  - プロジェクト名と短文説明（Sentinel Curator DAO の概要）。
  - 技術スタック（Next.js, Express, PostgreSQL, Sepolia, Solidity）。
  - 前提条件（Node.js バージョン、Docker 等）。
  - ローカル起動手順（依存インストール、DB・マイグレーション、フロント・バックエンド・Foundry の起動）。
  - テストの実行方法。
  - 仕様書への参照（`.kiro/specs/sentinel-curator-dao/`）。

---

## 1.2 バックエンド環境セットアップ

### 1.2.1 Node.js プロジェクト初期化 (package.json)

- **目的**: バックエンド用の Node プロジェクトと依存を定義する。
- **実施内容**:
  - バックエンド用ディレクトリを作成（例: `backend/` または `packages/backend/`）。
  - `npm init -y` で package.json を生成。
  - 依存: `express`, `cors`, `dotenv`。dev: `typescript`, `ts-node`, `@types/node`, `@types/express`, `nodemon`（任意）。
  - scripts: `"build": "tsc"`, `"start": "node dist/index.js"`, `"dev": "nodemon --exec ts-node src/index.ts"` 等。
- **設計との対応**: design.md の「バックエンド API (Express + Node.js)」を実装する土台。

### 1.2.2 TypeScript 設定 (tsconfig.json)

- **目的**: バックエンドを TypeScript でビルド・開発する。
- **実施内容**:
  - `tsconfig.json` を作成。`target: "ES2020"`, `module: "commonjs"`, `outDir: "dist"`, `rootDir: "src"`, `strict: true`。
  - `include: ["src/**/*"]`, `exclude: ["node_modules", "dist"]`。
  - 必要に応じて path alias（例: `@/` → `src/`）を設定。
- **完了条件**: `npm run build` でコンパイルが通る。

### 1.2.3 Express アプリケーション基本構造

- **目的**: API のエントリポイントとルーティングの骨組みを作る。
- **実施内容**:
  - `src/index.ts`: Express アプリ作成、`express.json()` ミドルウェア、CORS 設定、ヘルスチェック用 `GET /health`。
  - ルートのマウント: 例 `app.use('/api', apiRouter)`。今後 `/api/search`, `/api/proposals`, `/api/votes`, `/api/rewards` を追加する想定（design.md）。
  - ポートは環境変数 `PORT` から取得（例: デフォルト 4000）。
- **設計との対応**: design.md の「コンポーネントとインターフェース」で定義された API パスを後続タスクで実装。

### 1.2.4 環境変数設定 (.env.example)

- **目的**: 必要な環境変数を文書化し、ローカル開発用のテンプレートを提供する。
- **実施内容**:
  - `PORT`: バックエンドのポート。
  - `DATABASE_URL`: PostgreSQL 接続文字列。
  - `NODE_ENV`: `development` / `production`。
  - ブロックチェーン: `SEPOLIA_RPC_URL`, `CONTRACT_ADDRESS`, `PRIVATE_KEY`（またはウォレット関連）は後続で追加。
  - `.env.example` にキーのみ記載し、値はプレースホルダー（例: `your_database_url`）。README に「.env を .env.example をコピーして作成し、値を埋める」と記載。

---

## 1.3 フロントエンド環境セットアップ

### 1.3.1 Next.js プロジェクト初期化

- **目的**: 検索UI・投票インターフェース・提案提出フォームを載せる Next.js アプリを用意する（design.md）。
- **実施内容**:
  - `npx create-next-app@latest` で TypeScript、App Router、ESLint を有効化。
  - プロジェクト名・ディレクトリはリポジトリ構成に合わせる（例: `frontend/` またはルートで `app/` を使用）。
- **完了条件**: `npm run dev` で開発サーバーが起動し、トップページが表示される。

### 1.3.2 TypeScript 設定

- **目的**: フロントエンドの型チェックとビルドを有効化する。
- **実施内容**:
  - create-next-app で生成された `tsconfig.json` をそのまま利用するか、`strict: true` を確認。
  - パスエイリアス（例: `@/components`）が使えることを確認。
- **完了条件**: `npm run build` が成功する。

### 1.3.3 基本的なレイアウトコンポーネント

- **目的**: 全ページで共通するレイアウトとナビゲーションの土台を作る。
- **実施内容**:
  - `app/layout.tsx`: ルートレイアウト（メタデータ、フォント、共通スタイル）。
  - 共通ヘッダー/フッターまたはナビゲーションコンポーネントを作成し、検索・提案提出・投票・ダッシュボードへのリンクを配置（リンク先は後続で実装）。
  - 要件7（キュレーターアクセスと投票インターフェース）を満たすための入口を用意。
- **設計との対応**: design.md の「フロントエンド」: 検索UI、投票インターフェース、提案提出フォーム。

---

## 1.4 データベース環境セットアップ

### 1.4.1 PostgreSQL Docker コンテナ設定

- **目的**: ローカルで PostgreSQL を再現可能に動かす（design.md 開発環境）。
- **実施内容**:
  - `docker-compose.yml` に `postgres` サービスを定義。イメージ: `postgres:15-alpine`。環境変数: `POSTGRES_USER`, `POSTGRES_PASSWORD`, `POSTGRES_DB`。ポート: `5432:5432`。ボリュームでデータ永続化。
  - `backend/.env` の `DATABASE_URL` を `postgresql://user:password@localhost:5432/dbname` 形式で設定。
- **完了条件**: `docker compose up -d postgres` で起動し、`psql` または DB クライアントで接続できる。

### 1.4.2 マイグレーションツール設定 (Knex.js または Prisma)

- **目的**: スキーマをバージョン管理し、再現可能に適用する。
- **実施内容**:
  - Knex.js の場合: `knex init` で `knexfile.ts` を作成。環境別（development 等）に `client: 'pg'`, `connection: process.env.DATABASE_URL` を設定。マイグレーション用ディレクトリ（例: `migrations/`）を用意。
  - Prisma の場合: `prisma init` で `schema.prisma` を作成。`datasource db` に `url = env("DATABASE_URL")` を設定。
  - Phase 2 でスキーマを実装するため、ここでは「マイグレーションを1本実行できる」状態までにする。
- **完了条件**: 空のマイグレーションまたは初期マイグレーションを実行し、エラーが出ない。

### 1.4.3 初期スキーマ作成

- **目的**: Phase 2 の前段として、テーブルが存在する最小構成でもよいので DB が使える状態にする。
- **実施内容**:
  - design.md の「データベーススキーマ (PostgreSQL)」を参照し、Phase 2 で詳細に実装する前提で、ここでは「1テーブル（例: `proposals` の最小カラムのみ）を作成するマイグレーション」でも可。または Phase 2 と統合し、1.4.3 は「マイグレーション実行手順の確認」に限定してもよい。
- **完了条件**: マイグレーション実行後、該当テーブルが DB に存在する。

---

## 1.5 スマートコントラクト環境セットアップ

### 1.5.1 Foundry プロジェクト初期化

- **目的**: Solidity スマートコントラクトの開発・テスト・デプロイ環境を用意する（design.md: Sepolia テストネット）。
- **実施内容**:
  - コントラクト用ディレクトリ（例: `contracts/`）で `forge init` を実行。生成される `src/`（Solidity）、`test/`、`script/`、`foundry.toml` を確認する。
  - Foundry は Rust 製のため Node 不要。Solidity バージョンは `foundry.toml` の `solc_version` で指定（例: `"0.8.19"`）。
- **完了条件**: `forge build` が成功する。

### 1.5.2 Solidity コンパイラ設定

- **目的**: 使用する Solidity バージョンと最適化を統一する。
- **実施内容**:
  - `foundry.toml` で `solc_version = "0.8.19"`、`optimizer_runs = 200` 等を設定。`evm_version` が必要なら指定。
  - 設計の「ブロックチェーンレイヤーコンポーネント」で定義された関数（submitProposal, recordVote, finalizeClassification, distributeRewards, isWhitelisted, isBlacklisted）を実装する準備とする。
- **完了条件**: サンプルコントラクトの `forge build` が通る。

### 1.5.3 テストネット設定 (Sepolia)

- **目的**: Sepolia テストネットにデプロイ・接続するための設定を行う（design.md）。
- **実施内容**:
  - デプロイは `forge script script/Deploy.s.sol --rpc-url $SEPOLIA_RPC_URL --broadcast --private-key $PRIVATE_KEY` で実行。RPC URL と秘密鍵は .env から読み、.gitignore 済みであること。
  - .env.example に `SEPOLIA_RPC_URL`、`PRIVATE_KEY` を追加。Faucet の案内を README に記載してもよい。ローカルテスト用には `anvil` で起動するノードを利用する。
- **完了条件**: `forge script script/Deploy.s.sol --rpc-url $SEPOLIA_RPC_URL --broadcast` のようなコマンドが実行可能（実際のデプロイは Phase 4 で実施）。
