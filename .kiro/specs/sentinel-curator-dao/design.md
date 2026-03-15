# Sentinel Curator DAO - 技術設計ドキュメント（最小版）

## 概要

Sentinel Curator DAOは、分散型のURL検証・キュレーションシステムです。DAOメンバーがプロファイリングレポートに基づいてURLの信頼性に投票し、ホワイトリスト/ブラックリストを動的に管理します。

**主要な目標:**
- ホワイトリスト内のURLのみを検索可能な検索エンジン
- DAOメンバーによる分散投票メカニズム
- 基本的なプロファイリング（SSL、WHOIS）
- ブロックチェーンによる不変な記録
- シンプルな報酬分配

**採用技術スタック:**
- **フロントエンド**: Next.js + TypeScript
- **バックエンド**: Node.js + Express + TypeScript
- **データベース**: PostgreSQL
- **ブロックチェーン**: Sepolia テストネット (Solidity)

## アーキテクチャ

### 高レベルシステムアーキテクチャ

```
┌──────────────────────────────────────────────────────┐
│           フロントエンド (Next.js)                    │
│  • 検索UI                                            │
│  • 投票インターフェース                               │
│  • 提案提出フォーム                                   │
└────────────────┬─────────────────────────────────────┘
                 │
┌────────────────▼─────────────────────────────────────┐
│        バックエンド API (Express + Node.js)          │
│  • /api/search - ホワイトリスト検索                  │
│  • /api/proposals - 提案管理                         │
│  • /api/votes - 投票管理                             │
│  • /api/rewards - 報酬計算                           │
└────────────────┬─────────────────────────────────────┘
                 │
┌────────────────▼─────────────────────────────────────┐
│         データレイヤー (PostgreSQL)                   │
│  • proposals テーブル                                │
│  • votes テーブル                                    │
│  • whitelist テーブル                                │
│  • blacklist テーブル                                │
└────────────────┬─────────────────────────────────────┘
                 │
┌────────────────▼─────────────────────────────────────┐
│    ブロックチェーン (Sepolia テストネット)            │
│  • スマートコントラクト (Solidity)                   │
│  • 提案・投票・報酬のオンチェーン記録                 │
└──────────────────────────────────────────────────────┘
```

### コンポーネント相互作用フロー

```
ユーザーがURLを提出
    ↓
[バックエンド] → ステーキング検証 → 提案作成
    ↓
[データ収集] → SSL、WHOIS情報を取得
    ↓
[リスクスコア計算] → 0-100のスコアを算出
    ↓
[ブロックチェーン] → 提案をオンチェーン記録
    ↓
[投票ラウンド開始] → キュレーターが投票可能に
    ↓
キュレーターが投票
    ↓
[コンセンサス計算] → 多数決で結果を決定
    ↓
[報酬計算] → 正投票者に報酬を分配
    ↓
[ホワイトリスト更新] → 検索インデックスを更新
    ↓
ユーザーがホワイトリストURLを検索
```

## コンポーネントとインターフェース

### 1. 検索エンジンコンポーネント

**責務:** ホワイトリストURLをクエリ

**インターフェース:**
```
GET /api/search?q=example&domain=example.com
  レスポンス:
    {
      "results": [
        {
          "url": "https://example.com",
          "domain": "example.com",
          "trust_score": 85,
          "vote_count": 150,
          "last_classified": "2024-01-15T10:30:00Z"
        }
      ],
      "total_count": 42
    }
```

### 2. 提案管理コンポーネント

**責務:** URL提出、ステーキング、提案ライフサイクルを処理

**インターフェース:**
```
POST /api/proposals
  ボディ:
    {
      "url": "https://example.com",
      "staking_amount": "1000000000000000000"
    }
  
  レスポンス:
    {
      "proposal_id": "0x1234...",
      "url": "https://example.com",
      "status": "awaiting_profiling",
      "submitted_at": "2024-01-15T10:00:00Z"
    }

GET /api/proposals/{proposal_id}
  レスポンス:
    {
      "proposal_id": "0x1234...",
      "url": "https://example.com",
      "status": "voting_active",
      "profiling_report": {
        "risk_score": 45,
        "ssl_valid": true,
        "domain_age_days": 1825
      },
      "voting_round": {
        "start_time": "2024-01-15T10:30:00Z",
        "end_time": "2024-01-16T10:30:00Z"
      }
    }
```

