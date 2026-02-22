import hre from "hardhat";
import { ethers } from "ethers";
import dotenv from 'dotenv';
dotenv.config();

async function main() {
    console.log("🚀 Starting Deployment...");

    // Create provider and wallet directly
    const WSS_URL = process.env.WSS_BASE_URL && process.env.API_KEY 
        ? `${process.env.WSS_BASE_URL}?key=${process.env.API_KEY}` 
        : "wss://ethereum-rpc.publicnode.com";
    const provider = new ethers.WebSocketProvider(WSS_URL);
    const wallet = new ethers.Wallet(process.env.PRIVATE_KEY, provider);
    
    console.log(`Deploying contracts with the account: ${wallet.address}`);

    // 1. Deploy Sushi -> Uni
    const sushiToUniArtifact = await import("../artifacts/contracts/SushiToUni.sol/HardcodedSushiToUni.json");
    const SushiToUni = new ethers.ContractFactory(
        sushiToUniArtifact.default.abi,
        sushiToUniArtifact.default.bytecode,
        wallet
    );
    const sushiToUni = await SushiToUni.deploy();
    await sushiToUni.waitForDeployment(); 
    const sushiToUniAddress = await sushiToUni.getAddress();
    console.log(`✅ SushiToUni deployed to: ${sushiToUniAddress}`);

    // 2. Deploy Uni -> Sushi
    const uniToSushiArtifact = await import("../artifacts/contracts/UniToSushi.sol/HardcodedUniToSushi.json");
    const UniToSushi = new ethers.ContractFactory(
        uniToSushiArtifact.default.abi,
        uniToSushiArtifact.default.bytecode,
        wallet
    );
    const uniToSushi = await UniToSushi.deploy();
    await uniToSushi.waitForDeployment();
    const uniToSushiAddress = await uniToSushi.getAddress();
    console.log(`✅ UniToSushi deployed to: ${uniToSushiAddress}`);

    console.log("\n🎉 Deployment Complete! Copy the addresses above to your .env file.");
}

main().catch((error) => {
    console.error(error);
    process.exitCode = 1;
});