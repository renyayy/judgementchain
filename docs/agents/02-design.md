<!-- 出典: .kiro/specs/sentinel-curator-dao/design.md -->

# Sentinel Curator DAO - 技術設計ドキュメント

## 概要

Sentinel Curator DAOは、分散型のURL検証・キュレーションシステムです。DAOメンバーがAIプロファイリングレポートに基づいてURLの信頼性に投票し、ホワイトリスト/ブラックリストを動的に管理します。正確な投票者には報酬を付与し、不正な投票にはペナルティを適用することで、高品質なセキュリティインテリジェンスを構築します。

**主要な目標:**
- ホワイトリスト内のURLのみを検索可能な検索エンジン
- DAOメンバーによる分散投票メカニズム
- AIによる自動プロファイリングと異常検知
- ブロックチェーンによる不変な記録と監査証跡
- < 500msのレイテンシ要件を満たすスケーラブルなアーキテクチャ
- 1日1,000提案以上の高スループット処理

**採用技術スタック（モノレポ構成に準拠）:**
- **フロントエンド**: apps/web — Nuxt 3 + Tailwind
- **APIゲートウェイ**: apps/gateway — Kong / Nginx
- **オーケストレーション**: apps/airflow — DAGs
- **マイクロサービス**: services/
  - user-service — Go (Gin) ユーザー/認証
  - proposal-service — NestJS（将来 Bun/Elysia 検討）提案管理・検索API・投票
  - ai-oracle — FastAPI + Celery データ収集・プロファイリング
- **データベース**: PostgreSQL + Redis（infra; CockroachDB/Dragonfly 互換可）
- **スマートコントラクト**: contracts — Solidity (Foundry)
- **共有**: packages — 型定義, proto, ABI
- **L2ブロックチェーン**: Scroll (zkEVM)

## アーキテクチャ

### モノレポ構成（03-structure に準拠）

```
judgementchain/
├── apps/
│   ├── web/              # Nuxt 3 + Tailwind — 検索UI, 投票UI, 提案ポータル, ダッシュボード
│   ├── gateway/          # Kong / Nginx — ルーティング, レート制限, 認証
│   └── airflow/          # DAGs — ワークフロー・バッチオーケストレーション
├── services/
│   ├── user-service/     # Go (Gin) — ユーザー/認証
│   ├── proposal-service/ # NestJS — 提案管理, 検索API, 投票・コンセンサス・報酬計算
│   └── ai-oracle/        # FastAPI + Celery — データ収集, プロファイリング, リスクスコア
├── contracts/            # Foundry (Solidity) — 提案レジストリ, 投票, 報酬, リスト管理
├── infra/                # Docker Compose, K8s — PostgreSQL, Redis, IPFS, Kong, Airflow
└── packages/             # 共有型定義, proto, ABI
```

### 高レベルシステムアーキテクチャ

```
┌─────────────────────────────────────────────────────────────────┐
│                     apps/web (フロントエンド)                     │
├─────────────────────────────────────────────────────────────────┤
│  • Nuxt 3 + Tailwind                                             │
│  • 検索エンジンUI                                                │
│  • キュレーター投票インターフェース                                │
│  • 提案提出ポータル                                              │
│  • ダッシュボード & 分析                                         │
└────────────────┬────────────────────────────────────────────────┘
                 │
┌────────────────▼────────────────────────────────────────────────┐
│                 apps/gateway (APIゲートウェイ)                    │
├─────────────────────────────────────────────────────────────────┤
│  • Kong (または Nginx)                                           │
│  • REST APIエンドポイント (< 500ms SLA)                         │
│  • レート制限 & 認証                                             │
│  • リクエストルーティング & ロードバランシング                    │
└────────────────┬────────────────────────────────────────────────┘
                 │
    ┌────────────┴────────────┬──────────────────┐
    │                         │                  │
┌───▼────────────┐  ┌────────▼─────────┐  ┌─────▼──────────┐
│ user-service   │  │ proposal-service  │  │ ai-oracle       │
│ (Go / Gin)     │  │ (NestJS)         │  │ (FastAPI+Celery)│
│                │  │                  │  │                 │
│ • 認証         │  │ • 提案提出        │  │ • データ収集    │
│ • ユーザー     │  │ • ステーキング    │  │   (SSL,WHOIS,   │
│   管理         │  │ • 検索API        │  │    サーバー,IDS)│
│                │  │ • 投票・報酬      │  │ • プロファイ    │
│                │  │ • 状態管理       │  │   リング       │
└───┬────────────┘  └────────┬─────────┘  └─────┬──────────┘
    │                         │                  │
    └─────────────────────────┼──────────────────┘
                               │
┌──────────────────────────────▼──────────────────────────────────┐
│                     apps/airflow (DAGs)                          │
├──────────────────────────────────────────────────────────────────┤
│  • ワークフロー・バッチオーケストレーション                        │
│  • AIオラクル処理のスケジュール                                   │
└──────────────────────────────┬──────────────────────────────────┘
                               │
┌──────────────────────────────▼──────────────────────────────────┐
│                  データレイヤー (infra)                           │
├──────────────────────────────────────────────────────────────────┤
│  • PostgreSQL (CockroachDB互換可)                                │
│    - 提案, 投票, メトリクス, ユーザー                             │
│  • Redis (Dragonfly互換可)                                       │
│    - 検索インデックス, セッション, キャッシュ                     │
│  • IPFS (プロファイリングレポート, 監査ログ)                     │
│  • ブロックチェーン (不変レコード)                               │
└──────────────────────────────┬──────────────────────────────────┘
                               │
┌──────────────────────────────▼──────────────────────────────────┐
│               contracts / ブロックチェーン (L2)                   │
├──────────────────────────────────────────────────────────────────┤
│  • Scroll (zkEVM)                                                │
│  • スマートコントラクト (Solidity, Foundry)                      │
│  • 提案レジストリ, 投票記録, 報酬分配                             │
│  • ホワイトリスト/ブラックリスト管理                             │
└──────────────────────────────────────────────────────────────────┘
```

### コンポーネント相互作用フロー

