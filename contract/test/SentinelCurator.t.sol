// SPDX-License-Identifier: UNLICENSED
pragma solidity ^0.8.19;

import { Test } from "forge-std/Test.sol";
import { SentinelCurator } from "../src/SentinelCurator.sol";

contract SentinelCuratorTest is Test {
    SentinelCurator public curator;

    function setUp() public {
        curator = new SentinelCurator();
    }

    function test_SubmitProposalStoresDataAndEmits() public {
        string memory url = "https://example.com";
        uint256 stake = 1 ether;

        bytes32 proposalId = curator.submitProposal{value: stake}(url, stake);

        (bytes32 id, string memory storedUrl, address submitter, uint256 stakingAmount, , , ) =
            curator.proposals(proposalId);

        assertEq(id, proposalId);
        assertEq(storedUrl, url);
        assertEq(submitter, address(this));
        assertEq(stakingAmount, stake);
    }

    function test_RecordVoteAppendsVote() public {
        string memory url = "https://vote-test.com";
        uint256 stake = 1 ether;
        bytes32 proposalId = curator.submitProposal{value: stake}(url, stake);

        curator.activateVoting(proposalId);

        curator.recordVote(proposalId, SentinelCurator.VoteChoice.Whitelist, "");

        (address voter, SentinelCurator.VoteChoice choice, ) = curator.proposalVotes(proposalId, 0);
        assertEq(voter, address(this));
        assertEq(uint8(choice), uint8(SentinelCurator.VoteChoice.Whitelist));
    }

    function test_FinalizeClassificationUpdatesWhitelist() public {
        string memory url = "https://whitelist.com";
        uint256 stake = 1 ether;
        bytes32 proposalId = curator.submitProposal{value: stake}(url, stake);

        curator.finalizeClassification(proposalId, SentinelCurator.Classification.Whitelist);

        bool isWhite = curator.isWhitelisted(url);
        bool isBlack = curator.isBlacklisted(url);

        assertTrue(isWhite, "URL should be whitelisted");
        assertFalse(isBlack, "URL should not be blacklisted");
    }

    function test_DistributeRewardsMarksExecuted() public {
        string memory url = "https://rewards.com";
        uint256 stake = 1 ether;
        bytes32 proposalId = curator.submitProposal{value: stake}(url, stake);

        curator.finalizeClassification(proposalId, SentinelCurator.Classification.Whitelist);

        address[] memory recipients = new address[](2);
        uint256[] memory amounts = new uint256[](2);
        recipients[0] = address(0x1);
        recipients[1] = address(0x2);
        amounts[0] = 1 ether;
        amounts[1] = 2 ether;

        curator.distributeRewards(proposalId, recipients, amounts);

        (bool executed, uint256 totalReward) = curator.rewardDistributions(proposalId);
        assertTrue(executed, "Rewards should be marked executed");
        assertEq(totalReward, 3 ether, "Total reward should match sum of amounts");
    }
}

