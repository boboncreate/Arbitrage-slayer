import { buildModule } from "@nomicfoundation/hardhat-ignition/modules";

const DeployModule = buildModule("DeployModule", (m) => {
  const sushiToUni = m.contract("HardcodedSushiToUni");
  const uniToSushi = m.contract("HardcodedUniToSushi");

  return { sushiToUni, uniToSushi };
});

export default DeployModule;
