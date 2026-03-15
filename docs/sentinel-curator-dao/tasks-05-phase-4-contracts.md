# Phase 4: スマートコントラクト実装（詳細タスク）

design.md の「ブロックチェーンレイヤーコンポーネント」および requirements.md の要件2・4・5・6（提案・投票・報酬・不変記録）に基づく Solidity 実装です。Sepolia テストネットを想定しています。

---

## 4.1 基本的なスマートコントラクト構造

### 4.1.1 Proposal struct 定義

- **目的**: オンチェーンで提案を表現する型を定義する（design.md ブロックチェーンストレージスキーマ）。
- **実施内容**:
  - フィールド例: url (string), submitter (address), stakingAmount (uint256), status (enum または uint8), createdAt (uint256), votingEndTime (uint256), classification (uint8: 0=未定, 1=whitelist, 2=blacklist, 3=inconclusive)。
  - ガス節約のため、bytes32 で url のハッシュを保存し、フルURLはイベントで emit する方式も検討可。
  - mapping(bytes32 => Proposal) public proposals; で proposalId（bytes32）から Proposal を参照。
- **完了条件**: コンパイルが通り、テストから struct の読み書きができる。

### 4.1.2 Vote struct 定義

- **目的**: 1票をオンチェーンで表現する。
- **実施内容**:
  - フィールド: voter (address), vote (uint8: 1=whitelist, 2=blacklist, 3=abstain), timestamp (uint256)。
  - mapping(bytes32 => Vote[]) public proposalVotes; または mapping(bytes32 => mapping(address => Vote)) で重複投票を防ぐ。
- **完了条件**: コンパイルが通り、投票データを格納・取得できる。

### 4.1.3 RewardDistribution struct 定義

- **目的**: 報酬分配の結果をオンチェーンに記録する（design.md）。
- **実施内容**:
  - フィールド例: totalDistributed (uint256), recipientCount (uint256), executed (bool)。個別の (recipient, amount) は配列またはイベントで記録。
  - mapping(bytes32 => RewardDistribution) public rewardDistributions;
  - 必要に応じて recipient ごとの支払い済みフラグを mapping(address => bool) で管理。
- **完了条件**: 報酬分配の実行状態をオンチェーンで追跡できる。

---

## 4.2 提案管理コントラクト

### 4.2.1 submitProposal 関数実装

- **目的**: ユーザーがURLとステーキング額で提案を登録する（要件2、design.md submitProposal）。
- **実施内容**:
  - シグネチャ: `function submitProposal(string memory url, uint256 stakingAmount) external returns (bytes32 proposalId)`。
  - 最小ステーキング額チェック（design.md 正確性プロパティ2）。不足なら revert。
  - トークンをコントラクトに転送（transferFrom または payable で msg.value）。ロックは投票終了まで。
  - proposalId = keccak256(abi.encodePacked(url, msg.sender, block.timestamp)) 等で一意に生成。Proposal を proposals[proposalId] に保存。status = AwaitingProfiling または VotingActive（バックエンドでプロファイリング後に投票開始する場合は、オンチェーンでは「提出済み」のみでも可）。
  - イベント ProposalSubmitted(proposalId, url, msg.sender, stakingAmount) を emit。
- **受け入れ基準（要件2）**: URL・提出者アドレス・ステーキング額をオンチェーンに保存する。

### 4.2.2 getProposal 関数実装

- **目的**: 提案詳細を読み取る（view）。
- **実施内容**:
  - `function getProposal(bytes32 proposalId) external view returns (Proposal memory)` または個別フィールドを返す getter。proposals[proposalId] を返す。存在しない proposalId は空または revert。
- **完了条件**: フロント・バックエンドから提案内容を参照できる。

### 4.2.3 提案ストレージ管理

- **目的**: 提案の状態遷移をオンチェーンで一貫して更新する。
- **実施内容**:
  - 投票開始・終了・分類確定時に、バックエンドまたはオラクル役のアドレスが status / classification を更新する関数を呼ぶ設計にするか、オンチェーンでは「提出・投票・最終化」のみとし、細かい状態はオフチェーンに任せるか方針を決める。
  - 必要なら onlyRole や onlyOwner で更新権限を制限。不変性（要件6）を満たすため、一度確定したデータは上書きしない。
- **完了条件**: 提案データが意図したライフサイクルで更新され、改ざんされない。

---

## 4.3 投票管理コントラクト

### 4.3.1 recordVote 関数実装

- **目的**: キュレーターの投票をオンチェーンに記録する（要件4、design.md recordVote）。
- **実施内容**:
  - `function recordVote(bytes32 proposalId, uint8 vote, bytes memory signature) external` または msg.sender を投票者として記録する簡易版。
  - 署名を使う場合: オフチェーンでメッセージを署名し、コントラクトで ecrecover して投票者を特定。重複投票チェック（4.3.3）。
  - 投票期間内かつ提案が投票受付中であることを確認。Vote を proposalVotes[proposalId] に追加（または mapping(proposalId => mapping(voter => Vote)) で上書き防止）。
  - イベント VoteRecorded(proposalId, voter, vote, timestamp) を emit。
- **受け入れ基準（要件4）**: 投票・タイムスタンプ・投票者アドレスをオンチェーンに記録する。

### 4.3.2 getVotes 関数実装

- **目的**: 提案に紐づく投票一覧を取得する（view）。
- **実施内容**:
  - `function getVotes(bytes32 proposalId) external view returns (Vote[] memory)`。配列が長い場合はページネーション用に getVoteCount + getVoteAt(proposalId, index) でも可。
- **完了条件**: バックエンドまたはフロントから投票履歴を参照できる。

