// SPDX-License-Identifier: MIT
pragma solidity ^0.8.13;

import {Script} from "forge-std/Script.sol";
import {ProposalRegistry} from "../src/ProposalRegistry.sol";

contract DeployProposalRegistryScript is Script {
    function run() public returns (ProposalRegistry registry) {
        vm.startBroadcast();
        registry = new ProposalRegistry();
        vm.stopBroadcast();
    }
}