**ステートマシン:**
```
awaiting_profiling → voting_active → consensus_reached → finalized
```

### 3. プロファイリングコンポーネント

**責務:** SSL、WHOIS情報を収集してリスクスコアを計算

**プロファイリングレポート:**
```json
{
  "url": "https://example.com",
  "ssl_data": {
    "issuer": "Let's Encrypt",
    "expiration": "2025-01-15T00:00:00Z",
    "certificate_age_days": 365,
    "chain_valid": true
  },
  "whois_data": {
    "domain_age_days": 1825,
    "registrar": "GoDaddy",
    "registration_date": "2020-01-15T00:00:00Z"
  },
  "risk_score": 25
}
```

### 4. 投票エンジンコンポーネント

**責務:** 投票ラウンドとコンセンサス計算を管理

**インターフェース:**
```
POST /api/votes
  ボディ:
    {
      "proposal_id": "0x1234...",
      "vote": "whitelist",
      "signature": "0x..."
    }
  
  レスポンス:
    {
      "vote_id": "0xvote...",
      "proposal_id": "0x1234...",
      "timestamp": "2024-01-15T10:45:00Z"
    }

GET /api/proposals/{proposal_id}/votes
  レスポンス:
    {
      "proposal_id": "0x1234...",
      "total_votes": 150,
      "vote_distribution": {
        "whitelist": 95,
        "blacklist": 45,
        "abstain": 10
      },
      "consensus": {
        "result": "whitelist",
        "confidence": 0.633
      }
    }
```

**コンセンサスルール:**
- ホワイトリスト: > 50% 投票
- ブラックリスト: > 66% 投票
- 結論不可: 定足数未達またはタイ

### 5. 報酬分配コンポーネント

**責務:** 投票精度に基づいて報酬を計算・分配

**報酬計算ロジック:**
```
正しく投票した各キュレーターについて:
  報酬 = (総報酬プール / 正投票者数)
```

**インターフェース:**
```
GET /api/proposals/{proposal_id}/rewards
  レスポンス:
    {
      "proposal_id": "0x1234...",
      "total_reward_pool": "5000000000000000000",
      "distribution": {
        "curator_rewards": "4000000000000000000",
        "submitter_reward": "1000000000000000000"
      }
    }
```

### 6. ブロックチェーンレイヤーコンポーネント

**責務:** 提案、投票、結果をオンチェーン記録

**スマートコントラクトインターフェース (Solidity):**
```solidity
function submitProposal(
  string memory url,
  uint256 stakingAmount
) external returns (bytes32 proposalId);

function recordVote(
  bytes32 proposalId,
  uint8 vote,
  bytes memory signature
) external;

function finalizeClassification(
  bytes32 proposalId,
  uint8 classification
) external;

function distributeRewards(
  bytes32 proposalId,
  address[] memory recipients,
  uint256[] memory amounts
) external;

function isWhitelisted(string memory url) external view returns (bool);
function isBlacklisted(string memory url) external view returns (bool);
```

## データモデル

### データベーススキーマ (PostgreSQL)