```
ユーザーがURLを提出
    ↓
[proposal-service (NestJS)] → ステーキング検証 → 提案作成
    ↓
[airflow DAG / Celery] → AIオラクル処理をスケジュール
    ↓
[ai-oracle (FastAPI + Celery)] → データ収集 (SSL, WHOIS, サーバー, IDS)
    ↓
[LLM / リスクスコアラー] → プロファイリングレポート生成
    ↓
[異常検知器] → 異常を特定
    ↓
[contracts / Scroll] → 提案をオンチェーン記録
    ↓
[proposal-service] → 投票ラウンドを開始
    ↓
キュレーターが投票
    ↓
[proposal-service] → コンセンサス計算 (ホワイトリスト/ブラックリスト/結論不可)
    ↓
[proposal-service] → 報酬計算 (異端の強み)
    ↓
[contracts / Scroll] → 投票と結果をオンチェーン記録
    ↓
[proposal-service] → ホワイトリスト/ブラックリストを更新し検索インデックスを更新
    ↓
ユーザーがホワイトリストURLを検索 (apps/web → gateway → proposal-service)
```

## コンポーネントとインターフェース

### 1. 検索エンジンコンポーネント

**責務:** < 500msのレイテンシでホワイトリストURLをクエリ

**インターフェース:**
```
GET /api/v1/search
  クエリパラメータ:
    - q: string (検索クエリ)
    - domain: string (オプション、ドメインでフィルタ)
    - trust_score_min: number (オプション, 0-100)
    - trust_score_max: number (オプション, 0-100)
    - classification_date_from: ISO8601 (オプション)
    - classification_date_to: ISO8601 (オプション)
  
  レスポンス:
    {
      "results": [
        {
          "url": "https://example.com",
          "domain": "example.com",
          "classification": "whitelist",
          "trust_score": 85,
          "vote_count": 150,
          "last_classified": "2024-01-15T10:30:00Z",
          "confidence_interval": [0.82, 0.88]
        }
      ],
      "total_count": 42,
      "query_time_ms": 245
    }

GET /api/v1/search/blacklist-warning
  クエリパラメータ:
    - url: string
  
  レスポンス:
    {
      "url": "https://malicious.com",
      "status": "blacklisted",
      "risk_score": 92,
      "reason": "フィッシング指標が検出されました",
      "warning_level": "high"
    }
```

**実装詳細:**
- Redis バックアップ検索インデックス (< 500ms SLA)
- ブルームフィルタ (ブラックリスト除外, O(1)ルックアップ)
- ページネーション対応
- ドメインとメタデータの全文検索

### 2. 提案管理コンポーネント

**責務:** URL提出、ステーキング、提案ライフサイクルを処理

**インターフェース:**
```
POST /api/v1/proposals
  ボディ:
    {
      "url": "https://example.com",
      "staking_amount": "1000000000000000000",  // wei
      "metadata": {
        "submitter_reason": "セキュリティ研究",
        "category": "research"
      }
    }
  
  レスポンス:
    {
      "proposal_id": "0x1234...",
      "url": "https://example.com",
      "status": "awaiting_ai_analysis",
      "staking_amount": "1000000000000000000",
      "submitted_at": "2024-01-15T10:00:00Z",
      "tx_hash": "0xabcd..."
    }

GET /api/v1/proposals/{proposal_id}
  レスポンス:
    {
      "proposal_id": "0x1234...",
      "url": "https://example.com",
      "status": "voting_ready",
      "staking_amount": "1000000000000000000",
      "submitted_at": "2024-01-15T10:00:00Z",
      "profiling_report": {
        "ipfs_hash": "QmXxxx...",
        "risk_score": 45,
        "anomalies": ["new_domain", "certificate_mismatch"],
        "data_sources": {
          "ssl": "valid",
          "whois": "recent",
          "server": "normal",
          "ids": "no_alerts"
        }
      },
      "voting_round": {
        "start_time": "2024-01-15T10:30:00Z",
        "end_time": "2024-01-16T10:30:00Z",
        "status": "active"
      }
    }
```

**ステートマシン:**
```
awaiting_ai_analysis → voting_ready → voting_active → consensus_reached
                                                    ↓
                                            whitelist/blacklist/inconclusive
```

### 3. AIオラクルコンポーネント

**責務:** データ収集とプロファイリングレポート生成

**データ収集パイプライン:**
```
URL入力
  ↓
[SSL証明書コレクター]
  - 発行者、有効期限、チェーン検証
  - 証明書年齢分析
  ↓
[WHOISコレクター]
  - ドメイン登録日
  - レジストラ情報
  - 登録者詳細 (プライバシー対応)
  ↓
[サーバー挙動コレクター]
  - レスポンスヘッダー
  - サーバータイプ & バージョン
  - HTTPステータスコード
  - リダイレクトチェーン
  ↓
[IDSデータインテグレーター]
  - 外部セキュリティフィード
  - 既知マルウェア署名
  - フィッシング指標
  ↓
[データバリデーター]
  - クロスソース一貫性チェック
  - 品質スコアリング
  - 欠落データドキュメント
  ↓
[リスクスコアラー]
  - 加重メトリクス計算
  - リスクスコア (0-100)
  - 信頼区間
  ↓
[異常検知器]
  - ルールベース異常検知
  - パターンマッチング
  ↓
[レポート生成器]
  - プロファイリングレポート作成
  - IPFS保存
  - オンチェーン参照
```

**プロファイリングレポートスキーマ:**
```json
{
  "url": "https://example.com",
  "collection_timestamp": "2024-01-15T10:15:00Z",
  "ssl_data": {
    "issuer": "Let's Encrypt",
    "expiration": "2025-01-15T00:00:00Z",
    "certificate_age_days": 365,
    "chain_valid": true,
    "self_signed": false
  },
  "whois_data": {
    "domain_age_days": 1825,
    "registrar": "GoDaddy",
    "registration_date": "2020-01-15T00:00:00Z",
    "privacy_protected": false
  },
  "server_behavior": {
    "server_type": "nginx/1.21.0",
    "response_time_ms": 145,
    "http_status": 200,
    "redirect_chain_length": 0,
    "security_headers": ["strict-transport-security", "x-frame-options"]
  },
  "ids_data": {
    "malware_signatures": 0,
    "phishing_indicators": 0,
    "known_c2": false,
    "data_sources": ["VirusTotal", "URLhaus"]
  },
  "risk_score": {
    "overall_score": 25,
    "component_scores": {
      "ssl_risk": 10,
      "domain_age_risk": 5,
      "server_risk": 8,
      "ids_risk": 2
    },
    "confidence_interval": [0.20, 0.30]
  },
  "anomalies": [
    {
      "type": "new_domain",
      "severity": "medium",
      "evidence": "ドメインは30日前に登録されました"
    }
  ],
  "data_quality": {
    "overall_score": 0.95,
    "missing_fields": [],
    "validation_errors": []
  }
}
```

### 4. 投票エンジンコンポーネント

**責務:** 投票ラウンドとコンセンサス計算を管理

