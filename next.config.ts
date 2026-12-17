import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Standalone build: emits a self-contained server (server.js) for Docker /
  // managed containers, instead of requiring a full node_modules tree.
  output: "standalone",
};

export default nextConfig;
