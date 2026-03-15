# Phase 2: データベーススキーマ実装（詳細タスク）

design.md の「データモデル」および「データベーススキーマ (PostgreSQL)」に完全に準拠したスキーマを実装します。要件2・4・5・6（提案、投票、報酬、オンチェーン記録のオフチェーン補完）を支える基盤です。

---

## 2.1 提案テーブル実装

### 2.1.1 proposals テーブル作成

- **目的**: URL提案のメタデータとライフサイクルを保持する（要件2: URL提案提出メカニズム）。
- **参照**: design.md の proposals スキーマ。
- **実施内容**:
  - カラム定義:
    - `id`: UUID, PRIMARY KEY。
    - `blockchain_id`: VARCHAR(255), UNIQUE NOT NULL（オンチェーン提案ID、例: bytes32 の hex 文字列）。
    - `url`: VARCHAR(2048) NOT NULL。
    - `submitter_address`: VARCHAR(255) NOT NULL。
    - `staking_amount`: BIGINT NOT NULL（wei 等の最小単位）。
    - `status`: VARCHAR(50) NOT NULL（例: `awaiting_profiling`, `voting_active`, `consensus_reached`, `finalized`, `inconclusive`）。
    - `classification`: VARCHAR(50)（finalized 時: `whitelist` / `blacklist` / `inconclusive`）。
    - `submitted_at`: TIMESTAMP NOT NULL。
    - `finalized_at`: TIMESTAMP（NULL 可）。
    - `risk_score`: SMALLINT（プロファイリング結果の 0–100）。
    - `created_at`: TIMESTAMP DEFAULT CURRENT_TIMESTAMP。
  - ステートマシン（design.md）: `awaiting_profiling → voting_active → consensus_reached → finalized`。`inconclusive` の場合は結論不可で終了。
- **完了条件**: マイグレーション実行後、テーブルが存在し上記カラムがすべて存在する。

### 2.1.2 インデックス作成 (status, url)

- **目的**: 提案一覧のステータス絞り込みと、URL 重複チェック・検索を高速化する。
- **実施内容**:
  - `CREATE INDEX idx_proposals_status ON proposals(status);`
  - `CREATE INDEX idx_proposals_url ON proposals(url);`
  - 必要に応じて `(submitter_address)` のインデックスを追加（提出者別一覧用）。
- **完了条件**: 該当クエリでインデックスが使用されることを EXPLAIN で確認できる（後続 Phase 3 でクエリを実装後でも可）。

### 2.1.3 マイグレーションスクリプト

- **目的**: 上記を再現可能なマイグレーションとして残す。
- **実施内容**:
  - Knex: `knex migrate:make create_proposals_table` でファイルを作成し、`up` でテーブル・インデックス作成、`down` で DROP。
  - Prisma: `prisma migrate dev --name create_proposals` でスキーマからマイグレーション生成。
- **完了条件**: `migrate:up` および `migrate:down`（または rollback）が問題なく実行できる。

---

## 2.2 投票テーブル実装

### 2.2.1 votes テーブル作成

- **目的**: キュレーターの投票をオフチェーンでも保持し、一覧・コンセンサス計算に使う（要件4: 分散投票）。
- **参照**: design.md の votes スキーマ。
- **実施内容**:
  - カラム定義:
    - `id`: UUID, PRIMARY KEY。
    - `blockchain_id`: VARCHAR(255), UNIQUE NOT NULL（オンチェーン投票ID）。
    - `proposal_id`: UUID NOT NULL, REFERENCES proposals(id)。
    - `voter_address`: VARCHAR(255) NOT NULL。
    - `vote`: VARCHAR(50) NOT NULL（`whitelist` / `blacklist` / `abstain`）。
    - `voted_at`: TIMESTAMP NOT NULL。
    - `created_at`: TIMESTAMP DEFAULT CURRENT_TIMESTAMP。
  - 要件4: 投票・タイムスタンプ・投票者アドレスを記録。オンチェーンと整合するため blockchain_id を保持。
- **完了条件**: マイグレーション実行後、外部キーで proposals を参照でき、テーブルが存在する。

### 2.2.2 インデックス作成 (proposal_id)

- **目的**: 提案ごとの投票一覧取得を高速化する。
- **実施内容**:
  - `CREATE INDEX idx_votes_proposal_id ON votes(proposal_id);`
  - 重複投票防止のため、`(proposal_id, voter_address)` の UNIQUE 制約を検討（1提案1投票）。
- **完了条件**: マイグレーションに含まれ、適用できる。

### 2.2.3 マイグレーションスクリプト