**インターフェース:**
```
POST /api/v1/votes
  ボディ:
    {
      "proposal_id": "0x1234...",
      "vote": "whitelist",  // または "blacklist" または "abstain"
      "signature": "0x..."  // キュレーターウォレットで署名
    }
  
  レスポンス:
    {
      "vote_id": "0xvote...",
      "proposal_id": "0x1234...",
      "voter": "0xcurator...",
      "vote": "whitelist",
      "timestamp": "2024-01-15T10:45:00Z",
      "tx_hash": "0xvote_tx..."
    }

GET /api/v1/proposals/{proposal_id}/votes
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
        "confidence": 0.633,  // 95/150
        "threshold_met": true
      },
      "voting_round": {
        "start_time": "2024-01-15T10:30:00Z",
        "end_time": "2024-01-16T10:30:00Z",
        "status": "active",
        "time_remaining_seconds": 82800
      }
    }
```

**コンセンサスルール:**
- ホワイトリスト: > 50% 投票 (単純多数決)
- ブラックリスト: > 66% 投票 (3分の2以上で偽陽性を最小化)
- 結論不可: 定足数未達またはタイ

### 5. 報酬分配コンポーネント

**責務:** 投票精度に基づいて報酬を計算・分配

**報酬計算ロジック:**
```
正しく投票した各キュレーターについて:
  基本報酬 = (総報酬プール / 正投票者数)
  
  if キュレーターが少数派で後にコンセンサスになった:
    異端の強みボーナス = 基本報酬 * 異端乗数
    総報酬 = 基本報酬 + 異端の強みボーナス
  else:
    総報酬 = 基本報酬

提案提出者について (提案が有効な場合):
  提出者報酬 = (総報酬プール * 提出者シェア率)
  
  if 提案が議論の余地がある:
    提出者報酬 *= 議論乗数
```

**インターフェース:**
```
GET /api/v1/proposals/{proposal_id}/rewards
  レスポンス:
    {
      "proposal_id": "0x1234...",
      "total_reward_pool": "5000000000000000000",  // wei
      "distribution": {
        "curator_rewards": "4000000000000000000",
        "submitter_reward": "1000000000000000000"
      },
      "curator_breakdown": [
        {
          "curator": "0xcurator1...",
          "vote": "whitelist",
          "base_reward": "42105263157894736",
          "heretic_bonus": "0",
          "total_reward": "42105263157894736"
        },
        {
          "curator": "0xcurator2...",
          "vote": "blacklist",
          "base_reward": "42105263157894736",
          "heretic_bonus": "21052631578947368",
          "total_reward": "63157894736842104"
        }
      ],
      "status": "pending_distribution"
    }
```

### 6. ブロックチェーンレイヤーコンポーネント

**責務:** 提案、投票、結果をオンチェーン記録 (不変)

**スマートコントラクトインターフェース (Solidity):**
```solidity
// 提案レジストリ
function submitProposal(
  string memory url,
  uint256 stakingAmount,
  bytes memory metadata
) external returns (bytes32 proposalId);

function getProposal(bytes32 proposalId) 
  external view returns (Proposal memory);

// 投票レジストリ
function recordVote(
  bytes32 proposalId,
  uint8 vote,  // 0=whitelist, 1=blacklist, 2=abstain
  bytes memory signature
) external;

function getVotes(bytes32 proposalId) 
  external view returns (Vote[] memory);

// 分類 & 報酬
function finalizeClassification(
  bytes32 proposalId,
  uint8 classification,
  bytes32 reportHash
) external;

function distributeRewards(
  bytes32 proposalId,
  address[] memory recipients,
  uint256[] memory amounts
) external;

// ホワイトリスト/ブラックリスト管理
function addToWhitelist(string memory url) external;
function removeFromWhitelist(string memory url) external;
function addToBlacklist(string memory url) external;
function removeFromBlacklist(string memory url) external;
function isWhitelisted(string memory url) external view returns (bool);
function isBlacklisted(string memory url) external view returns (bool);
```

**オンチェーンデータ構造:**
```solidity
struct Proposal {
  bytes32 id;
  string url;
  address submitter;
  uint256 stakingAmount;
  uint256 submittedAt;
  uint8 status;  // 0=awaiting_analysis, 1=voting_ready, 2=voting_active, 3=finalized
  bytes32 reportHash;  // IPFSハッシュ参照
  uint8 classification;  // 0=whitelist, 1=blacklist, 2=inconclusive
  uint256 finalizedAt;
}

struct Vote {
  bytes32 proposalId;
  address voter;
  uint8 vote;  // 0=whitelist, 1=blacklist, 2=abstain
  uint256 timestamp;
  bytes signature;
}

struct RewardDistribution {
  bytes32 proposalId;
  address[] recipients;
  uint256[] amounts;
  uint256 distributedAt;
}
```


## データモデル

### データベーススキーマ (CockroachDB - PostgreSQL互換)

