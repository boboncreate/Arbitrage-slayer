import "@nomicfoundation/hardhat-toolbox";
import "@nomicfoundation/hardhat-ethers";
import * as dotenv from "dotenv";
dotenv.config();

const PRIVATE_KEY = process.env.PRIVATE_KEY || "0x0000000000000000000000000000000000000000000000000000000000000000";

// FIX: Construct the WSS_URL. If your .env variables are missing, it uses a free public WSS node 
// so the 'mainnet' network configuration NEVER gets erased by Hardhat.
const WSS_URL = process.env.WSS_BASE_URL && process.env.API_KEY
  ? `${process.env.WSS_BASE_URL}?key=${process.env.API_KEY}`
  : "wss://ethereum-rpc.publicnode.com";

export default {
  solidity: {
    compilers: [
      { version: "0.8.24" }, 
      { version: "0.6.6" }   
    ]
  },
  networks: {
    mainnet: {
      url: WSS_URL,
      accounts: [PRIVATE_KEY]
    },
    hardhat: {
      forking: {
        url: WSS_URL, 
      }
    }
  }
};