### 4.3.3 投票ストレージ管理

- **目的**: 1提案1投票を保証し、重複・改ざんを防ぐ。
- **実施内容**:
  - mapping(bytes32 => mapping(address => bool)) public hasVoted; で記録前にチェック。既に true なら revert。
  - 投票終了時刻を過ぎた後の recordVote は revert。
- **完了条件**: 同一アドレスが同じ提案に二重投票できず、投票終了後は記録されない。

---

## 4.4 分類・報酬コントラクト

### 4.4.1 finalizeClassification 関数実装

- **目的**: コンセンサス結果をオンチェーンに記録する（要件5・6、design.md finalizeClassification）。
- **実施内容**:
  - `function finalizeClassification(bytes32 proposalId, uint8 classification) external`。呼び出し元はバックエンドまたは承認されたオラクルに限定（onlyRole）。
  - 提案が投票終了済みであることを確認。proposals[proposalId].classification = classification, status = Finalized に更新。
  - イベント ClassificationFinalized(proposalId, classification) を emit。
- **受け入れ基準（要件6）**: 分類が最終化されたとき、最終結果をオンチェーンに記録する。

### 4.4.2 distributeRewards 関数実装

- **目的**: 正投票者と提出者にトークンを分配する（要件5、design.md distributeRewards）。
- **実施内容**:
  - `function distributeRewards(bytes32 proposalId, address[] memory recipients, uint256[] memory amounts) external`。onlyRole で制限。
  - 提案が Finalized であること、rewardDistributions[proposalId].executed が false であることを確認。実行後 true にし、再入防止。
  - コントラクトが保持するトークンから各 recipient に transfer。二重支出を防ぐため、同一 proposalId では1回のみ実行可能にする。
  - 結論不可の場合は提出者へのステーキング返却を別関数（refundStake）で行う設計でも可。
- **受け入れ基準（要件5）**: 正しく投票したキュレーターと有効な提案の提出者にトークンを分配する。誤投票者には分配しない。

### 4.4.3 ホワイトリスト/ブラックリスト管理

- **目的**: 分類結果に応じてオンチェーンのリストを更新し、検索可能にする（design.md isWhitelisted / isBlacklisted）。
- **実施内容**:
  - mapping(string => bool) public whitelist; mapping(string => bool) public blacklist;（設計通り）。URL は文字列のまままたは bytes32 で保存。
  - finalizeClassification の際に、classification が whitelist なら whitelist[url]=true、blacklist なら blacklist[url]=true を設定。結論不可の場合はリスト更新なし。
  - `function isWhitelisted(string memory url) external view returns (bool)`; `function isBlacklisted(string memory url) external view returns (bool)`; を実装。
- **完了条件**: 分類確定後にリストが更新され、view で参照できる。

---

## 4.5 スマートコントラクトテスト

### 4.5.1 提案提出テスト

- **目的**: submitProposal の正常系・異常系を検証する。
- **実施内容**: 十分なステーキングで提案が作成され proposalId が返る。最小額未満で revert。イベントが emit されることをアサート。
- **完了条件**: `forge test` がパスする。

### 4.5.2 投票記録テスト

- **目的**: recordVote の正常系・重複投票・期間外投票を検証する。
- **実施内容**: 投票期間内に1回投票が成功。同一アドレスで2回目は revert。投票終了後に投票すると revert。
- **完了条件**: テストがパスする。

### 4.5.3 報酬分配テスト

- **目的**: distributeRewards が正しい宛先に正しい額を送ることを検証する。
- **実施内容**: 正投票者リストと提出者を渡し、balance が期待通り増えること。2回実行すると revert すること。
- **完了条件**: テストがパスする。

### 4.5.4 セキュリティテスト (再入攻撃など)

- **目的**: 再入・権限・整数オーバーフロー等の脆弱性を防ぐ。
- **実施内容**: distributeRewards で recipient がコントラクトの場合の再入を防いでいるか。onlyRole が未承認アドレスで revert するか。必要なら Slither 等の静的解析を実行。
- **完了条件**: 既知のパターンについてテストまたは解析で問題がない。

---

## 4.6 スマートコントラクトデプロイ

### 4.6.1 Sepolia テストネットへのデプロイ

- **目的**: 本番に近い環境でコントラクトを動かす（design.md）。
- **実施内容**: `forge script script/Deploy.s.sol --rpc-url $SEPOLIA_RPC_URL --broadcast`。スクリプト内でコンストラクタ引数（最小ステーキング額、トークンアドレス等）を設定。デプロイ後、コントラクトアドレスを取得。
- **完了条件**: Sepolia 上でコントラクトが存在し、読み書きができる。

### 4.6.2 デプロイメントスクリプト作成

- **目的**: 再現可能なデプロイ手順を残す。
- **実施内容**: `script/Deploy.s.sol` で `vm.broadcast()` と `new SentinelCurator(...)` を実行。環境変数 `SEPOLIA_RPC_URL`、`PRIVATE_KEY` を `--rpc-url` / `--private-key` で渡す。検証は `forge verify-contract` または `cast verify-contract` で Etherscan にソースを公開。
- **完了条件**: `forge script` 実行で同じネットワークに再デプロイできる。

### 4.6.3 コントラクトアドレス記録

- **目的**: バックエンド・フロントが参照するアドレスを管理する。
- **実施内容**: デプロイ後にアドレスを .env または config に記録。.env.example に CONTRACT_ADDRESS= を追加。複数コントラクトの場合は名前付きで記録（例: SentinelCuratorDAO=0x...）。
- **完了条件**: 環境変数でアドレスを切り替えられ、ドキュメントに記載されている。
