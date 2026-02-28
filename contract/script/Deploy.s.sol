// SPDX-License-Identifier: MIT
pragma solidity ^0.8.20;

import "forge-std/Script.sol";
import "../src/Blitz.sol";
import "forge-std/console.sol";
contract Deploy is Script {
    function run() external {
        uint256 privateKey = vm.envUint("PRIVATE_KEY");

        vm.startBroadcast(privateKey);
        address signer = vm.addr(privateKey);

        Blitz contractInstance = new Blitz(signer);
        console.log("Contract deployed to:", address(contractInstance));

        vm.stopBroadcast();
    }
}
