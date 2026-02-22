import "@nomicfoundation/hardhat-toolbox";
import * as dotenv from "dotenv";
dotenv.config();

SYNTAX_ERROR_TEST

const PRIVATE_KEY = process.env.PRIVATE_KEY || "0x0000000000000000000000000000000000000000000000000000000000000000";
const RPC_URL = process.env.JSON_RPC_ENDPOINT ? `https://${process.env.JSON_RPC_ENDPOINT}` : "https://ethereum-rpc.publicnode.com";

export default {
  solidity: "0.8.24",
  networks: {
    mainnet: {
      url: RPC_URL,
      accounts: [PRIVATE_KEY]
    }
  }
};
