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

    mapping(bytes32 => Proposal) public proposals;
    bytes32[] public proposalIds;
    mapping(address => uint256) private _submitterNonce;

    mapping(bytes32 => Vote[]) private _proposalVotes;
    mapping(bytes32 => mapping(address => bool)) public hasVoted;

    event ProposalSubmitted(bytes32 indexed proposalId, address indexed submitter, string url, uint256 stakingAmount);
    event VoteRecorded(bytes32 indexed proposalId, address indexed voter, uint8 vote);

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
}
