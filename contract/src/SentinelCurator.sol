// SPDX-License-Identifier: UNLICENSED
pragma solidity ^0.8.19;

/// @title Sentinel Curator DAO - Minimal On-chain Layer
/// @notice Stores proposals, votes, final classifications and reward records.
contract SentinelCurator {
    enum ProposalStatus {
        None,
        AwaitingProfiling,
        VotingActive,
        ConsensusReached,
        Finalized
    }

    enum VoteChoice {
        Abstain,
        Whitelist,
        Blacklist
    }

    enum Classification {
        Unknown,
        Whitelist,
        Blacklist,
        Inconclusive
    }

    struct Proposal {
        bytes32 id;
        string url;
        address submitter;
        uint256 stakingAmount;
        uint64 submittedAt;
        ProposalStatus status;
        Classification classification;
    }

    struct Vote {
        address voter;
        VoteChoice choice;
        uint64 timestamp;
    }

    struct RewardDistribution {
        bool executed;
        uint256 totalReward;
    }

    address public owner;

    mapping(bytes32 => Proposal) public proposals;
    mapping(bytes32 => Vote[]) public proposalVotes;
    mapping(string => bool) public whitelist;
    mapping(string => bool) public blacklist;
    mapping(bytes32 => RewardDistribution) public rewardDistributions;

    event ProposalSubmitted(bytes32 indexed proposalId, string url, address indexed submitter, uint256 stakingAmount);
    event VoteRecorded(bytes32 indexed proposalId, address indexed voter, VoteChoice choice);
    event ClassificationFinalized(bytes32 indexed proposalId, Classification classification);
    event RewardsDistributed(bytes32 indexed proposalId, uint256 totalReward, uint256 recipientCount);

    modifier onlyOwner() {
        _onlyOwner();
        _;
    }

    function _onlyOwner() internal view {
        require(msg.sender == owner, "Sender is not owner");
    }

    constructor() {
        owner = msg.sender;
    }

    /// @notice Submit a new URL proposal with an attached stake.
    /// @dev For MVP, the stake is sent as native ETH via msg.value.
    function submitProposal(string calldata url, uint256 stakingAmount) external payable returns (bytes32 proposalId) {
        require(bytes(url).length > 0, "URL required");
        require(stakingAmount > 0, "Stake required");
        require(msg.value == stakingAmount, "msg.value must equal stake");

        proposalId = keccak256(abi.encodePacked(url, msg.sender, block.timestamp, block.prevrandao));
        require(proposals[proposalId].id == 0, "Proposal already exists");

        proposals[proposalId] = Proposal({
            id: proposalId,
            url: url,
            submitter: msg.sender,
            stakingAmount: stakingAmount,
            submittedAt: uint64(block.timestamp),
            status: ProposalStatus.AwaitingProfiling,
            classification: Classification.Unknown
        });

        emit ProposalSubmitted(proposalId, url, msg.sender, stakingAmount);
    }

    /// @notice Record a vote for a proposal.
    /// @param proposalId The id of the proposal.
    /// @param choice The vote choice: 0 = Abstain, 1 = Whitelist, 2 = Blacklist.
    /// @param signature Included for future off-chain verification; not used in this minimal contract.
    function recordVote(bytes32 proposalId, VoteChoice choice, bytes calldata signature) external {
        Proposal storage p = proposals[proposalId];
        require(p.id != 0, "Unknown proposal");
        require(p.status == ProposalStatus.VotingActive || p.status == ProposalStatus.AwaitingProfiling, "Voting not active");
        // signature parameter reserved for future verification, avoid unused variable warning
        signature;

        proposalVotes[proposalId].push(
            Vote({voter: msg.sender, choice: choice, timestamp: uint64(block.timestamp)})
        );

        emit VoteRecorded(proposalId, msg.sender, choice);
    }

    /// @notice Finalize classification for a proposal and update whitelist/blacklist mappings.
    /// @dev Off-chain backend is expected to compute consensus and call this.
    function finalizeClassification(bytes32 proposalId, Classification classification) external onlyOwner {
        Proposal storage p = proposals[proposalId];
        require(p.id != 0, "Unknown proposal");
        require(p.status != ProposalStatus.Finalized, "Already finalized");
        require(classification != Classification.Unknown, "Invalid classification");

        p.classification = classification;
        p.status = ProposalStatus.Finalized;

        if (classification == Classification.Whitelist) {
            whitelist[p.url] = true;
            blacklist[p.url] = false;
        } else if (classification == Classification.Blacklist) {
            blacklist[p.url] = true;
            whitelist[p.url] = false;
        }

        emit ClassificationFinalized(proposalId, classification);
    }

    /// @notice Distribute rewards information for a finalized proposal.
    /// @dev This minimal implementation only records the total reward; actual token transfers are out of scope.
    function distributeRewards(bytes32 proposalId, address[] calldata recipients, uint256[] calldata amounts) external onlyOwner {
        require(recipients.length == amounts.length, "Length mismatch");
        Proposal storage p = proposals[proposalId];
        require(p.id != 0, "Unknown proposal");
        require(p.status == ProposalStatus.Finalized, "Not finalized");

        RewardDistribution storage dist = rewardDistributions[proposalId];
        require(!dist.executed, "Already executed");

        uint256 total;
        for (uint256 i = 0; i < amounts.length; i++) {
            total += amounts[i];
        }

        dist.executed = true;
        dist.totalReward = total;

        emit RewardsDistributed(proposalId, total, recipients.length);
    }

    /// @notice Helper to manually move a proposal into voting state (e.g. after profiling is done).
    function activateVoting(bytes32 proposalId) external onlyOwner {
        Proposal storage p = proposals[proposalId];
        require(p.id != 0, "Unknown proposal");
        require(p.status == ProposalStatus.AwaitingProfiling, "Invalid status");
        p.status = ProposalStatus.VotingActive;
    }

    /// @notice Returns whether a URL is currently whitelisted.
    function isWhitelisted(string calldata url) external view returns (bool) {
        return whitelist[url];
    }

    /// @notice Returns whether a URL is currently blacklisted.
    function isBlacklisted(string calldata url) external view returns (bool) {
        return blacklist[url];
    }
}