```sql
-- 提案テーブル
CREATE TABLE proposals (
  id UUID PRIMARY KEY,
  blockchain_id VARCHAR(255) UNIQUE NOT NULL,
  url VARCHAR(2048) NOT NULL,
  submitter_address VARCHAR(255) NOT NULL,
  staking_amount BIGINT NOT NULL,
  status VARCHAR(50) NOT NULL,  -- awaiting_analysis, voting_ready, voting_active, finalized
  classification VARCHAR(50),  -- whitelist, blacklist, inconclusive
  submitted_at TIMESTAMP NOT NULL,
  finalized_at TIMESTAMP,
  profiling_report_ipfs_hash VARCHAR(255),
  risk_score SMALLINT,  -- 0-100
  confidence_interval_min DECIMAL(3,2),
  confidence_interval_max DECIMAL(3,2),
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  INDEX idx_status (status),
  INDEX idx_url (url),
  INDEX idx_submitted_at (submitted_at)
);

-- 投票テーブル
CREATE TABLE votes (
  id UUID PRIMARY KEY,
  blockchain_id VARCHAR(255) UNIQUE NOT NULL,
  proposal_id UUID NOT NULL REFERENCES proposals(id),
  voter_address VARCHAR(255) NOT NULL,
  vote VARCHAR(50) NOT NULL,  -- whitelist, blacklist, abstain
  voted_at TIMESTAMP NOT NULL,
  tx_hash VARCHAR(255),
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  INDEX idx_proposal_id (proposal_id),
  INDEX idx_voter_address (voter_address),
  INDEX idx_voted_at (voted_at)
);

-- プロファイリングレポートテーブル
CREATE TABLE profiling_reports (
  id UUID PRIMARY KEY,
  proposal_id UUID NOT NULL REFERENCES proposals(id),
  ipfs_hash VARCHAR(255) UNIQUE NOT NULL,
  ssl_data JSONB,
  whois_data JSONB,
  server_behavior JSONB,
  ids_data JSONB,
  risk_score SMALLINT,
  anomalies JSONB,
  data_quality_score DECIMAL(3,2),
  generated_at TIMESTAMP NOT NULL,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  INDEX idx_proposal_id (proposal_id),
  INDEX idx_ipfs_hash (ipfs_hash)
);

-- 報酬テーブル
CREATE TABLE rewards (
  id UUID PRIMARY KEY,
  proposal_id UUID NOT NULL REFERENCES proposals(id),
  recipient_address VARCHAR(255) NOT NULL,
  reward_amount BIGINT NOT NULL,
  reward_type VARCHAR(50) NOT NULL,  -- curator, submitter
  base_reward BIGINT,
  heretic_bonus BIGINT,
  distributed_at TIMESTAMP,
  tx_hash VARCHAR(255),
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  INDEX idx_proposal_id (proposal_id),
  INDEX idx_recipient_address (recipient_address)
);

-- ホワイトリストテーブル
CREATE TABLE whitelist (
  id UUID PRIMARY KEY,
  url VARCHAR(2048) NOT NULL UNIQUE,
  domain VARCHAR(255) NOT NULL,
  classification_date TIMESTAMP NOT NULL,
  trust_score SMALLINT,
  vote_count INT,
  last_proposal_id UUID REFERENCES proposals(id),
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  INDEX idx_domain (domain),
  INDEX idx_url (url)
);

-- ブラックリストテーブル
CREATE TABLE blacklist (
  id UUID PRIMARY KEY,
  url VARCHAR(2048) NOT NULL UNIQUE,
  domain VARCHAR(255) NOT NULL,
  classification_date TIMESTAMP NOT NULL,
  risk_score SMALLINT,
  vote_count INT,
  last_proposal_id UUID REFERENCES proposals(id),
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  INDEX idx_domain (domain),
  INDEX idx_url (url)
);

-- 監査ログテーブル
CREATE TABLE audit_logs (
  id UUID PRIMARY KEY,
  action VARCHAR(100) NOT NULL,
  actor_address VARCHAR(255),
  proposal_id UUID REFERENCES proposals(id),
  vote_id UUID REFERENCES votes(id),
  details JSONB,
  timestamp TIMESTAMP NOT NULL,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  INDEX idx_action (action),
  INDEX idx_actor_address (actor_address),
  INDEX idx_timestamp (timestamp)
);

-- キュレーターメトリクステーブル
CREATE TABLE curator_metrics (
  id UUID PRIMARY KEY,
  curator_address VARCHAR(255) NOT NULL UNIQUE,
  total_votes INT DEFAULT 0,
  correct_votes INT DEFAULT 0,
  accuracy_rate DECIMAL(5,4),
  heretic_strength_wins INT DEFAULT 0,
  total_rewards BIGINT DEFAULT 0,
  last_vote_at TIMESTAMP,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  INDEX idx_curator_address (curator_address)
);
```

### Dragonflyキャッシュスキーマ (Redis互換)

```
# 検索インデックス
search:whitelist:index -> ソート済みセット (score=trust_score, member=url)
search:whitelist:metadata:{url} -> ハッシュ (domain, classification_date, vote_count, trust_score)

# セッションデータ
session:{session_id} -> ハッシュ (user_address, login_time, permissions)

# 投票ラウンド状態
voting:round:{proposal_id} -> ハッシュ (start_time, end_time, status, vote_count)
voting:votes:{proposal_id} -> セット (voter_addresses)

# レート制限
ratelimit:{api_key}:{endpoint} -> カウンター (request_count)
ratelimit:{api_key}:{endpoint}:reset -> タイムスタンプ

# キャッシュ無効化
cache:whitelist:version -> 整数 (更新時にインクリメント)
cache:blacklist:version -> 整数 (更新時にインクリメント)
```

### IPFSストレージスキーマ

```
# プロファイリングレポート
/sentinel-curator-dao/reports/{proposal_id}/{timestamp}.json
  - 完全なプロファイリングレポート (SSL, WHOIS, サーバー, IDSデータ)
  - 不変参照がオンチェーン保存

# 監査ログ
/sentinel-curator-dao/audit/{year}/{month}/{day}/{log_batch_id}.jsonl
  - バッチ監査ログ (効率的なストレージ)
  - 圧縮・重複排除

# 投票レコード
/sentinel-curator-dao/votes/{proposal_id}/votes.jsonl
  - 提案の完全な投票レコード
  - 投票プロセスの不変証拠
```

### ブロックチェーンストレージスキーマ (Solidity)

```solidity
// 提案ストレージ
mapping(bytes32 => Proposal) public proposals;
bytes32[] public proposalIds;

// 投票ストレージ
mapping(bytes32 => Vote[]) public proposalVotes;
mapping(bytes32 => mapping(address => bool)) public hasVoted;

// ホワイトリスト/ブラックリストストレージ
mapping(string => bool) public whitelist;
mapping(string => bool) public blacklist;
mapping(string => ClassificationMetadata) public classificationMetadata;

// 報酬ストレージ
mapping(bytes32 => RewardDistribution) public rewardDistributions;
mapping(address => uint256) public curatorRewards;

// メトリクスストレージ
mapping(address => CuratorMetrics) public curatorMetrics;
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
    },
    "timestamp": "2024-01-15T10:00:00Z"
  }
}
```

**エラーカテゴリ:**

1. **検証エラー (400)**
   - 無効なURL形式
   - ステーキング額不足
   - 無効な投票選択
   - 必須フィールド欠落

2. **認証エラー (401)**
   - 無効な署名
   - セッション期限切れ
   - 認証トークン欠落

3. **認可エラー (403)**
   - キュレーターが投票権なし
   - 権限不足
   - アカウント制限

4. **見つからないエラー (404)**
   - 提案が見つからない
   - URLがホワイトリスト/ブラックリストにない
   - 投票レコードが見つからない

5. **競合エラー (409)**
   - 重複提案提出
   - キュレーターが既に投票済み
   - 提案が既に最終化

6. **レート制限エラー (429)**
   - APIレート制限超過
   - 提案提出レート制限超過

7. **サーバーエラー (500)**
   - AIオラクルデータ収集失敗
   - ブロックチェーントランザクション失敗
   - データベース接続エラー

