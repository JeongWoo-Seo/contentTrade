// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import {Script, console2} from "forge-std/Script.sol";
import {RegistContentVerifier} from "../src/RegistContentVerifier.sol";
import {GenerateTradeVerifier} from "../src/GenerateTradeVerifier.sol";
import {ApproveTradeVerifier} from "../src/ApproveTradeVerifier.sol";
import {ContentTrade} from "../src/Trade.sol";

contract Deploy is Script {
    string constant DEPLOYMENTS_DIR = "deployments";

    string constant MNEMONIC =
        "test test test test test test test test test test test junk";

    struct DeploymentData {
        address registVerifier;
        address generateTradeVerifier;
        address approveTradeVerifier;
        address contentTrade;
    }

    function run() external {
        uint256 deployerPrivateKey = vm.deriveKey(MNEMONIC, 0);
        uint256 chainId = block.chainid;

        string memory path = string.concat(
            DEPLOYMENTS_DIR,
            "/",
            vm.toString(chainId),
            ".json"
        );

        console2.log("Deployer:", vm.addr(deployerPrivateKey));
        console2.log("Chain ID:", chainId);

        DeploymentData memory deployment;

        vm.startBroadcast(deployerPrivateKey);

        deployment = _deployVerifiers(deployment);
        deployment = _deployContentTrade(deployment);

        vm.stopBroadcast();

        // 기존 JSON 파일이 있으면 새 배포 정보로 덮어쓰기
        _saveDeployment(path, chainId, deployment);
    }

    // =====================================================
    // 2. Verifier 배포
    // =====================================================

    function _deployVerifiers(
        DeploymentData memory d
    ) internal returns (DeploymentData memory) {
        d.registVerifier = address(new RegistContentVerifier());
        console2.log("RegistContentVerifier deployed:", d.registVerifier);

        d.generateTradeVerifier = address(new GenerateTradeVerifier());
        console2.log(
            "GenerateTradeVerifier deployed:",
            d.generateTradeVerifier
        );

        d.approveTradeVerifier = address(new ApproveTradeVerifier());
        console2.log("ApproveTradeVerifier deployed:", d.approveTradeVerifier);

        return d;
    }
    // =====================================================
    // 3. ContentTrade 배포
    // =====================================================

    function _deployContentTrade(
        DeploymentData memory d
    ) internal returns (DeploymentData memory) {
        d.contentTrade = address(
            new ContentTrade(
                d.registVerifier,
                d.generateTradeVerifier,
                d.approveTradeVerifier
            )
        );

        console2.log("ContentTrade deployed:", d.contentTrade);

        return d;
    }

    // =====================================================
    // 4. 배포 결과 저장
    // =====================================================

    function _saveDeployment(
        string memory path,
        uint256 chainId,
        DeploymentData memory d
    ) internal {
        string memory obj = "contentTradeDeployment";

        vm.serializeUint(obj, "chainId", chainId);

        vm.serializeAddress(obj, "registContentVerifier", d.registVerifier);

        vm.serializeAddress(
            obj,
            "generateTradeVerifier",
            d.generateTradeVerifier
        );

        vm.serializeAddress(
            obj,
            "approveTradeVerifier",
            d.approveTradeVerifier
        );

        vm.serializeAddress(obj, "contentTrade", d.contentTrade);

        string memory finalJson = vm.serializeUint(
            obj,
            "deployedAt",
            block.timestamp
        );

        vm.writeJson(finalJson, path);

        console2.log("Deployment saved to:", path);
    }

    // =====================================================
    // Utility
    // =====================================================

    function _hasCode(address addr) internal view returns (bool) {
        return addr != address(0) && addr.code.length > 0;
    }
}
