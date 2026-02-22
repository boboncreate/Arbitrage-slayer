// --- 1. CONFIGURATION & IMPORTS ---
import hre from "hardhat";
import { ethers } from "ethers";
import dotenv from 'dotenv';
dotenv.config();

const WSS_URL = process.env.WSS_BASE_URL && process.env.API_KEY 
    ? `${process.env.WSS_BASE_URL}?key=${process.env.API_KEY}` 
    : "wss://ethereum-rpc.publicnode.com";

const provider = new ethers.WebSocketProvider(WSS_URL);

// Initialize your MetaMask Wallet
const wallet = new ethers.Wallet(process.env.PRIVATE_KEY, provider);

// --- 2. DEPLOYED SMART CONTRACTS ---
const SUSHI_TO_UNI_ADDR = process.env.SUSHI_TO_UNI_ADDR;
const UNI_TO_SUSHI_ADDR = process.env.UNI_TO_SUSHI_ADDR;

const customAbi = ["function startArb(uint256 amountWethToBorrow, uint256 minProfitDai) external"];

const sushiToUniContract = new ethers.Contract(SUSHI_TO_UNI_ADDR, customAbi, wallet);
const uniToSushiContract = new ethers.Contract(UNI_TO_SUSHI_ADDR, customAbi, wallet);

// --- 3. VERIFIED MAINNET ADDRESSES ---
const WETH = "0xC02aaA39b223FE8D0A0e5C4F27eAD9083C756Cc2";
const DAI = "0x6B175474E89094C44Da98b954EedeAC495271d0F";

const UNI_ROUTER_ADDR = "0x7a250d5630B4cF539739dF2C5dAcb4c659F2488D";
const SUSHI_ROUTER_ADDR = "0xd9e1ce17f2641f24ae83637ab66a2cca9c378b9f";

// Ethers v6 lets us use Human-Readable ABIs to bypass messy JSON imports
const routerAbi = ["function getAmountsOut(uint amountIn, address[] memory path) public view returns (uint[] memory amounts)"];

const uniRouter = new ethers.Contract(UNI_ROUTER_ADDR, routerAbi, provider);
const sushiRouter = new ethers.Contract(SUSHI_ROUTER_ADDR, routerAbi, provider);

// --- 4. ARBITRAGE PARAMETERS ---
const amountIn = ethers.parseEther("5"); // Ethers v6: Removed .utils
const path = [WETH, DAI]; 

// --- 5. THE SEARCHER LOGIC ---
provider.on('block', async (blockNumber) => {
    try {
        console.log(`\n[Block ${blockNumber}] Scanning for Arbitrage...`);

        // A. GET EXECUTABLE QUOTES
        const [uniQuotes, sushiQuotes] = await Promise.all([
            uniRouter.getAmountsOut(amountIn, path),
            sushiRouter.getAmountsOut(amountIn, path)
        ]);

        const uniDAI = uniQuotes[1];
        const sushiDAI = sushiQuotes[1];

        // B. CALCULATE GROSS SPREAD & DIRECTION (Using native JS BigInt)
        let initialOutput;
        let direction;
        
        // Ethers v6 uses standard JS math operators for BigInt
        if (uniDAI > sushiDAI) {
            direction = "Sushi -> Uni"; 
            initialOutput = sushiDAI;
        } else {
            direction = "Uni -> Sushi"; 
            initialOutput = uniDAI;
        }

        // C. ACCOUNT FOR FEES & GAS
        // 0.3% fee using BigInt math (append 'n' to numbers to make them BigInts)
        const estimatedFeeDAI = (initialOutput * 3n) / 1000n; 

        // Ethers v6: getGasPrice() is gone. We use getFeeData()
        const feeData = await provider.getFeeData();
        const gasPrice = feeData.gasPrice;
        const gasUnits = 350000n; 
        const gasCostETH = gasPrice * gasUnits;
        
        // Dynamic ETH Price Calculation
        const wethAmountFormatted = parseFloat(ethers.formatUnits(amountIn, 18));
        const ethPriceInDAI = parseFloat(ethers.formatUnits(initialOutput, 18)) / wethAmountFormatted; 
        const gasCostDAI = parseFloat(ethers.formatEther(gasCostETH)) * ethPriceInDAI;

        // D. FINAL NET PROFIT (DAI)
        const rawSpread = uniDAI > sushiDAI ? (uniDAI - sushiDAI) : (sushiDAI - uniDAI);
        const grossSpreadDAI = parseFloat(ethers.formatUnits(rawSpread, 18));
        const estimatedFeeFormatted = parseFloat(ethers.formatUnits(estimatedFeeDAI, 18));
        const netProfitDAI = grossSpreadDAI - estimatedFeeFormatted - gasCostDAI;

        console.log(`Uni: ${ethers.formatUnits(uniDAI, 18)} DAI | Sushi: ${ethers.formatUnits(sushiDAI, 18)} DAI`);
        console.log(`Gas Cost: $${gasCostDAI.toFixed(2)} | Net Profit: $${netProfitDAI.toFixed(2)} DAI`);

        // E. EXECUTION TRIGGER
        if (netProfitDAI > 15) { 
            console.log(`🔥 PROFITABLE! Triggering Flash Swap: ${direction}`);
            
            const minProfit = ethers.parseEther("15"); 

            let tx;
            try {
                if (uniDAI > sushiDAI) {
                    tx = await sushiToUniContract.startArb(amountIn, minProfit, {
                        gasLimit: 400000,
                        maxFeePerGas: gasPrice
                    });
                } else {
                    tx = await uniToSushiContract.startArb(amountIn, minProfit, {
                        gasLimit: 400000,
                        maxFeePerGas: gasPrice
                    });
                }

                console.log(`⏳ Transaction Sent! Hash: ${tx.hash}`);
                const receipt = await tx.wait();
                console.log(`✅ Arbitrage Successful in Block ${receipt.blockNumber}`);
                
            } catch (err) {
                console.error("❌ Execution Failed/Reverted:", err.reason || err.message);
            }
        }

    } catch (error) {
        console.error("Scan Error:", error.message);
    }
});