### データ収集失敗ハンドリング

```
URLデータ収集試行:
  ↓
SSL収集を試行 (最大3回リトライ)
  ├─ 成功 → 続行
  └─ 失敗 → ログ & 利用不可とマーク
  ↓
WHOIS収集を試行 (最大3回リトライ)
  ├─ 成功 → 続行
  └─ 失敗 → ログ & 利用不可とマーク
  ↓
サーバー挙動収集を試行 (最大3回リトライ)
  ├─ 成功 → 続行
  └─ 失敗 → ログ & 利用不可とマーク
  ↓
IDS データ統合を試行
  ├─ 成功 → 続行
  └─ 失敗 → ログ & 続行 (非重要)
  ↓
データ検証
  ├─ 品質スコア ≥ 0.7 → レポート生成
  └─ 品質スコア < 0.7 → 「手動レビュー必須」とマーク
```

### ブロックチェーントランザクション失敗ハンドリング

```
トランザクション提出:
  ↓
確認を待機 (最大30秒)
  ├─ 確認 → 成功
  ├─ 失敗 → ガス価格を上げてリトライ (最大3回)
  └─ タイムアウト → 非同期リトライ用にキュー
  ↓
すべてのリトライが失敗した場合:
  - トランザクション失敗をログ
  - システム管理者にアラート
  - 手動復旧手順を提供
  - オフチェーンストレージでデータ一貫性を維持
```

## テスト戦略（努力要素）

*以下のテスト戦略は推奨される実装アプローチですが、必須ではありません。プロジェクトの進行状況に応じて、段階的に導入することができます。*

### デュアルテストアプローチ（推奨）

このシステムは包括的なカバレッジのために**ユニットテスト**と**プロパティベーステスト**の両方が推奨されます:

- **ユニットテスト**: 特定の例、エッジケース、エラー条件を検証
- **プロパティテスト**: すべての入力にわたって成立する普遍的なプロパティを検証

両者は相補的であり、正確性を確保するために有用です。

### ユニットテスト戦略（推奨）

**焦点領域:**
1. **特定の例**: 既知の入出力を持つ具体的なテストケース
   - 正しいステーキングでの有効なURL提出
   - アクティブな投票ラウンド中の投票提出
   - 特定の投票分布に対する報酬計算

2. **エッジケース**: 境界条件と特殊シナリオ
   - 空の検索結果
   - 最小ステーキング額
   - 投票ラウンド期限切れ
   - コンセンサスタイシナリオ

3. **エラー条件**: 無効な入力と失敗シナリオ
   - ステーキング額不足
   - 無効なURL形式
   - 重複提案提出
   - ブロックチェーントランザクション失敗

4. **統合ポイント**: コンポーネント相互作用
   - 提案提出 → AIオラクルトリガー
   - 投票ラウンド完了 → 報酬計算
   - 分類最終化 → ホワイトリスト更新

**ユニットテスト設定（推奨）:**
- フレームワーク: pytest (Python), Jest (JavaScript)
- カバレッジ目標: > 80% コードカバレッジ
- 実行: 高速 (< 5秒で全スイート)

### プロパティベーステスト戦略（推奨）

**プロパティテストライブラリ選択:**
- Python: Hypothesis
- JavaScript/TypeScript: fast-check
- Solidity: Echidna または Foundry プロパティテスト

**プロパティテスト設定（推奨）:**
- 最小100回の反復/プロパティテスト
- 各テストは設計ドキュメントプロパティを参照
- タグ形式: `Feature: sentinel-curator-dao, Property {number}: {property_text}`
- 実行: 遅いが包括的 (< 30秒/プロパティ)

**テスト構成（推奨）:**
```
tests/
├── unit/
│   ├── test_search_engine.py
│   ├── test_proposal_manager.py
│   ├── test_voting_engine.py
│   ├── test_reward_distribution.py
│   └── test_blockchain_layer.py
├── properties/
│   ├── test_search_properties.py
│   ├── test_proposal_properties.py
│   ├── test_voting_properties.py
│   ├── test_reward_properties.py
│   └── test_blockchain_properties.py
├── integration/
│   ├── test_end_to_end_flow.py
│   └── test_component_interactions.py
└── fixtures/
    ├── sample_urls.py
    ├── sample_proposals.py
    └── sample_votes.py
```

### パフォーマンステスト（努力要素）

**レイテンシ目標（努力要素）:**
- 検索クエリ: < 500ms (p99)
- APIレスポンス: < 1000ms (p99)
- 提案提出: < 2000ms (p99)

**スループット目標（努力要素）:**
- 1日1,000以上の提案
- 10,000以上の同時投票者
- 100以上の検索クエリ/秒

**ロードテストツール（推奨）:**
- Apache JMeter または k6 (APIロードテスト)
- Locust (分散ロードテスト)
- ブロックチェーンガスプロファイリング (スマートコントラクト最適化)

### セキュリティテスト（推奨）

**領域:**
1. 入力検証 (SQLインジェクション, XSS, パストラバーサル)
2. 認証 & 認可
3. 署名検証
4. レート制限の有効性
5. ブロックチェーントランザクションセキュリティ
6. データプライバシー (WHOIS プライバシー処理)

**ツール（推奨）:**
- OWASP ZAP (APIセキュリティスキャン)
- Slither (Solidityスマートコントラクト分析)
- Mythril (EVMバイトコード分析)


## 正確性プロパティ

*プロパティとは、システムの有効な実行全体にわたって成立すべき特性または動作です。本質的には、システムが何をすべきかについての形式的な陳述です。プロパティは、人間が読める仕様と機械検証可能な正確性保証の橋渡しとなります。*

### プロパティ1: 検索結果はホワイトリストURLのみを含む

*任意の*検索クエリと任意のホワイトリスト/ブラックリスト状態について、返されるすべての検索結果はホワイトリストに存在するURLであり、ブラックリストURLは結果に表示されないものとします。

**検証対象: 要件1.1, 1.5**

### プロパティ2: 検索結果はクエリ用語にマッチ

*任意の*検索クエリと任意のホワイトリスト状態について、返されるすべてのURLはドメインまたはメタデータにクエリ用語を含むものとします。

**検証対象: 要件1.2**

### プロパティ3: 検索結果は必須メタデータを含む

*任意の*検索結果について、レスポンスは各URLの分類信頼スコア、最終分類日、投票数を含むものとします。

**検証対象: 要件1.3**

### プロパティ4: 検索レイテンシはSLAを満たす

