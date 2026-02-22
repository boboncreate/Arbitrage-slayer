// SPDX-License-Identifier: MIT
pragma solidity ^0.8.20;

import "@uniswap/v2-core/contracts/interfaces/IUniswapV2Pair.sol";
import "@uniswap/v2-periphery/contracts/interfaces/IUniswapV2Router02.sol";
import "@openzeppelin/contracts/token/ERC20/IERC20.sol";

contract HardcodedUniToSushi {
    address public immutable owner;

    // --- HARDCODED MAINNET ADDRESSES ---
    address constant UNI_PAIR = 0xA478c2975Ab1Ea89e8196811F51A7B7Ade33eB11; 
    address constant UNI_ROUTER = 0x7a250d5630B4cF539739dF2C5dAcb4c659F2488D;
    address constant SUSHI_ROUTER = 0xd9e1cE17f2641f24aE83637ab66a2cca9C378B9F;
    
    address constant WETH = 0xC02aaA39b223FE8D0A0e5C4F27eAD9083C756Cc2;
    address constant DAI = 0x6B175474E89094C44Da98b954EedeAC495271d0F;

    error InsufficientProfit();

    constructor() {
        owner = msg.sender;
        
        // BOT OPTIMIZATION: Approve once infinitely
        IERC20(WETH).approve(SUSHI_ROUTER, type(uint256).max);
        IERC20(DAI).approve(UNI_PAIR, type(uint256).max);
    }

    function startArb(uint256 amountWethToBorrow, uint256 minProfitDai) external {
        require(msg.sender == owner, "Unauthorized");

        bytes memory data = abi.encode(minProfitDai);

        // Flash swap from Uniswap (Token0 is DAI, Token1 is WETH)
        IUniswapV2Pair(UNI_PAIR).swap(0, amountWethToBorrow, address(this), data);
    }

    function uniswapV2Call(address sender, uint256 amount0, uint256 amount1, bytes calldata data) external {
        // SECURITY: Only the exact Uniswap pair can call this function
        require(msg.sender == UNI_PAIR, "Unauthorized Caller");

        uint256 minProfitDai = abi.decode(data, (uint256));
        uint256 wethBorrowed = amount1;

        // A. Sell the borrowed WETH for DAI on Sushiswap
        address[] memory sushiPath = new address[](2);
        sushiPath[0] = WETH;
        sushiPath[1] = DAI;

        uint256[] memory sushiAmounts = IUniswapV2Router02(SUSHI_ROUTER).swapExactTokensForTokens(
            wethBorrowed,
            0, 
            sushiPath,
            address(this),
            block.timestamp
        );
        uint256 daiReceived = sushiAmounts[1];

        // B. Calculate exactly how much DAI Uniswap expects back
        address[] memory uniPath = new address[](2);
        uniPath[0] = DAI;
        uniPath[1] = WETH;
        
        uint256[] memory repayAmounts = IUniswapV2Router02(UNI_ROUTER).getAmountsIn(wethBorrowed, uniPath);
        uint256 daiToRepay = repayAmounts[0];

        // C. Profit Check & Repayment
        if (daiReceived < daiToRepay + minProfitDai) {
            revert InsufficientProfit(); 
        }

        // Repay Uniswap 
        IERC20(DAI).transfer(UNI_PAIR, daiToRepay);

        // D. Send Profit to Owner
        uint256 profit = IERC20(DAI).balanceOf(address(this));
        IERC20(DAI).transfer(owner, profit);
    }
}