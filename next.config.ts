import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Standalone build: emits a self-contained server (server.js) for Docker /
  // managed containers, instead of requiring a full node_modules tree.
  // Vercel builds its own output format, so skip it there.
  output: process.env.VERCEL ? undefined : "standalone",
  // Builds on small self-hosted machines: cap parallel workers so
  // `next build` doesn't exhaust memory.
  experimental: {
    cpus: Number(process.env.NEXT_BUILD_CPUS ?? 1),
  },
};

export default nextConfig;
