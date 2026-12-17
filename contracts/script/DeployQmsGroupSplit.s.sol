// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import {QmsGroupSplit} from "../src/QmsGroupSplit.sol";

interface VmScript {
    function envUint(string calldata name) external returns (uint256);
    function startBroadcast(uint256 privateKey) external;
    function stopBroadcast() external;
}

contract DeployQmsGroupSplit {
    VmScript private constant vm =
        VmScript(address(uint160(uint256(keccak256("hevm cheat code")))));

    function run() external returns (QmsGroupSplit deployed) {
        uint256 deployerPrivateKey = vm.envUint("DEPLOYER_PRIVATE_KEY");
        vm.startBroadcast(deployerPrivateKey);
        deployed = new QmsGroupSplit();
        vm.stopBroadcast();
    }
}