```sql
-- 提案テーブル
CREATE TABLE proposals (
  id UUID PRIMARY KEY,
  blockchain_id VARCHAR(255) UNIQUE NOT NULL,
  url VARCHAR(2048) NOT NULL,
  submitter_address VARCHAR(255) NOT NULL,
  staking_amount BIGINT NOT NULL,
  status VARCHAR(50) NOT NULL,
  classification VARCHAR(50),
  submitted_at TIMESTAMP NOT NULL,
  finalized_at TIMESTAMP,
  risk_score SMALLINT,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  INDEX idx_status (status),
  INDEX idx_url (url)
);

-- 投票テーブル
CREATE TABLE votes (
  id UUID PRIMARY KEY,
  blockchain_id VARCHAR(255) UNIQUE NOT NULL,
  proposal_id UUID NOT NULL REFERENCES proposals(id),
  voter_address VARCHAR(255) NOT NULL,
  vote VARCHAR(50) NOT NULL,
  voted_at TIMESTAMP NOT NULL,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  INDEX idx_proposal_id (proposal_id)
);

-- ホワイトリストテーブル
CREATE TABLE whitelist (
  id UUID PRIMARY KEY,
  url VARCHAR(2048) NOT NULL UNIQUE,
  domain VARCHAR(255) NOT NULL,
  classification_date TIMESTAMP NOT NULL,
  trust_score SMALLINT,
  vote_count INT,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  INDEX idx_domain (domain)
);

-- ブラックリストテーブル
CREATE TABLE blacklist (
  id UUID PRIMARY KEY,
  url VARCHAR(2048) NOT NULL UNIQUE,
  domain VARCHAR(255) NOT NULL,
  classification_date TIMESTAMP NOT NULL,
  risk_score SMALLINT,
  vote_count INT,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  INDEX idx_domain (domain)
);

-- 報酬テーブル
CREATE TABLE rewards (
  id UUID PRIMARY KEY,
  proposal_id UUID NOT NULL REFERENCES proposals(id),
  recipient_address VARCHAR(255) NOT NULL,
  reward_amount BIGINT NOT NULL,
  reward_type VARCHAR(50) NOT NULL,
  distributed_at TIMESTAMP,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  INDEX idx_proposal_id (proposal_id)
);
```

### ブロックチェーンストレージスキーマ (Solidity)

```solidity
mapping(bytes32 => Proposal) public proposals;
mapping(bytes32 => Vote[]) public proposalVotes;
mapping(string => bool) public whitelist;
mapping(string => bool) public blacklist;
mapping(bytes32 => RewardDistribution) public rewardDistributions;
```

## エラーハンドリング

### APIエラーレスポンス

```json
{
  "error": {
    "code": "INSUFFICIENT_STAKING",
    "message": "ステーキング額が最小要件を下回っています",
    "details": {
      "required": "1000000000000000000",
      "provided": "500000000000000000"
    }
  }
}
```

**エラーカテゴリ:**
- 検証エラー (400): 無効なURL、ステーキング額不足
- 認証エラー (401): 無効な署名
- 見つからないエラー (404): 提案が見つからない
- 競合エラー (409): 重複提案、既に投票済み
- サーバーエラー (500): データベース接続エラー

## デプロイメントアーキテクチャ

### 開発環境

```
Docker Composeスタック:
├── PostgreSQL (データベース)
├── バックエンド (Node.js + Express)
├── フロントエンド (Next.js 開発サーバー)
├── Sepolia テストネット (ローカルノード)
└── Foundry (スマートコントラクト開発)
```

### 本番環境

```
クラウドデプロイメント:
├── Cloud SQL (PostgreSQL)
├── Cloud Run (バックエンド)
├── Vercel (フロントエンド)
├── Sepolia メインネット
└── Cloud Logging & Monitoring
```

## 正確性プロパティ

### プロパティ1: 検索結果はホワイトリストURLのみを含む

*任意の*検索クエリについて、返されるすべての検索結果はホワイトリストに存在するURLであり、ブラックリストURLは結果に表示されないものとします。

### プロパティ2: 提案ステーキング検証

*任意の*最小要件以下のステーキング額での提案提出について、提案システムは提出を拒否しエラーを返すものとします。

### プロパティ3: コンセンサス計算

*任意の*完了した投票ラウンドについて、投票システムは投票分布としきい値に基づいてコンセンサス分類を計算するものとします。

### プロパティ4: 報酬分配正確性

*任意の*最終化された分類について、実行システムは正しく投票したキュレーターにトークンを分配するものとします。

### プロパティ5: ブロックチェーン不変性

*任意の*オンチェーン保存レコード (提案、投票、分類) について、レコードは不変であり、暗号学的に検証可能であるものとします。
