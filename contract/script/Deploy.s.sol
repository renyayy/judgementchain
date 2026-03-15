// SPDX-License-Identifier: UNLICENSED
pragma solidity ^0.8.19;

import { Script } from "forge-std/Script.sol";
import { SentinelCurator } from "../src/SentinelCurator.sol";

contract Deploy is Script {
    function run() public {
        vm.startBroadcast();
        new SentinelCurator();
        vm.stopBroadcast();
    }
}