*任意の*検索クエリについて、検索エンジンは500ms以内に結果を返すものとします (p99レイテンシ)。

**検証対象: 要件1.7, 11.3**

### プロパティ5: 検索フィルタが正しく適用される

*任意の*フィルタ付き検索クエリ (ドメイン、分類日、信頼スコア範囲) について、返されるすべての結果は指定されたすべてのフィルタ基準にマッチするものとします。

**検証対象: 要件1.6**

### プロパティ6: 提案ステーキング検証

*任意の*最小要件以下のステーキング額での提案提出について、提案システムは提出を拒否しエラーを返すものとします。

**検証対象: 要件2.1, 2.4**

### プロパティ7: 提案一意識別

*任意の*2つの異なる提案について、各提案は一意の識別子と異なる提出タイムスタンプを受け取るものとします。

**検証対象: 要件2.2**

### プロパティ8: 提案初期状態

*任意の*新規作成提案について、提案は「AI分析待機中」状態にあるものとします。

**検証対象: 要件2.3**

### プロパティ9: 提案オンチェーン記録

*任意の*提出提案について、ブロックチェーンレイヤーはURL、提出者アドレス、ステーキング額、メタデータをオンチェーンに記録するものとします。

**検証対象: 要件2.5, 6.1**

### プロパティ10: AIデータ収集トリガー

*任意の*「AI分析待機中」状態の提案について、AIオラクルはSSL、WHOIS、サーバー挙動、IDSデータの自動データ収集を開始するものとします。

**検証対象: 要件3.1**

### プロパティ11: プロファイリングレポート生成

*任意の*完了したデータ収集について、AIオラクルはリスク指標、異常、技術的知見を含むプロファイリングレポートを生成するものとします。

**検証対象: 要件3.2**

### プロパティ12: リスクスコア有効性

*任意の*プロファイリングレポートについて、割り当てられたリスクスコアは[0, 100]範囲内であり、収集メトリクスに基づくものとします。

**検証対象: 要件3.3, 8.1**

### プロパティ13: グレースフルデータ収集低下

*任意の*失敗したデータ収集試行について、AIオラクルは欠落データを文書化し、品質スコア ≥ 0.7の場合、利用可能な情報で処理を続行するものとします。

**検証対象: 要件3.4, 12.4**

### プロパティ14: 提案状態遷移 (投票準備完了)

*任意の*完了したプロファイリングレポートについて、提案システムは提案を「投票準備完了」状態に遷移させ、レポートをキュレーターが利用できるようにするものとします。

**検証対象: 要件3.5**

### プロパティ15: 投票ラウンド初期化

*任意の*「投票準備完了」状態の提案について、投票システムは定義された期間を持つ投票ラウンドを開始するものとします。

**検証対象: 要件4.1**

### プロパティ16: 投票オンチェーン記録

*任意の*アクティブな投票ラウンド中に提出された投票について、投票システムは投票、タイムスタンプ、投票者アドレスをオンチェーンに記録するものとします。

**検証対象: 要件4.2, 6.2**

### プロパティ17: コンセンサス計算

*任意の*完了した投票ラウンドについて、投票システムは投票分布としきい値に基づいてコンセンサス分類 (ホワイトリスト、ブラックリスト、結論不可) を計算するものとします。

**検証対象: 要件4.3, 15.1, 15.2**

### プロパティ18: 異端の強み報酬適用

*任意の*少数派投票者が後にコンセンサスになった投票ラウンドについて、投票システムはそれらの少数派投票者の報酬に異端の強みボーナスを適用するものとします。

**検証対象: 要件4.4**

### プロパティ19: 定足数ハンドリング

*任意の*定足数に達せずに終了した投票ラウンドについて、投票システムは提案を「結論不可」とマークし、ステーキングトークンを提出者に返すものとします。

**検証対象: 要件4.5**

### プロパティ20: 分類オンチェーン記録

*任意の*コンセンサスで終了した投票ラウンドについて、実行システムは分類結果をオンチェーンに記録するものとします。

**検証対象: 要件5.1, 6.3**

### プロパティ21: 報酬分配正確性

*任意の*最終化された分類について、実行システムは正しく投票したキュレーターと、提案が有効であった場合は提案提出者にトークンを分配するものとします。

**検証対象: 要件5.2, 5.3**

### プロパティ22: 不正投票者除外

*任意の*誤って投票したキュレーターについて、実行システムはそのキュレーターに報酬を分配しないものとします。

**検証対象: 要件5.4**

### プロパティ23: ホワイトリスト/ブラックリスト更新

*任意の*最終化された分類について、実行システムはホワイトリストまたはブラックリストをそれに応じて更新するものとします。

**検証対象: 要件5.5**

### プロパティ24: ブロックチェーン不変性

*任意の*オンチェーン保存レコード (提案、投票、分類) について、レコードは不変であり、暗号学的に検証可能であるものとします。

**検証対象: 要件6.4**

### プロパティ25: ブロックチェーン証拠提供

*任意の*提案、投票、分類に対するブロックチェーンレイヤーへのクエリについて、ブロックチェーンレイヤーは検証可能な暗号学的証拠を提供するものとします。

**検証対象: 要件6.5**

### プロパティ26-75: その他のプロパティ

(プロパティ26-75は要件7-18に対応し、同様の形式で定義されます)

## セキュリティ考慮事項

### 認証 & 認可

1. **キュレーターウォレット検証**
   - すべての投票はキュレーターの秘密鍵で署名される必要がある
   - 投票記録前にオンチェーン署名検証
   - 高額操作向けマルチシグサポート

2. **API認証**
   - APIアクセス用JWTトークン
   - APIキーごとのレート制限
   - 機密エンドポイント向けIPホワイトリスト

3. **スマートコントラクトアクセス制御**
   - ロールベースアクセス制御 (RBAC)
   - Admin、Curator、Submitterロール
   - タイムロック付きガバナンス機能

### データプライバシー

1. **WHOISプライバシー**
   - 登録者情報は収集されるが公開表示されない
   - ドメイン年齢とレジストラのみがレポートに表示される
   - GDPR およびプライバシー規制への準拠

2. **ユーザーデータ最小化**
   - エンドユーザーから個人データを収集しない
   - 検索クエリはログに記録されない
   - 投票は匿名 (アドレスベース)

3. **監査ログプライバシー**
   - 監査ログは公開だが可能な限り匿名化
   - 機密データ (秘密鍵、パスワード) は決してログに記録されない
   - データ保護規制への準拠

### スマートコントラクトセキュリティ

