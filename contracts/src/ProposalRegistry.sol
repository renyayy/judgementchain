// SPDX-License-Identifier: MIT
pragma solidity ^0.8.13;

/// @title ProposalRegistry
/// @notice 02-design の Proposal 構造体に準拠した提案レジストリ
contract ProposalRegistry {
    // status: 0=awaiting_analysis, 1=voting_ready, 2=voting_active, 3=finalized
    // classification: 0=whitelist, 1=blacklist, 2=inconclusive
    struct Proposal {
        bytes32 id;
        string url;
        address submitter;
        uint256 stakingAmount;
        uint256 submittedAt;
        uint8 status;
        bytes32 reportHash;
        uint8 classification;
        uint256 finalizedAt;
    }

    // vote: 0=whitelist, 1=blacklist, 2=abstain
    struct Vote {
        bytes32 proposalId;
        address voter;
        uint8 vote;
        uint256 timestamp;
        bytes signature;
    }

    /// @notice 02-design RewardDistribution: 報酬分配記録
    struct RewardDistribution {
        bytes32 proposalId;
        address[] recipients;
        uint256[] amounts;
        uint256 distributedAt;
    }

    mapping(bytes32 => Proposal) public proposals;
    bytes32[] public proposalIds;
    mapping(address => uint256) private _submitterNonce;

    mapping(bytes32 => Vote[]) private _proposalVotes;
    mapping(bytes32 => mapping(address => bool)) public hasVoted;

    /// @notice proposalId => 報酬分配記録（1提案1回のみ）
    mapping(bytes32 => RewardDistribution) private _rewardDistributions;
    /// @notice 分配済みかどうか（distributedAt != 0）
    mapping(bytes32 => bool) public rewardsDistributed;

    /// @notice 02-design C4: ホワイトリスト/ブラックリストストレージ
    mapping(string => bool) public whitelist;
    mapping(string => bool) public blacklist;

    event ProposalSubmitted(bytes32 indexed proposalId, address indexed submitter, string url, uint256 stakingAmount);
    event VoteRecorded(bytes32 indexed proposalId, address indexed voter, uint8 vote);
    event ClassificationFinalized(bytes32 indexed proposalId, uint8 classification, bytes32 reportHash, uint256 finalizedAt);
    event RewardsDistributed(bytes32 indexed proposalId, uint256 recipientCount, uint256 distributedAt);
    event WhitelistUpdated(string url, bool added);
    event BlacklistUpdated(string url, bool added);

    /// @notice 提案を登録する
    /// @param url 提案URL
    /// @param stakingAmount ステーキング量（wei）
    /// @param metadata メタデータ（オンチェーンでは参照用、空でも可）
    /// @return proposalId 発行された提案ID
    function submitProposal(
        string calldata url,
        uint256 stakingAmount,
        bytes calldata metadata
    ) external returns (bytes32 proposalId) {
        require(bytes(url).length > 0, "ProposalRegistry: url required");
        uint256 nonce = _submitterNonce[msg.sender]++;
        proposalId = keccak256(
            abi.encodePacked(block.chainid, address(this), msg.sender, url, block.timestamp, nonce)
        );
        require(proposals[proposalId].submittedAt == 0, "ProposalRegistry: duplicate");

        proposals[proposalId] = Proposal({
            id: proposalId,
            url: url,
            submitter: msg.sender,
            stakingAmount: stakingAmount,
            submittedAt: block.timestamp,
            status: 0, // awaiting_analysis
            reportHash: bytes32(0),
            classification: 0,
            finalizedAt: 0
        });
        proposalIds.push(proposalId);
        emit ProposalSubmitted(proposalId, msg.sender, url, stakingAmount);
        return proposalId;
    }

    /// @notice 提案を取得する
    /// @param proposalId 提案ID
    /// @return 提案構造体（存在しない場合は submittedAt が 0）
    function getProposal(bytes32 proposalId) external view returns (Proposal memory) {
        return proposals[proposalId];
    }

    /// @notice 登録済み提案IDの件数
    function getProposalCount() external view returns (uint256) {
        return proposalIds.length;
    }

    /// @notice インデックスで提案IDを取得
    function getProposalIdAt(uint256 index) external view returns (bytes32) {
        require(index < proposalIds.length, "ProposalRegistry: index out of bounds");
        return proposalIds[index];
    }

    /// @notice 投票を記録する（重複投票防止）
    /// @param proposalId 提案ID
    /// @param vote 0=whitelist, 1=blacklist, 2=abstain
    /// @param signature キュレーター署名（監査用）
    function recordVote(
        bytes32 proposalId,
        uint8 vote,
        bytes calldata signature
    ) external {
        require(proposals[proposalId].submittedAt != 0, "ProposalRegistry: proposal not found");
        require(!hasVoted[proposalId][msg.sender], "ProposalRegistry: already voted");
        require(vote <= 2, "ProposalRegistry: invalid vote");

        _proposalVotes[proposalId].push(
            Vote({
                proposalId: proposalId,
                voter: msg.sender,
                vote: vote,
                timestamp: block.timestamp,
                signature: signature
            })
        );
        hasVoted[proposalId][msg.sender] = true;
        emit VoteRecorded(proposalId, msg.sender, vote);
    }

    /// @notice 提案に対する投票一覧を取得する
    /// @param proposalId 提案ID
    /// @return 投票の配列
    function getVotes(bytes32 proposalId) external view returns (Vote[] memory) {
        return _proposalVotes[proposalId];
    }

    /// @notice 提案に対する投票数を取得する
    function getVoteCount(bytes32 proposalId) external view returns (uint256) {
        return _proposalVotes[proposalId].length;
    }

    /// @notice 分類を確定する（02-design C3）
    /// @param proposalId 提案ID
    /// @param classification 0=whitelist, 1=blacklist, 2=inconclusive
    /// @param reportHash プロファイリングレポートのIPFSハッシュ等
    function finalizeClassification(
        bytes32 proposalId,
        uint8 classification,
        bytes32 reportHash
    ) external {
        Proposal storage p = proposals[proposalId];
        require(p.submittedAt != 0, "ProposalRegistry: proposal not found");
        require(p.status != 3, "ProposalRegistry: already finalized");
        require(classification <= 2, "ProposalRegistry: invalid classification");

        p.status = 3;
        p.classification = classification;
        p.reportHash = reportHash;
        p.finalizedAt = block.timestamp;
        emit ClassificationFinalized(proposalId, classification, reportHash, block.timestamp);
    }

    /// @notice 報酬分配を記録する（02-design C3）。実際のトークン送金は別コントラクトで実施想定。
    /// @param proposalId 提案ID
    /// @param recipients 報酬受取アドレス
    /// @param amounts 各受取人の報酬量（wei）
    function distributeRewards(
        bytes32 proposalId,
        address[] calldata recipients,
        uint256[] calldata amounts
    ) external {
        require(proposals[proposalId].submittedAt != 0, "ProposalRegistry: proposal not found");
        require(proposals[proposalId].status == 3, "ProposalRegistry: not finalized");
        require(!rewardsDistributed[proposalId], "ProposalRegistry: rewards already distributed");
        require(recipients.length == amounts.length, "ProposalRegistry: length mismatch");

        RewardDistribution storage rd = _rewardDistributions[proposalId];
        rd.proposalId = proposalId;
        rd.distributedAt = block.timestamp;
        for (uint256 i = 0; i < recipients.length; i++) {
            rd.recipients.push(recipients[i]);
            rd.amounts.push(amounts[i]);
        }
        rewardsDistributed[proposalId] = true;
        emit RewardsDistributed(proposalId, recipients.length, block.timestamp);
    }

    /// @notice 提案に紐づく報酬分配を取得する
    function getRewardDistribution(bytes32 proposalId)
        external
        view
        returns (address[] memory recipients, uint256[] memory amounts, uint256 distributedAt)
    {
        RewardDistribution storage rd = _rewardDistributions[proposalId];
        return (rd.recipients, rd.amounts, rd.distributedAt);
    }

    // --- C4: ホワイトリスト/ブラックリスト管理 (02-design) ---

    /// @notice URL をホワイトリストに追加する
    function addToWhitelist(string calldata url) external {
        require(bytes(url).length > 0, "ProposalRegistry: url required");
        whitelist[url] = true;
        if (blacklist[url]) blacklist[url] = false;
        emit WhitelistUpdated(url, true);
    }

    /// @notice URL をホワイトリストから削除する
    function removeFromWhitelist(string calldata url) external {
        require(bytes(url).length > 0, "ProposalRegistry: url required");
        whitelist[url] = false;
        emit WhitelistUpdated(url, false);
    }

    /// @notice URL をブラックリストに追加する
    function addToBlacklist(string calldata url) external {
        require(bytes(url).length > 0, "ProposalRegistry: url required");
        blacklist[url] = true;
        if (whitelist[url]) whitelist[url] = false;
        emit BlacklistUpdated(url, true);
    }

    /// @notice URL をブラックリストから削除する
    function removeFromBlacklist(string calldata url) external {
        require(bytes(url).length > 0, "ProposalRegistry: url required");
        blacklist[url] = false;
        emit BlacklistUpdated(url, false);
    }

    /// @notice URL がホワイトリストに含まれるか
    function isWhitelisted(string calldata url) external view returns (bool) {
        return whitelist[url];
    }

    /// @notice URL がブラックリストに含まれるか
    function isBlacklisted(string calldata url) external view returns (bool) {
        return blacklist[url];
    }
}
