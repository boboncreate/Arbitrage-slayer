// SPDX-License-Identifier: MIT
pragma solidity ^0.8.20;

// Correct Hardhat NPM Imports
import "@uniswap/v2-core/contracts/interfaces/IUniswapV2Pair.sol";
import "@uniswap/v2-periphery/contracts/interfaces/IUniswapV2Router02.sol";
import "@openzeppelin/contracts/token/ERC20/IERC20.sol";

contract HardcodedSushiToUni {
    address public immutable owner;

    // --- HARDCODED MAINNET ADDRESSES ---
    address constant SUSHI_PAIR = 0xc3d03e4f618f503A732985BC8d0D41380e189618;
    address constant SUSHI_ROUTER = 0xd9e1cE17f2641f24aE83637ab66a2cca9C378B9F;
    address constant UNI_ROUTER = 0x7a250d5630B4cF539739dF2C5dAcb4c659F2488D;
    
    address constant WETH = 0xC02aaA39b223FE8D0A0e5C4F27eAD9083C756Cc2;
    address constant DAI = 0x6B175474E89094C44Da98b954EedeAC495271d0F;

    error InsufficientProfit();

    constructor() {
        owner = msg.sender;
        
        // BOT OPTIMIZATION: Approve routers once infinitely. Saves ~45k gas per trade.
        IERC20(WETH).approve(UNI_ROUTER, type(uint256).max);
        IERC20(DAI).approve(SUSHI_PAIR, type(uint256).max);
    }

    // 1. The Trigger
    function startArb(uint256 amountWethToBorrow, uint256 minProfitDai) external {
        require(msg.sender == owner, "Unauthorized");

        bytes memory data = abi.encode(minProfitDai);

        // Flash swap from Sushiswap (Token0 is DAI, Token1 is WETH)
        // Borrowing WETH (amount1)
        IUniswapV2Pair(SUSHI_PAIR).swap(0, amountWethToBorrow, address(this), data);
    }

    // 2. The Callback
    function uniswapV2Call(address sender, uint256 amount0, uint256 amount1, bytes calldata data) external {
        // SECURITY: Only the exact Sushiswap pair can call this function
        require(msg.sender == SUSHI_PAIR, "Unauthorized Caller");

        uint256 minProfitDai = abi.decode(data, (uint256));
        uint256 wethBorrowed = amount1;

        // A. Sell the borrowed WETH for DAI on Uniswap
        address[] memory uniPath = new address[](2);
        uniPath[0] = WETH;
        uniPath[1] = DAI;

        uint256[] memory uniAmounts = IUniswapV2Router02(UNI_ROUTER).swapExactTokensForTokens(
            wethBorrowed,
            0, 
            uniPath,
            address(this),
            block.timestamp
        );
        uint256 daiReceived = uniAmounts[1];

        // B. Calculate exactly how much DAI Sushiswap expects back
        address[] memory sushiPath = new address[](2);
        sushiPath[0] = DAI;
        sushiPath[1] = WETH;
        
        uint256[] memory repayAmounts = IUniswapV2Router02(SUSHI_ROUTER).getAmountsIn(wethBorrowed, sushiPath);
        uint256 daiToRepay = repayAmounts[0];

        // C. Profit Check & Repayment
        if (daiReceived < daiToRepay + minProfitDai) {
            revert InsufficientProfit(); 
        }

        // Repay Sushiswap (No approve needed here because of the constructor)
        IERC20(DAI).transfer(SUSHI_PAIR, daiToRepay);

        // D. Send Profit to Owner
        uint256 profit = IERC20(DAI).balanceOf(address(this));
        IERC20(DAI).transfer(owner, profit);
    }
}

