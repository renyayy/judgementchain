// SPDX-License-Identifier: MIT
pragma solidity ^0.8.13;

import {Test} from "forge-std/Test.sol";
import {ProposalRegistry} from "../src/ProposalRegistry.sol";

contract ProposalRegistryTest is Test {
    ProposalRegistry public registry;
    address public voter1;
    address public voter2;

    function setUp() public {
        registry = new ProposalRegistry();
        voter1 = makeAddr("voter1");
        voter2 = makeAddr("voter2");
    }

    function test_SubmitAndGetProposal() public {
        string memory url = "https://example.com";
        uint256 stakingAmount = 1 ether;
        bytes memory metadata = "{}";

        bytes32 proposalId = registry.submitProposal(url, stakingAmount, metadata);
        assertTrue(proposalId != bytes32(0));

        ProposalRegistry.Proposal memory p = registry.getProposal(proposalId);
        assertEq(p.id, proposalId);
        assertEq(p.url, url);
        assertEq(p.submitter, address(this));
        assertEq(p.stakingAmount, stakingAmount);
        assertEq(p.submittedAt, block.timestamp);
        assertEq(uint256(p.status), 0); // awaiting_analysis
        assertEq(p.reportHash, bytes32(0));
        assertEq(p.finalizedAt, 0);
    }

    function test_SubmitProposal_RejectsEmptyUrl() public {
        vm.expectRevert("ProposalRegistry: url required");
        registry.submitProposal("", 1 ether, "");
    }

    function test_GetProposalCount() public {
        assertEq(registry.getProposalCount(), 0);
        registry.submitProposal("https://a.com", 1 ether, "");
        assertEq(registry.getProposalCount(), 1);
        registry.submitProposal("https://b.com", 2 ether, "");
        assertEq(registry.getProposalCount(), 2);
    }

    function test_GetProposalIdAt() public {
        bytes32 id1 = registry.submitProposal("https://a.com", 1 ether, "");
        bytes32 id2 = registry.submitProposal("https://b.com", 1 ether, "");
        assertEq(registry.getProposalIdAt(0), id1);
        assertEq(registry.getProposalIdAt(1), id2);
    }

    function test_GetProposalIdAt_OutOfBounds() public {
        vm.expectRevert("ProposalRegistry: index out of bounds");
        registry.getProposalIdAt(0);
    }

    function test_RecordVoteAndGetVotes() public {
        bytes32 proposalId = registry.submitProposal("https://example.com", 1 ether, "");
        bytes memory sig = "0x1234";

        vm.prank(voter1);
        registry.recordVote(proposalId, 0, sig); // whitelist

        ProposalRegistry.Vote[] memory votes = registry.getVotes(proposalId);
        assertEq(votes.length, 1);
        assertEq(votes[0].proposalId, proposalId);
        assertEq(votes[0].voter, voter1);
        assertEq(uint256(votes[0].vote), 0);
        assertEq(votes[0].timestamp, block.timestamp);
        assertEq(votes[0].signature, sig);
        assertTrue(registry.hasVoted(proposalId, voter1));
        assertEq(registry.getVoteCount(proposalId), 1);
    }

    function test_RecordVote_RejectsDuplicateVote() public {
        bytes32 proposalId = registry.submitProposal("https://example.com", 1 ether, "");
        vm.prank(voter1);
        registry.recordVote(proposalId, 0, "");
        vm.prank(voter1);
        vm.expectRevert("ProposalRegistry: already voted");
        registry.recordVote(proposalId, 1, "");
    }

    function test_RecordVote_RejectsInvalidProposal() public {
        bytes32 badId = keccak256("nonexistent");
        vm.prank(voter1);
        vm.expectRevert("ProposalRegistry: proposal not found");
        registry.recordVote(badId, 0, "");
    }

    function test_RecordVote_RejectsInvalidVoteValue() public {
        bytes32 proposalId = registry.submitProposal("https://example.com", 1 ether, "");
        vm.prank(voter1);
        vm.expectRevert("ProposalRegistry: invalid vote");
        registry.recordVote(proposalId, 3, "");
    }

    function test_GetVotes_MultipleVoters() public {
        bytes32 proposalId = registry.submitProposal("https://example.com", 1 ether, "");
        vm.prank(voter1);
        registry.recordVote(proposalId, 0, "sig1"); // whitelist
        vm.prank(voter2);
        registry.recordVote(proposalId, 1, "sig2"); // blacklist

        ProposalRegistry.Vote[] memory votes = registry.getVotes(proposalId);
        assertEq(votes.length, 2);
        assertEq(votes[0].voter, voter1);
        assertEq(uint256(votes[0].vote), 0);
        assertEq(votes[1].voter, voter2);
        assertEq(uint256(votes[1].vote), 1);
        assertEq(registry.getVoteCount(proposalId), 2);
    }

    function test_GetVotes_EmptyForUnknownProposal() public {
        bytes32 unknownId = keccak256("unknown");
        ProposalRegistry.Vote[] memory votes = registry.getVotes(unknownId);
        assertEq(votes.length, 0);
        assertEq(registry.getVoteCount(unknownId), 0);
    }
}