1. **再入攻撃保護**
   - Checks-Effects-Interactions パターン
   - 重要機能向けReentrancyGuard
   - 外部呼び出し前の状態変更

2. **整数オーバーフロー/アンダーフロー**
   - Solidity 0.8+ 組み込みオーバーフロー保護
   - 古いバージョン向けSafeMathライブラリ
   - トークン額の慎重な処理

3. **アクセス制御**
   - 修飾子ベースのアクセス制御
   - 緊急停止用Pausableコントラクト
   - バグ修正用アップグレード可能プロキシパターン

### 外部データセキュリティ

1. **SSL証明書検証**
   - 証明書チェーン検証
   - 証明書有効期限チェック
   - 証明書発行者検証

2. **WHOISデータ検証**
   - 複数のWHOISプロバイダー相互参照
   - WHOISプライバシーサービス検出
   - ドメイン登録日検証

3. **IDSデータ統合**
   - 信頼できるセキュリティフィードのみ使用
   - データソース認証性検証
   - データフィード失敗のグレースフルハンドリング

## スケーラビリティ考慮事項（努力要素）

*以下のスケーラビリティ対策は推奨される最適化アプローチですが、必須ではありません。システムの成長に応じて段階的に導入することができます。*

### データベース最適化（推奨）

1. **インデックス戦略**
   - 頻繁にクエリされるカラムの複合インデックス
   - ステータスベースクエリ向け部分インデックス
   - 定期的なインデックスメンテナンスと分析

2. **クエリ最適化**
   - SQLインジェクション防止用プリペアドステートメント
   - Redisでのクエリ結果キャッシング
   - 大規模結果セット向けページネーション

3. **データパーティショニング（努力要素）**
   - 過去データ向け時間ベースパーティショニング
   - 投票テーブル向け提案IDでのシャーディング
   - 古いデータをコールドストレージにアーカイブ

### ブロックチェーン最適化（推奨）

1. **トランザクションバッチ処理（推奨）**
   - 複数投票を単一トランザクションにバッチ
   - 報酬分配をバッチ処理
   - オンチェーンコストを80%以上削減

2. **Layer 2デプロイメント（推奨）**
   - Polygon または Arbitrum にデプロイ (低手数料)
   - 高速ファイナリティ向けオプティミスティックロールアップ使用
   - セキュリティ向けEthereumへのブリッジ

3. **状態圧縮（努力要素）**
   - コンパクトなデータ構造使用
   - 過去データ圧縮
   - 古い提案をIPFSにアーカイブ

### API スケーラビリティ（推奨）

1. **ロードバランシング（推奨）**
   - 複数APIインスタンスでの水平スケーリング
   - ヘルスチェック付きロードバランサー
   - トラフィックに基づく自動スケーリング

2. **キャッシング戦略（推奨）**
   - 検索インデックスキャッシング向けRedis
   - 静的コンテンツ向けCDN
   - ホワイトリスト更新時のキャッシュ無効化

3. **レート制限（推奨）**
   - トークンバケットアルゴリズム
   - ユーザーごと、IP単位のリミット
   - 負荷下でのグレースフルな性能低下

## デプロイメントアーキテクチャ (GCP中心)

### 開発環境

```
infra/docker-compose (ローカル):
├── postgres (データベース)
├── redis (キャッシュ)
├── ipfs (Kubo)
├── kong (APIゲートウェイ)
├── airflow (DAGs)
├── services/user-service (Go/Gin)
├── services/proposal-service (NestJS) — 提案・検索・投票
├── services/ai-oracle (FastAPI + Celery)
├── apps/web (Nuxt 3 開発サーバー)
└── Scroll テストネット (ローカルノード / 外部)
```

### ステージング環境 (GCP)

```
GCP リソース:
├── Cloud SQL (PostgreSQL互換)
├── Memorystore for Redis
├── Cloud Run (マイクロサービス)
│   ├── user-service (Go/Gin, 1-2インスタンス)
│   ├── proposal-service (NestJS, 2-3インスタンス)
│   ├── ai-oracle (FastAPI, 1-2インスタンス)
│   └── Kong (APIゲートウェイ, 1-2インスタンス)
├── Cloud Run / GKE (Airflow または Celery ワーカー)
├── Vertex AI (LLM処理, オプション)
├── Cloud Storage (IPFS代替 + 静的ホスティング)
├── Cloud CDN (フロントエンド配信)
├── Cloud Load Balancing (ロードバランサー)
├── Scroll テストネット
└── Cloud Logging & Cloud Monitoring
```

### 本番環境 (GCP)

```
GCP リソース:
├── Cloud SQL (PostgreSQL互換, HA構成)
│   └── 自動バックアップ, リードレプリカ
├── Memorystore for Redis (HA構成)
│   └── 自動フェイルオーバー
├── GKE (Google Kubernetes Engine)
│   ├── user-service (Go/Gin, 自動スケーリング 2-5ポッド)
│   ├── proposal-service (NestJS, 自動スケーリング 3-10ポッド)
│   ├── ai-oracle (FastAPI + Celery ワーカー, 自動スケーリング 2-5ポッド)
│   ├── Kong (APIゲートウェイ, 自動スケーリング 2-5ポッド)
│   └── Airflow (DAGs, 必要に応じて 1-3ポッド)
├── Vertex AI (LLM処理, 自動スケーリング)
├── Cloud Tasks (非同期タスク処理, オプション)
├── Cloud Storage (IPFS代替 + 静的ホスティング)
│   └── 地理的冗長性 (複数リージョン)
├── Cloud CDN (フロントエンド配信, グローバルキャッシング)
├── Cloud Load Balancing (グローバルロードバランサー)
├── Cloud Armor (DDoS保護, WAF)
├── Scroll メインネット
├── Cloud Logging (集中ロギング)
├── Cloud Monitoring (メトリクス監視)
├── Cloud Trace (分散トレーシング)
└── Cloud Profiler (パフォーマンス分析)
```

### GCP サービス詳細

**Cloud SQL (CockroachDB)**
- マシンタイプ: db-custom-4-16GB (本番)
- ストレージ: 500GB (自動拡張)
- バックアップ: 日次自動バックアップ + ポイントインタイムリカバリ
- リードレプリカ: 複数リージョン配置

**Memorystore for Redis**
- キャパシティ: 5GB (本番)
- ティア: Standard (HA構成)
- 自動フェイルオーバー: 有効

**Cloud Run**
- メモリ: 512MB - 2GB (サービスごと)
- CPU: 1 - 2 (サービスごと)
- タイムアウト: 3600秒
- 同時実行数: 100 (自動スケーリング)

