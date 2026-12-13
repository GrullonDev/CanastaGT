import { fileURLToPath } from "node:url";

const config = {
  turbopack: { root: fileURLToPath(new URL("../", import.meta.url)) },
  devIndicators: false,
  agentRules: false,
  experimental: { agentUpgrade: false },
};
export default config;