- **目的**: votes の作成・削除をバージョン管理する。
- **実施内容**: 2.1.3 と同様に、votes 用のマイグレーションファイルを作成し、up/down を実装。
- **完了条件**: ロールバック後再適用しても一貫した状態になる。

---

## 2.3 ホワイトリスト/ブラックリストテーブル実装

### 2.3.1 whitelist テーブル作成

- **目的**: 信頼できるURLのリストを保持し、検索エンジンがホワイトリスト内のみを返すようにする（要件1: ホワイトリスト検索エンジン）。
- **参照**: design.md の whitelist スキーマ。
- **実施内容**:
  - カラム定義:
    - `id`: UUID, PRIMARY KEY。
    - `url`: VARCHAR(2048) NOT NULL UNIQUE。
    - `domain`: VARCHAR(255) NOT NULL（検索・フィルタ用）。
    - `classification_date`: TIMESTAMP NOT NULL。
    - `trust_score`: SMALLINT（表示用。設計の trust_score に相当）。
    - `vote_count`: INT（投票数）。
    - `created_at`: TIMESTAMP DEFAULT CURRENT_TIMESTAMP。
  - 要件1: 検索結果に分類信頼スコア・最終分類日・投票数を表示するため、これらのカラムを用意。
- **完了条件**: テーブルが存在し、検索API（Phase 3）でこのテーブルのみを検索対象にできる。

### 2.3.2 blacklist テーブル作成

- **目的**: 悪意のある/疑わしいURLを保持し、検索結果から除外する（要件1: ブラックリスト除外）。
- **参照**: design.md の blacklist スキーマ。
- **実施内容**:
  - カラム定義:
    - `id`: UUID, PRIMARY KEY。
    - `url`: VARCHAR(2048) NOT NULL UNIQUE。
    - `domain`: VARCHAR(255) NOT NULL。
    - `classification_date`: TIMESTAMP NOT NULL。
    - `risk_score`: SMALLINT。
    - `vote_count`: INT。
    - `created_at`: TIMESTAMP DEFAULT CURRENT_TIMESTAMP。
  - 検索時は whitelist のみを対象とし、blacklist は「除外」および管理用。
- **完了条件**: テーブルが存在し、同じ URL が whitelist と blacklist の両方に存在しないよう運用・制約で担保する（必要ならアプリ層でチェック）。

### 2.3.3 インデックス作成 (domain, url)

- **目的**: ドメイン・URL による検索・フィルタを高速化する（design.md GET /api/search の domain パラメータ）。
- **実施内容**:
  - whitelist: `CREATE INDEX idx_whitelist_domain ON whitelist(domain);`。url は UNIQUE で既にインデックスされる場合あり。
  - blacklist: 同様に `idx_blacklist_domain`。
- **完了条件**: マイグレーションに含まれ、適用できる。

---

## 2.4 報酬テーブル実装

### 2.4.1 rewards テーブル作成

- **目的**: 提案ごとの報酬分配先と金額を記録する（要件5: 分類実行と報酬分配）。
- **参照**: design.md の rewards スキーマ。
- **実施内容**:
  - カラム定義:
    - `id`: UUID, PRIMARY KEY。
    - `proposal_id`: UUID NOT NULL, REFERENCES proposals(id)。
    - `recipient_address`: VARCHAR(255) NOT NULL。
    - `reward_amount`: BIGINT NOT NULL。
    - `reward_type`: VARCHAR(50) NOT NULL（例: `curator`, `submitter`）。
    - `distributed_at`: TIMESTAMP（オンチェーンで実際に送金した時刻）。
    - `created_at`: TIMESTAMP DEFAULT CURRENT_TIMESTAMP。
  - 要件5: 正しく投票したキュレーターと、提案が有効だった場合の提出者にトークンを分配する。このテーブルは分配計算結果とオンチェーン実行の対応を残す。
- **完了条件**: テーブルが存在し、proposal_id で報酬一覧を取得できる。

### 2.4.2 インデックス作成 (proposal_id)

- **目的**: 提案ごとの報酬一覧取得を高速化する。
- **実施内容**:
  - `CREATE INDEX idx_rewards_proposal_id ON rewards(proposal_id);`
- **完了条件**: マイグレーションに含まれ、適用できる。

### 2.4.3 マイグレーションスクリプト

- **目的**: whitelist, blacklist, rewards の作成・削除をバージョン管理する。
- **実施内容**: 2.1.3 / 2.2.3 と同様に、複数テーブルを1本のマイグレーションにまとめるか、テーブルごとに分割する。down では依存関係の逆順で DROP（rewards → votes → proposals; whitelist / blacklist は他テーブルと独立）。
- **完了条件**: 新規環境で全マイグレーションを実行した際に、design.md の全テーブルが作成され、ロールバック後はクリーンな状態になる。