**GKE (本番)**
- ノードプール: 3ノード (最小) - 20ノード (最大)
- マシンタイプ: n2-standard-4
- 自動スケーリング: 有効
- ネットワークポリシー: 有効
- Pod Security Policy: 有効

**Vertex AI**
- モデル: Gemini Pro
- リージョン: us-central1
- 自動スケーリング: 有効

**Cloud Storage**
- ストレージクラス: Standard (ホットデータ)
- ライフサイクルポリシー: 90日後にNearline、1年後にColdline
- 地理的冗長性: 複数リージョン

**Cloud CDN**
- キャッシュモード: キャッシュ優先
- TTL: 3600秒 (デフォルト)
- 圧縮: 有効

### マイクロサービス構成（03-structure 準拠）

**user-service (Go / Gin)** — services/user-service
- 責務: ユーザー管理、認証
- デプロイ: GKE または Cloud Run
- ポート: 8081（例）
- 依存: PostgreSQL, Redis（セッション）

**proposal-service (NestJS)** — services/proposal-service
- 責務: URL提案提出、ステーキング管理、提案ライフサイクル、検索API（ホワイトリスト検索・フィルタ）、投票記録、コンセンサス計算、報酬計算
- デプロイ: GKE または Cloud Run
- ポート: 3000（例）
- 依存: PostgreSQL, Redis（検索インデックス・キャッシュ）, Scroll（contracts）

**ai-oracle (FastAPI + Celery)** — services/ai-oracle
- 責務: データ収集（SSL, WHOIS, サーバー, IDS）、プロファイリングレポート生成、リスクスコアリング、異常検知
- デプロイ: GKE または Cloud Run（API + Celery ワーカー）
- 依存: PostgreSQL, Redis（Celery ブローカー）, Vertex AI / 外部LLM（オプション）, Cloud Storage / IPFS

**APIゲートウェイ (Kong)** — apps/gateway
- 責務: リクエストルーティング、レート制限、認証
- デプロイ: GKE または Cloud Run / infra
- ポート: 8000, 8443
- 依存: user-service, proposal-service, ai-oracle（バックエンド）

**フロントエンド (Nuxt 3 + Tailwind)** — apps/web
- 責務: UI/UX、検索・投票・提案提出・ダッシュボード
- ビルド: SSR / 静的サイト生成
- デプロイ: Cloud Storage + Cloud CDN または Node サーバー
- 依存: Kong APIゲートウェイ

**Airflow** — apps/airflow
- 責務: DAGs によるワークフロー・バッチオーケストレーション（AIオラクル処理のスケジュール等）
- デプロイ: infra (Docker Compose) / GKE
- 依存: Redis（ブローカー）, PostgreSQL（メタデータ）

### 監視 & 可観測性 (GCP)

1. **メトリクス (Cloud Monitoring)**
   - 提案提出レート
   - 投票参加率
   - APIレスポンスタイム
   - ブロックチェーントランザクションコスト
   - データ収集成功率
   - Airflow DAG / Celery タスク実行時間
   - GKE ノード/ポッドメトリクス
   - Cloud SQL CPU/メモリ使用率

2. **ロギング (Cloud Logging)**
   - 集中ロギング (Cloud Logging)
   - 相関IDを持つ構造化ロギング
   - ログ保持: 90日ホット, 1年コールド
   - ログシンク: BigQuery (分析用)

3. **トレーシング (Cloud Trace)**
   - 分散トレーシング
   - レイテンシ分析
   - ボトルネック特定

4. **アラート (Cloud Monitoring)**
   - APIレイテンシ > 1000ms でアラート
   - 提案処理失敗でアラート
   - ブロックチェーントランザクション失敗でアラート
   - データ収集エラーでアラート
   - Airflow DAG / Celery タスク失敗でアラート
   - Cloud SQL CPU > 80% でアラート
   - Memorystore メモリ > 80% でアラート

5. **プロファイリング (Cloud Profiler)**
   - CPU プロファイリング
   - メモリプロファイリング
   - パフォーマンス最適化

### CI/CD パイプライン (GCP)

```
GitHub → Cloud Build → Artifact Registry → GKE/Cloud Run
  ↓
  ├── ユニットテスト実行
  ├── コンテナイメージビルド
  ├── イメージスキャン (脆弱性検査)
  ├── Artifact Registry にプッシュ
  ├── ステージング環境にデプロイ
  ├── 統合テスト実行
  └── 本番環境にデプロイ (手動承認)
```

### セキュリティ (GCP)

1. **ネットワークセキュリティ**
   - Cloud Armor (DDoS保護, WAF)
   - VPC Service Controls (データ流出防止)
   - Private Google Access (プライベート接続)

2. **認証・認可**
   - Cloud IAM (アクセス制御)
   - Service Accounts (マイクロサービス認証)
   - Cloud KMS (暗号化キー管理)

3. **データセキュリティ**
   - Cloud SQL 暗号化 (保存時・転送時)
   - Cloud Storage 暗号化
   - Cloud KMS 統合

4. **監査・コンプライアンス**
   - Cloud Audit Logs (監査ログ)
   - Cloud Security Command Center (セキュリティ監視)

## 将来の拡張

### Phase 2 機能

1. **異端の強みメカニズム (高度)**
   - 加重少数派投票報酬
   - 過去精度ベースの加重
   - 投票力の時間減衰

2. **高度な異常検知**
   - 機械学習ベースの異常検知
   - URLの行動分析
   - 予測的リスクスコアリング

3. **マルチチェーン対応**
   - 複数L2ネットワークにデプロイ
   - クロスチェーン投票集約
   - チェーン間統一ホワイトリスト/ブラックリスト

4. **ブラウザ拡張機能**
   - リアルタイムURL警告
   - ブラウザセキュリティ統合
   - ユーザーフレンドリーUI

5. **ウォレット統合**
   - MetaMask統合
   - トランザクションセキュリティチェック
   - フィッシング検出

### Phase 3 機能

1. **評判システム**
   - 永続的なキュレーター評判スコア
   - 評判ベースの投票力
   - 時間経過による評判減衰

2. **アピールメカニズム**
   - 分類に対する正式なアピールプロセス
   - シニアキュレーターによるアピール投票
   - アピール保証金要件

3. **ガバナンス**
   - パラメータ変更向けDAOガバナンス
   - プロトコルアップグレード向けコミュニティ投票
   - トレジャリー管理

4. **高度な分析**
   - 脅威インテリジェンスダッシュボード
   - トレンド分析とレポート
   - セキュリティ研究ツール統合
